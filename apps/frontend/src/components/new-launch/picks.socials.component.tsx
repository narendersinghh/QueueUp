'use client';

import { clickable } from '@gitroom/frontend/components/launches/helpers/clickable';
import { FC } from 'react';
import clsx from 'clsx';
import { useLaunchStore } from '@gitroom/frontend/components/new-launch/store';
import { useShallow } from 'zustand/react/shallow';
import { useExistingData } from '@gitroom/frontend/components/launches/helpers/use.existing.data';
import ImageWithFallback from '@gitroom/react/helpers/image.with.fallback';
import { Check } from '@gitroom/frontend/components/launches/tags.component';
import { Integrations } from '@gitroom/frontend/components/launches/calendar.context';
import {
  isBrandMark,
  PlatformIcon,
} from '@gitroom/frontend/components/ui/platform.icon.component';

const PlatformBadge: FC<{ integration: Integrations; inactive?: boolean }> = ({
  integration,
  inactive,
}) => {
  return (
    <PlatformIcon
      identifier={integration.identifier}
      size={16}
      inactive={inactive}
      className="absolute z-10 bottom-0 -end-[5px]"
      iconClassName="rounded-[4px] min-w-[16px] min-h-[16px]"
      // a brand mark hangs a little off the corner, to hide less of the picture
      markClassName="-mb-[4px] -me-[4px] bg-newBgColorInner"
    />
  );
};

// a channel row with a checkbox, for the phone sheets
export const IntegrationListRow: FC<{
  integration: Integrations;
  selected: boolean;
  onClick: () => void;
  dimmed?: boolean;
}> = ({ integration, selected, onClick, dimmed }) => {
  // a brand mark can't be dimmed with its row (see isBrandMark)
  const dimParts =
    isBrandMark(integration.identifier) && dimmed && 'opacity-50';
  return (
    <div
      {...clickable(onClick)}
      className={clsx(
        'flex items-center gap-[12px] py-[8px] cursor-pointer select-none',
        !isBrandMark(integration.identifier) && dimmed && 'opacity-50'
      )}
    >
      <div className="relative">
        <ImageWithFallback
          fallbackSrc="/no-picture.jpg"
          src={integration.picture || '/no-picture.jpg'}
          className={clsx('rounded-[8px] min-w-[40px] min-h-[40px]', dimParts)}
          alt={integration.identifier}
          width={40}
          height={40}
        />
        <PlatformBadge integration={integration} inactive={dimmed} />
      </div>
      <div
        className={clsx(
          'flex-1 min-w-0 truncate text-[14px] font-[600]',
          dimParts
        )}
      >
        {integration.name}
      </div>
      <div className={clsx(dimParts)}>
        <Check onChange={() => {}} value={selected} />
      </div>
    </div>
  );
};

// up to this many channels show their name
const NAMED_CHANNELS = 14;

export const PicksSocialsComponent: FC<{
  toolTip?: boolean;
  list?: boolean;
  // only the channels of this client ('' or unset: every channel)
  customer?: string;
}> = ({ toolTip, list, customer }) => {
  const exising = useExistingData();

  const {
    locked,
    addOrRemoveSelectedIntegration,
    integrations,
    selectedIntegrations,
  } = useLaunchStore(
    useShallow((state) => ({
      integrations: state.integrations,
      selectedIntegrations: state.selectedIntegrations,
      addOrRemoveSelectedIntegration: state.addOrRemoveSelectedIntegration,
      locked: state.locked,
    }))
  );

  const availableIntegrations = integrations.filter((f) => {
    if (exising.integration) {
      return (
        f.id === exising.integration ||
        !!exising.siblings?.some((sibling) => sibling.integration === f.id)
      );
    }
    return (
      !f.inBetweenSteps &&
      !f.disabled &&
      (!customer || f.customer?.id === customer)
    );
  });

  const toggleIntegration = (integration: Integrations) => () => {
    if (exising.integration) {
      return;
    }
    addOrRemoveSelectedIntegration(integration, {});
  };

  if (list) {
    return (
      <div
        className={clsx(
          'flex flex-col gap-[4px]',
          locked && 'pointer-events-none'
        )}
      >
        {availableIntegrations.map((integration) => (
          <IntegrationListRow
            key={integration.id}
            integration={integration}
            selected={selectedIntegrations.some(
              (p) => p.integration.id === integration.id
            )}
            onClick={toggleIntegration(integration)}
            dimmed={locked}
          />
        ))}
      </div>
    );
  }

  const isSelected = (integration: Integrations) =>
    selectedIntegrations.some((p) => p.integration.id === integration.id);

  // an unselected channel is grayed out and a locked one faded, as a whole. A
  // brand mark can't be: only its avatar is (see isBrandMark)
  const dimChannel = (integration: Integrations) =>
    clsx(
      !isSelected(integration) && 'grayscale',
      locked && 'opacity-50'
    );

  // with many channels only the avatars fit, the tooltip has the name
  const named = availableIntegrations.length <= NAMED_CHANNELS;

  return (
    <div className={clsx('flex', locked && 'pointer-events-none')}>
      <div className="flex flex-1">
        <div className="innerComponent flex-1 flex">
          <div
            className={clsx(
              'flex flex-wrap flex-1',
              named ? 'gap-[8px]' : 'gap-[12px]'
            )}
          >
            {availableIntegrations.map((integration) => (
              <div
                key={integration.id}
                {...clickable(toggleIntegration(integration))}
                role="checkbox"
                aria-checked={isSelected(integration)}
                aria-label={integration.name}
                className={clsx(
                  'flex gap-[8px] items-center cursor-pointer select-none',
                  named &&
                    'ps-[3px] pe-[12px] h-[46px] rounded-full border transition-colors',
                  named &&
                    (isSelected(integration)
                      ? 'border-newTableTextFocused bg-boxFocused'
                      : 'border-btnBorder bg-btnSimple hover:bg-btnHover')
                )}
                {...(toolTip &&
                  !named && {
                  'data-tooltip-id': 'tooltip',
                  'data-tooltip-content': integration.name,
                })}
              >
                <div
                  className={clsx(
                    'border-[2px] relative rounded-full flex justify-center items-center bg-fifth filter transition-all duration-500',
                    named || !isSelected(integration)
                      ? 'border-transparent'
                      : 'border-newTableTextFocused',
                    !isBrandMark(integration.identifier) &&
                      dimChannel(integration)
                  )}
                >
                  <ImageWithFallback
                    fallbackSrc="/no-picture.jpg"
                    src={integration.picture || '/no-picture.jpg'}
                    className={clsx(
                      'rounded-full transition-all border-[1.5px]',
                      named
                        ? 'w-[34px] h-[34px]'
                        : 'min-w-[42px] min-h-[42px]',
                      named || !isSelected(integration)
                        ? 'border-transparent'
                        : 'border-newBgColorInner',
                      isBrandMark(integration.identifier) &&
                        dimChannel(integration)
                    )}
                    alt={integration.identifier}
                    width={42}
                    height={42}
                  />
                  <PlatformBadge
                    integration={integration}
                    inactive={!!dimChannel(integration)}
                  />
                </div>
                {named && (
                  <span
                    className={clsx(
                      'max-w-[130px] truncate text-[13px] font-[500]',
                      isSelected(integration)
                        ? 'text-textItemFocused'
                        : 'text-newTextColor'
                    )}
                  >
                    {integration.name}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
