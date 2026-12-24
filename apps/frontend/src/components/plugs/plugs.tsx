'use client';

import useSWR from 'swr';
import { useCallback, useMemo, useState } from 'react';
import { orderBy } from 'lodash';
import clsx from 'clsx';
import ImageWithFallback from '@gitroom/react/helpers/image.with.fallback';
import SafeImage from '@gitroom/react/helpers/safe.image';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { Select } from '@gitroom/react/form/select';
import { Button } from '@gitroom/react/form/button';
import { useRouter } from 'next/navigation';
import { useToaster } from '@gitroom/react/toaster/toaster';
import { PlugsContext } from '@gitroom/frontend/components/plugs/plugs.context';
import { Plug } from '@gitroom/frontend/components/plugs/plug';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import {
  SettingsEmpty,
  SettingsHeader,
  SettingsIcon,
  SettingsSection,
  SettingsSteps,
  smallButton,
} from '@gitroom/frontend/components/settings/settings.ui';
import { LoadingComponent } from '@gitroom/frontend/components/layout/loading';
export const Plugs = () => {
  const fetch = useFetch();
  const router = useRouter();
  const [current, setCurrent] = useState(0);
  const toaster = useToaster();
  const load = useCallback(async () => {
    return (await (await fetch('/integrations/list')).json()).integrations;
  }, []);
  const load2 = useCallback(async (path: string) => {
    return await (await fetch(path)).json();
  }, []);
  const { data: plugList, isLoading: plugLoading } = useSWR(
    '/integrations/plug/list',
    load2,
    {
      fallbackData: [],
      revalidateOnFocus: false,
      revalidateOnReconnect: false,
      revalidateIfStale: false,
      revalidateOnMount: true,
      refreshWhenHidden: false,
      refreshWhenOffline: false,
    }
  );
  const { data, isLoading } = useSWR('analytics-list', load, {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    revalidateIfStale: false,
    revalidateOnMount: true,
    refreshWhenHidden: false,
    refreshWhenOffline: false,
    fallbackData: [],
  });

  const t = useT();

  const sortedIntegrations = useMemo(() => {
    return orderBy(
      data.filter((integration: any) =>
        plugList?.plugs?.some(
          (f: any) => f.identifier === integration.identifier
        )
      ),
      // data.filter((integration) => !integration.disabled),
      ['type', 'disabled', 'identifier'],
      ['desc', 'asc', 'asc']
    );
  }, [data, plugList]);
  const currentIntegration = useMemo(() => {
    return sortedIntegrations[current];
  }, [current, sortedIntegrations]);
  const currentIntegrationPlug = useMemo(() => {
    const plug = plugList?.plugs?.find(
      (f: any) => f?.identifier === currentIntegration?.identifier
    );
    if (!plug) {
      return null;
    }
    return {
      providerId: currentIntegration.id,
      ...plug,
    };
  }, [currentIntegration, plugList]);

  if (isLoading || plugLoading) {
    return (
      <div className="flex flex-col items-center justify-center">
        <LoadingComponent />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-[16px]">
      <SettingsHeader
        title={t('plugs', 'Auto actions')}
        help={{ guide: 'post-tools', topic: 'auto-actions' }}
        description={t(
          'plugs_description',
          'Auto actions work on your published posts for you, like reposting or replying once a post reaches a number of likes.'
        )}
      />
      {!sortedIntegrations.length && (
        <SettingsSteps
          steps={[
            t('auto_actions_step_1', 'Choose a channel.'),
            t(
              'auto_actions_step_2',
              'Turn on an action and say from how many likes it should run.'
            ),
            t(
              'auto_actions_step_3',
              'QueueUp checks your published posts and does the rest.'
            ),
          ]}
        />
      )}
      {!sortedIntegrations.length ? (
        <SettingsSection>
          <SettingsEmpty
            icon={<SettingsIcon name="plugs" />}
            title={t(
              'no_channel_with_auto_actions',
              'No channel with auto actions yet'
            )}
            description={t(
              'channels_with_auto_actions',
              'Connect one of these to use them: {{names}}',
              {
                names: (plugList?.plugs || [])
                  .map((p: any) => p.name.split('\n')[0])
                  .join(', '),
                interpolation: { escapeValue: false },
              }
            )}
            action={
              <Button
                className={smallButton}
                onClick={() => router.push('/launches')}
              >
                {t(
                  'go_to_the_calendar_to_add_channels',
                  'Go to the calendar to add channels'
                )}
              </Button>
            }
          />
        </SettingsSection>
      ) : (
        <>
          <div
            role="tablist"
            aria-label={t('channels', 'Channels')}
            className="flex flex-wrap gap-[8px]"
          >
            {sortedIntegrations.map((integration, index) => (
              <button
                type="button"
                key={integration.id}
                onClick={() => {
                  if (integration.refreshNeeded) {
                    toaster.show(
                      t(
                        'reconnect_channel_first',
                        'The login of this channel ended. Reconnect it from the calendar first'
                      ),
                      'warning'
                    );
                    return;
                  }
                  setCurrent(index);
                }}
                role="tab"
                aria-selected={currentIntegration.id === integration.id}
                className={clsx(
                  'flex gap-[10px] items-center ps-[8px] pe-[14px] h-[48px] rounded-[10px] border cursor-pointer text-[14px] font-[500] transition-colors',
                  currentIntegration.id === integration.id
                    ? 'bg-boxFocused border-btnPrimary text-textItemFocused'
                    : 'bg-newBgColorInner border-newBorder text-textItemBlur hover:text-newTextColor hover:bg-boxHover'
                )}
              >
                <div
                  className={clsx(
                    'relative rounded-full flex justify-center items-center',
                    integration.disabled && 'opacity-50'
                  )}
                >
                  {(integration.inBetweenSteps ||
                    integration.refreshNeeded) && (
                    <div className="absolute start-[-3px] -top-[4px] z-[11] w-[15px] h-[15px] rounded-full bg-red-500 text-white text-[10px] font-[700] flex justify-center items-center">
                      !
                    </div>
                  )}
                  <ImageWithFallback
                    fallbackSrc={`/icons/platforms/${integration.identifier}.png`}
                    src={integration.picture || '/no-picture.jpg'}
                    className="rounded-full"
                    alt={integration.identifier}
                    width={32}
                    height={32}
                  />
                  <SafeImage
                    src={`/icons/platforms/${integration.identifier}.png`}
                    className="rounded-[6px] absolute z-10 bottom-[-5px] -end-[5px] border border-newBgColorInner"
                    alt={integration.identifier}
                    width={18.41}
                    height={18.41}
                  />
                </div>
                <div
                  className={clsx(
                    'max-w-[160px] whitespace-nowrap text-ellipsis overflow-hidden',
                    integration.disabled && 'opacity-50'
                  )}
                >
                  {integration.name}
                </div>
              </button>
            ))}
          </div>
          <PlugsContext.Provider value={currentIntegrationPlug}>
            <Plug />
          </PlugsContext.Provider>
        </>
      )}
    </div>
  );
};
