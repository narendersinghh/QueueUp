'use client';

import { clickable } from '@gitroom/frontend/components/launches/helpers/clickable';
import { FC, Fragment, ReactNode, useState } from 'react';
import clsx from 'clsx';
import { groupBy, sortBy, uniqBy } from 'lodash';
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
import { clientColor } from '@gitroom/frontend/components/launches/select.customer';
import { useT } from '@gitroom/react/translation/get.transation.service.client';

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

// the channels that belong to no client, as a choice next to the clients
export const NO_CLIENT = 'none';

// a channel that can be offered for a new post
export const isUsable = (integration: Integrations) =>
  !integration.inBetweenSteps && !integration.disabled;

const ofClient = (integration: Integrations, customer?: string) =>
  !customer ||
  (customer === NO_CLIENT
    ? !integration.customer?.id
    : integration.customer?.id === customer);

export const ClientDot: FC<{ id?: string }> = ({ id }) => (
  <span
    className={clsx(
      'w-[10px] h-[10px] rounded-full shrink-0',
      !id && 'border border-textItemBlur'
    )}
    style={{ backgroundColor: clientColor(id) }}
  />
);

// with more clients than this, a search finds one
const CLIENTS_WITHOUT_SEARCH = 10;

// the first question of a new post: only the channels of the client are
// offered after it. Going across clients is its own, labelled choice
export const ChooseClient: FC<{
  integrations: Integrations[];
  onChange: (customer: string) => void;
  onSeveral: () => void;
}> = ({ integrations, onChange, onSeveral }) => {
  const t = useT();
  const [search, setSearch] = useState('');
  const usable = integrations.filter(isUsable);
  const clients = sortBy(
    uniqBy(
      usable.filter((p) => p.customer?.id),
      (p) => p.customer?.id
    ).map((p) => ({ id: p.customer!.id!, name: p.customer!.name || '' })),
    (p) => p.name.toLowerCase()
  );
  const options = [
    ...clients.filter((p) =>
      p.name.toLowerCase().includes(search.trim().toLowerCase())
    ),
    // their channels stay reachable
    ...(!search && usable.some((p) => !p.customer?.id)
      ? [{ id: NO_CLIENT, name: t('no_client', 'No client') }]
      : []),
  ];

  return (
    <div className="flex flex-col gap-[12px]">
      {clients.length > CLIENTS_WITHOUT_SEARCH && (
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label={t('search_clients', 'Search clients')}
          placeholder={t('search_clients', 'Search clients')}
          className="w-full max-w-[320px] mobile:max-w-none h-[40px] mobile:h-[44px] px-[12px] rounded-[10px] border border-newColColor bg-newBgColorInner text-[14px] mobile:text-[16px] text-newTextColor outline-none focus:border-btnPrimary"
        />
      )}
      <div className="flex flex-wrap gap-[8px] mobile:flex-col">
        {options.map((client) => (
          <button
            key={client.id}
            type="button"
            onClick={() => onChange(client.id)}
            className="min-h-[44px] px-[14px] max-w-full rounded-[10px] border border-btnBorder bg-btnSimple text-btnText hover:bg-btnHover transition-colors flex items-center gap-[10px] text-start text-[14px] font-[600]"
          >
            <ClientDot id={client.id === NO_CLIENT ? undefined : client.id} />
            <span className="min-w-0 truncate">{client.name}</span>
          </button>
        ))}
        {!options.length && (
          <div className="text-[14px] text-textItemBlur">
            {t('no_client_found', 'No client has this name.')}
          </div>
        )}
      </div>
      <button
        type="button"
        onClick={onSeveral}
        className="self-start min-h-[24px] mobile:min-h-[44px] text-[13px] font-[500] text-textItemBlur underline hover:text-newTextColor"
      >
        {t('post_for_several_clients', 'Post for several clients')}
      </button>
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
  // the channels under the names of their clients
  grouped?: boolean;
  onReconnect?: (integration: Integrations) => void;
}> = ({ toolTip, list, customer, grouped, onReconnect }) => {
  const exising = useExistingData();
  const t = useT();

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

  // a channel that lost its login can't publish, it is offered apart. One that
  // is chosen already (by a template) stays, to be taken out
  const toReconnect = (f: Integrations) =>
    !!f.refreshNeeded &&
    !selectedIntegrations.some((p) => p.integration.id === f.id);

  const availableIntegrations = integrations.filter((f) => {
    if (exising.integration) {
      return (
        f.id === exising.integration ||
        !!exising.siblings?.some((sibling) => sibling.integration === f.id)
      );
    }
    return isUsable(f) && ofClient(f, customer) && !toReconnect(f);
  });
  const disconnected = exising.integration
    ? []
    : integrations.filter(
        (f) => isUsable(f) && ofClient(f, customer) && toReconnect(f)
      );

  const toggleIntegration = (integration: Integrations) => () => {
    if (exising.integration) {
      return;
    }
    addOrRemoveSelectedIntegration(integration, {});
  };

  // the channels of each client, the ones without a client last
  const groups = grouped
    ? sortBy(
        Object.values(
          groupBy(availableIntegrations, (p) => p.customer?.id || '')
        ),
        [
          (p) => (p[0].customer?.id ? 0 : 1),
          (p) => p[0].customer?.name?.toLowerCase(),
        ]
      )
    : [availableIntegrations];

  const clientName = (channels: Integrations[]) =>
    grouped && (
      <div className="flex items-center gap-[8px] text-[13px] font-[600] text-newTextColor">
        <ClientDot id={channels[0].customer?.id} />
        <span className="min-w-0 truncate">
          {channels[0].customer?.name || t('no_client', 'No client')}
        </span>
      </div>
    );

  const reconnectList: ReactNode = !!disconnected.length && !!onReconnect && (
    <div className="flex flex-col gap-[4px]">
      {disconnected.map((integration) => (
        <div
          key={integration.id}
          className="min-h-[36px] flex items-center gap-[10px] text-[13px] text-textItemBlur"
        >
          <PlatformIcon
            identifier={integration.identifier}
            size={16}
            iconClassName="rounded-[4px] w-[16px] h-[16px]"
          />
          <span className="min-w-0 truncate mobile:flex-1">
            {t('needs_reconnecting', 'Needs reconnecting: {{name}}', {
              name: integration.name,
              interpolation: { escapeValue: false },
            })}
          </span>
          <button
            type="button"
            onClick={() => onReconnect(integration)}
            aria-label={`${t('reconnect', 'Reconnect')} ${integration.name}`}
            className="shrink-0 h-[32px] mobile:h-[44px] px-[12px] rounded-[8px] border border-btnBorder bg-btnSimple text-btnText text-[13px] font-[600] hover:bg-btnHover transition-colors"
          >
            {t('reconnect', 'Reconnect')}
          </button>
        </div>
      ))}
    </div>
  );

  if (list) {
    return (
      <div
        className={clsx(
          'flex flex-col gap-[4px]',
          locked && 'pointer-events-none'
        )}
      >
        {groups.map(
          (channels) =>
            !!channels.length && (
              <Fragment key={channels[0].customer?.id || 'none'}>
                {clientName(channels)}
                {channels.map((integration) => (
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
              </Fragment>
            )
        )}
        {reconnectList}
      </div>
    );
  }

  const isSelected = (integration: Integrations) =>
    selectedIntegrations.some((p) => p.integration.id === integration.id);

  // an unselected channel is grayed out and a locked one faded, as a whole. A
  // brand mark can't be: only its avatar is (see isBrandMark)
  const dimChannel = (integration: Integrations) =>
    clsx(!isSelected(integration) && 'grayscale', locked && 'opacity-50');

  // with many channels only the avatars fit, the tooltip has the name
  const named = availableIntegrations.length <= NAMED_CHANNELS;

  return (
    <div className={clsx('flex', locked && 'pointer-events-none')}>
      <div className="flex flex-1">
        <div className="innerComponent flex-1 flex flex-col gap-[12px]">
          {groups.map(
            (channels) =>
              !!channels.length && (
                <div
                  key={channels[0].customer?.id || 'none'}
                  className="flex flex-col gap-[8px]"
                >
                  {clientName(channels)}
                  <div
                    className={clsx(
                      'flex flex-wrap flex-1',
                      named ? 'gap-[8px]' : 'gap-[12px]'
                    )}
                  >
                    {channels.map((integration) => (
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
              )
          )}
          {reconnectList}
        </div>
      </div>
    </div>
  );
};
