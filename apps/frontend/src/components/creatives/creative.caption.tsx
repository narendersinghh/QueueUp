'use client';

import React, { FC, useEffect, useState } from 'react';
import clsx from 'clsx';
import copy from 'copy-to-clipboard';
import { uniqBy } from 'lodash';
import { countLength } from '@gitroom/helpers/utils/count.length';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { useToaster } from '@gitroom/react/toaster/toaster';
import { PlatformIcon } from '@gitroom/frontend/components/ui/platform.icon.component';
import { CreativeChannel } from '@gitroom/frontend/components/creatives/use.creatives';
import {
  CreativeIcon,
  iconButton,
} from '@gitroom/frontend/components/creatives/creatives.ui';

// the longest text of each platform, as the post editor has it. The list comes
// with the editor's code, so it loads after the page and only once
let limits: Promise<(identifier: string) => number | undefined> | undefined;
const loadLimits = () =>
  (limits ??= Promise.all([
    import(
      '@gitroom/frontend/components/new-launch/providers/show.all.providers'
    ),
    import(
      '@gitroom/frontend/components/new-launch/providers/high.order.provider'
    ),
  ]).then(([{ Providers }, { getProviderSettingsMeta }]) => (identifier) => {
    const max = getProviderSettingsMeta(
      Providers.find((p) => p.identifier === identifier)?.component
    )?.maximumCharacters;
    return typeof max === 'function' ? max([]) : max;
  }));

const useCharacterLimits = () => {
  const [limitOf, setLimitOf] =
    useState<(identifier: string) => number | undefined>();
  useEffect(() => {
    let mounted = true;
    loadLimits()
      .then((load) => mounted && setLimitOf(() => load))
      .catch(() => {
        limits = undefined;
      });
    return () => {
      mounted = false;
    };
  }, []);
  return limitOf;
};

// how long the caption is, next to what each platform of the channels allows
export const CaptionLimits: FC<{
  text: string;
  channels: CreativeChannel[];
}> = ({ text, channels }) => {
  const t = useT();
  const limitOf = useCharacterLimits();
  if (!limitOf || !channels.length || !text) {
    return null;
  }
  return (
    <div className="flex flex-wrap items-center gap-x-[14px] gap-y-[6px] text-[12px] text-textItemBlur tabular-nums">
      {uniqBy(channels, (p) => p.identifier).map(({ identifier }) => {
        const max = limitOf(identifier);
        if (!max) {
          return null;
        }
        const length = countLength(identifier, text);
        const over = length > max;
        return (
          <span
            key={identifier}
            title={
              over
                ? t('caption_too_long', 'Too long for this channel')
                : undefined
            }
            className={clsx(
              'flex items-center gap-[6px]',
              over && 'text-red-600 dark:text-red-400 font-[600]'
            )}
          >
            <PlatformIcon
              identifier={identifier}
              size={14}
              iconClassName="w-[14px] h-[14px] rounded-[4px]"
            />
            {length.toLocaleString()}/{max.toLocaleString()}
            {over && ` ${t('too_long', 'too long')}`}
          </span>
        );
      })}
    </div>
  );
};

export const Caption: FC<{
  text?: string | null;
  channels: CreativeChannel[];
}> = ({ text, channels }) => {
  const t = useT();
  const toaster = useToaster();
  return (
    <section className="rounded-[14px] border border-newBorder bg-newBgColorInner p-[16px] flex flex-col gap-[10px]">
      <div className="flex items-center gap-[8px] min-h-[24px]">
        <h3 className="flex-1 text-[14px] font-[600] text-newTextColor">
          {t('caption', 'Caption')}
        </h3>
        {!!text && (
          <button
            type="button"
            className={clsx(iconButton, '-my-[6px] -me-[6px]')}
            aria-label={t('copy_caption', 'Copy caption')}
            onClick={() => {
              copy(text);
              toaster.show(t('copied', 'Copied'));
            }}
          >
            <CreativeIcon name="copy" size={16} />
          </button>
        )}
      </div>
      <div
        className={clsx(
          'text-[14px] leading-[22px] whitespace-pre-wrap [overflow-wrap:anywhere]',
          text ? 'text-newTextColor' : 'text-textItemBlur'
        )}
      >
        {text || t('no_caption', 'No caption yet')}
      </div>
      <CaptionLimits text={text || ''} channels={channels} />
    </section>
  );
};
