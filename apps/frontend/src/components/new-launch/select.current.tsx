'use client';

import { clickable } from '@gitroom/frontend/components/launches/helpers/clickable';
import { FC, useCallback } from 'react';
import {
  SelectedIntegrations,
  useLaunchStore,
} from '@gitroom/frontend/components/new-launch/store';
import clsx from 'clsx';
import SafeImage from '@gitroom/react/helpers/safe.image';
import {
  isBrandMark,
  PlatformIcon,
} from '@gitroom/frontend/components/ui/platform.icon.component';
import { useShallow } from 'zustand/react/shallow';
import { GlobalIcon } from '@gitroom/frontend/components/ui/icons';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { Integrations } from '@gitroom/frontend/components/launches/calendar.context';
import { useExistingData } from '@gitroom/frontend/components/launches/helpers/use.existing.data';
import {
  useDecisionModal,
  useModals,
} from '@gitroom/frontend/components/layout/new-modal';

export const SelectCurrent: FC = () => {
  const t = useT();
  const modals = useDecisionModal();
  const existingData = useExistingData();
  const {
    selectedIntegrations,
    current,
    setCurrent,
    locked,
    setHide,
    addOrRemoveSelectedIntegration,
  } = useLaunchStore(
    useShallow((state) => ({
      selectedIntegrations: state.selectedIntegrations,
      addOrRemoveSelectedIntegration: state.addOrRemoveSelectedIntegration,
      current: state.current,
      setCurrent: state.setCurrent,
      locked: state.locked,
      setHide: state.setHide,
    }))
  );

  const removeSocial = useCallback(
    (sIntegration: Integrations) => async (e: any) => {
      e.stopPropagation();
      e.preventDefault();
      const open = await modals.open({
        title: t('remove_channel_title', 'Remove this channel?'),
        description: t(
          'remove_channel_from_post',
          'The post will not go out on this channel.'
        ),
        approveLabel: t('remove', 'Remove'),
        cancelLabel: t('cancel', 'Cancel'),
      });

      if (!open) {
        return;
      }

      addOrRemoveSelectedIntegration(sIntegration, {});
    },
    []
  );

  return (
    <>
      <div className="select-none min-w-0">
        <div
          className={clsx(
            'flex gap-[6px] mobile:gap-[4px] p-[4px] -m-[4px] overflow-x-auto scrollbar scrollbar-thumb-tableBorder scrollbar-track-secondary mobile:scrollbar-none',
            locked && 'pointer-events-none'
          )}
        >
          {/* an existing post opens on its channels, without the global mode */}
          {!existingData.integration && (
            <div
              {...clickable(() => {
                setHide(true);
                setCurrent('global');
              }, t('all_channels', 'All channels'))}
              aria-pressed={current === 'global'}
              className={clsx(
                'cursor-pointer flex gap-[8px] rounded-[8px] px-[12px] h-[40px] mobile:px-0 mobile:w-[44px] mobile:h-[44px] shrink-0 justify-center items-center border mobile:border-[1.5px]',
                current !== 'global'
                  ? 'border-btnBorder bg-btnSimple text-textItemBlur hover:bg-btnHover'
                  : 'border-newTableTextFocused bg-boxFocused text-newTableTextFocused',
                locked && 'opacity-50'
              )}
            >
              <div>
                <GlobalIcon className="mobile:w-[24px] mobile:h-[24px]" />
              </div>
              <div className="text-[13px] font-[600] whitespace-nowrap mobile:hidden">
                {t('all_channels', 'All channels')}
              </div>
            </div>
          )}
          {/* a locked tab is dimmed, a brand mark can't be: only its avatar is
              (see isBrandMark). It is also bigger than the avatar of a tab, so
              it sits next to it, in a wider tab */}
          {selectedIntegrations.map(({ integration }) => (
            <div
              key={integration.id}
              {...clickable(() => {
                setHide(true);
                setCurrent(integration.id);
              }, integration.name)}
              aria-pressed={current === integration.id}
              className={clsx(
                'border mobile:border-[1.5px] cursor-pointer relative flex gap-[8px] h-[40px] mobile:h-[44px] shrink-0 rounded-[8px] items-center justify-center',
                isBrandMark(integration.identifier)
                  ? 'px-[6px] shrink-0'
                  : 'w-[40px] mobile:w-[44px]',
                !isBrandMark(integration.identifier) && locked && 'opacity-50',
                current === integration.id
                  ? 'border-newTableTextFocused bg-boxFocused text-newTableTextFocused'
                  : 'border-btnBorder bg-btnSimple hover:bg-btnHover'
              )}
            >
              {/* an existing post keeps its channels, each with its own content */}
              {!existingData.integration && (
                <>
                  <div
                    {...clickable(
                      removeSocial(integration),
                      `${t('remove', 'Remove')} ${integration.name}`
                    )}
                    className="absolute z-[11] justify-center items-center flex mobile:hidden w-[15px] h-[15px] top-[1px] start-[1px] bg-btnSimple border border-btnBorder rounded-full text-textItemBlur hover:text-red-500 text-[10px] leading-none"
                  >
                    ×
                  </div>
                  <IsGlobal id={integration.id} />
                </>
              )}
              <div
                {...{
                  'data-tooltip-id': 'tooltip',
                  'data-tooltip-content': integration.name,
                }}
                className={clsx(
                  'relative w-full h-full rounded-full flex justify-center items-center filter transition-all duration-500',
                  isBrandMark(integration.identifier) && 'gap-[6px]'
                )}
              >
                <SafeImage
                  src={integration.picture || '/no-picture.jpg'}
                  className={clsx(
                    'rounded-full min-w-[26px]',
                    isBrandMark(integration.identifier) &&
                      locked &&
                      'opacity-50'
                  )}
                  alt={integration.identifier}
                  width={26}
                  height={26}
                  onError={(e) => {
                    // once: the placeholder failing too would loop
                    if (e.currentTarget.src.endsWith('/no-picture.jpg')) {
                      return;
                    }
                    e.currentTarget.src = '/no-picture.jpg';
                    e.currentTarget.srcset = '/no-picture.jpg';
                  }}
                />
                <PlatformIcon
                  identifier={integration.identifier}
                  size={12}
                  inactive={locked}
                  className={clsx(
                    !isBrandMark(integration.identifier) &&
                      'absolute z-10 bottom-[6px] end-[6px]'
                  )}
                  iconClassName="min-w-[12px] min-h-[12px] rounded-[3px]"
                  markClassName="bg-newBgLineColor mobile:bg-newSettings"
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
};

export const IsGlobal: FC<{ id: string }> = ({ id }) => {
  const t = useT();
  const { isInternal } = useLaunchStore(
    useShallow((state) => ({
      isInternal: !!state.internal.find((p) => p.integration.id === id),
    }))
  );

  if (!isInternal) {
    return null;
  }

  return (
    <div
      data-tooltip-id="tooltip"
      data-tooltip-content={t(
        'no_longer_global_mode',
        'No longer in global mode'
      )}
      className="w-[8px] h-[8px] bg-newTableTextFocused -top-[1px] -end-[3px] absolute rounded-full"
    />
  );
};
