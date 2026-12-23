'use client';

import React, { FC, useState } from 'react';
import clsx from 'clsx';
import { PdfFrame } from '@gitroom/react/helpers/pdf.frame';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { useMediaDirectory } from '@gitroom/react/helpers/use.media.directory';
import {
  CreativeDetail,
  CreativeVersion,
} from '@gitroom/frontend/components/creatives/use.creatives';
import {
  CreativeIcon,
  fullDate,
  isPdf,
  isVideo,
  MediaThumb,
  PlayBadge,
} from '@gitroom/frontend/components/creatives/creatives.ui';

// the current version and the ones before it
export const VersionStrip: FC<{
  creative: CreativeDetail;
  viewed: number;
  onView: (number: number) => void;
}> = ({ creative, viewed, onView }) => {
  const t = useT();
  if (creative.versions.length < 2) {
    return null;
  }
  return (
    <section className="rounded-[14px] border border-newBorder bg-newBgColorInner p-[16px] flex flex-col gap-[12px]">
      <div className="flex flex-wrap items-baseline gap-x-[8px]">
        <h3 className="text-[14px] font-[600] text-newTextColor">
          {t('versions', 'Versions')}
        </h3>
        <span className="text-[13px] text-textItemBlur">
          {t(
            'versions_hint',
            'The last 5 are kept. Open one to compare or bring it back.'
          )}
        </span>
      </div>
      <div className="flex gap-[10px] overflow-x-auto -mx-[16px] px-[16px] py-[2px] scrollbar-none">
        {creative.versions.map((version) => {
          const open = version.number === viewed;
          return (
            <button
              key={version.number}
              type="button"
              onClick={() => onView(version.number)}
              aria-current={open}
              className={clsx(
                'w-[132px] shrink-0 rounded-[10px] border overflow-hidden text-start outline-none transition-colors focus-visible:ring-2 focus-visible:ring-btnPrimary',
                open
                  ? 'border-btnPrimary dark:border-newTableTextFocused bg-boxFocused'
                  : 'border-btnBorder hover:bg-boxHover'
              )}
            >
              <span className="relative block h-[84px] bg-newBgLineColor">
                <MediaThumb media={version.media[0]} className="object-top" />
                {isVideo(version.media[0]) && <PlayBadge size={26} />}
              </span>
              <span className="flex flex-col gap-[1px] px-[10px] py-[8px]">
                <span className="text-[13px] font-[600] text-newTextColor">
                  {version.number === creative.version
                    ? t('version_now', 'Version {{number}} · now', {
                        number: version.number,
                      })
                    : t('version_number', 'Version {{number}}', {
                        number: version.number,
                      })}
                </span>
                <span className="text-[12px] text-textItemBlur truncate">
                  {fullDate(version.createdAt)}
                </span>
                <span className="text-[12px] text-textItemBlur truncate">
                  {version.restoredFrom
                    ? t('copy_of_version', 'Copy of version {{number}}', {
                        number: version.restoredFrom,
                      })
                    : version.note || version.createdBy.name}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
};

const Side: FC<{
  version: CreativeVersion;
  index: number;
  current?: boolean;
}> = ({ version, index, current }) => {
  const t = useT();
  const mediaDirectory = useMediaDirectory();
  const media = version.media[index];
  return (
    <div className="flex flex-col gap-[10px] min-w-0">
      <div className="text-[13px] font-[600] text-newTextColor">
        {current
          ? t('version_now', 'Version {{number}} · now', {
              number: version.number,
            })
          : t('version_number', 'Version {{number}}', {
              number: version.number,
            })}
      </div>
      <div className="h-[min(52vh,520px)] mobile:h-[min(36vh,300px)] rounded-[12px] border border-newBorder bg-newBgLineColor flex items-center justify-center overflow-hidden">
        {!media ? (
          <span className="text-[13px] text-textItemBlur">
            {t('nothing_here', 'Nothing here')}
          </span>
        ) : isVideo(media) ? (
          <video
            src={mediaDirectory.set(media.path)}
            controls={true}
            playsInline={true}
            preload="metadata"
            className="w-full h-full object-contain"
          />
        ) : isPdf(media) ? (
          <PdfFrame url={mediaDirectory.set(media.path)} />
        ) : (
          <img
            src={mediaDirectory.set(media.path)}
            alt={media.alt || ''}
            className="w-full h-full object-contain"
          />
        )}
      </div>
      <div className="text-[13px] leading-[20px] text-newTextColor whitespace-pre-wrap [overflow-wrap:anywhere]">
        {version.content || (
          <span className="text-textItemBlur">
            {t('no_caption', 'No caption yet')}
          </span>
        )}
      </div>
    </div>
  );
};

// an older version next to the current one
export const CompareVersions: FC<{
  older: CreativeVersion;
  current: CreativeVersion;
}> = ({ older, current }) => {
  const t = useT();
  const [index, setIndex] = useState(0);
  const total = Math.max(older.media.length, current.media.length);
  return (
    <div className="rounded-[14px] border border-newBorder bg-newBgColorInner p-[16px] flex flex-col gap-[14px]">
      <div className="grid grid-cols-2 gap-[16px] [@media(max-width:700px)]:grid-cols-1">
        <Side version={older} index={index} />
        <Side version={current} index={index} current={true} />
      </div>
      {total > 1 && (
        <div className="flex items-center justify-center gap-[12px] text-[13px] text-textItemBlur tabular-nums order-first">
          <button
            type="button"
            disabled={!index}
            onClick={() => setIndex(index - 1)}
            aria-label={t('previous', 'Previous')}
            className="w-[32px] h-[32px] rounded-[8px] border border-btnBorder bg-btnSimple flex items-center justify-center hover:bg-btnHover disabled:opacity-40"
          >
            <CreativeIcon name="left" size={16} />
          </button>
          {index + 1} / {total}
          <button
            type="button"
            disabled={index === total - 1}
            onClick={() => setIndex(index + 1)}
            aria-label={t('next', 'Next')}
            className="w-[32px] h-[32px] rounded-[8px] border border-btnBorder bg-btnSimple flex items-center justify-center hover:bg-btnHover disabled:opacity-40"
          >
            <CreativeIcon name="right" size={16} />
          </button>
        </div>
      )}
    </div>
  );
};
