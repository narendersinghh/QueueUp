'use client';

import React, { FC, useCallback, useMemo } from 'react';
import { uniqBy } from 'lodash';
import { useCalendar } from '@gitroom/frontend/components/launches/calendar.context';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { Check } from '@gitroom/frontend/components/launches/tags.component';
import { IntegrationListRow } from '@gitroom/frontend/components/new-launch/picks.socials.component';

// the channels of the calendar filter, under its clients
export const SelectChannels: FC = () => {
  const { integrations, customer, selectedChannels, setSelectedChannels } =
    useCalendar();
  const t = useT();

  const channels = useMemo(
    () =>
      integrations.filter((i) => !customer || i.customer?.id === customer),
    [integrations, customer]
  );

  const selectedIds = selectedChannels ?? channels.map((c) => c.id);
  const allSelected = channels.every((c) => selectedIds.includes(c.id));

  const toggleAll = useCallback(() => {
    setSelectedChannels(allSelected ? [] : null);
  }, [allSelected]);

  const toggle = useCallback(
    (id: string) => () => {
      const next = selectedIds.includes(id)
        ? selectedIds.filter((s) => s !== id)
        : [...selectedIds, id];
      setSelectedChannels(next.length === channels.length ? null : next);
    },
    [selectedIds, channels]
  );

  if (channels.length <= 1) {
    return null;
  }

  // the customers are listed above the channels when there are any
  const hasCustomers =
    uniqBy(integrations, (i) => i?.customer?.id).length > 1;
  return (
    <div className="flex flex-col gap-[4px]">
      {hasCustomers && (
        <div className="text-[14px] font-[600] text-textItemBlur">
          {t('channels', 'Channels')}
        </div>
      )}
      <div
        onClick={toggleAll}
        className="flex items-center gap-[12px] py-[8px] cursor-pointer select-none"
      >
        <div className="flex-1 text-[14px] font-[600]">
          {t('select_all', 'Select all')}
        </div>
        <Check onChange={() => {}} value={allSelected} />
      </div>
      {channels.map((p) => (
        <IntegrationListRow
          key={p.id}
          integration={p}
          selected={selectedIds.includes(p.id)}
          onClick={toggle(p.id)}
        />
      ))}
    </div>
  );
};
