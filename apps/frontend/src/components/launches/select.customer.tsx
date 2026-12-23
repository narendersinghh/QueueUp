'use client';

import { clickable } from '@gitroom/frontend/components/launches/helpers/clickable';
import { uniqBy } from 'lodash';
import React, { FC, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Integrations } from '@gitroom/frontend/components/launches/calendar.context';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import clsx from 'clsx';
import { useClickOutside } from '@mantine/hooks';
import { useLaunchStore } from '@gitroom/frontend/components/new-launch/store';
import { useShallow } from 'zustand/react/shallow';
import { UserIcon, DropdownArrowIcon } from '@gitroom/frontend/components/ui/icons';

// One stable colour per client, shared by the channel folders and calendar posts
const CLIENT_COLORS = ['#6366f1', '#f59e0b', '#10b981', '#ef4444', '#06b6d4', '#ec4899', '#84cc16', '#8b5cf6', '#f97316', '#14b8a6'];
export const clientColor = (id?: string | null) => {
  if (!id) return undefined;
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return CLIENT_COLORS[Math.abs(h) % CLIENT_COLORS.length];
};
// a see-through layer of a client's colour, over the surface below it
export const clientWash = (color: string, percent: number) =>
  `linear-gradient(color-mix(in srgb, ${color} ${percent}%, transparent), color-mix(in srgb, ${color} ${percent}%, transparent))`;
export const clientInitials = (name = '') =>
  name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() || '').join('') || '?';

export const SelectCustomer: FC<{
  onChange: (value: string) => void;
  integrations: Integrations[];
  customer?: string;
  list?: boolean;
  // calendar filter: offer "All clients" to clear the filter
  allowAll?: boolean;
}> = (props) => {
  const { onChange, integrations, customer: currentCustomer, list, allowAll } = props;
  const { setCurrent } = useLaunchStore(
    useShallow((state) => ({
      setCurrent: state.setCurrent,
    }))
  );
  const t = useT();
  const [customer, setCustomer] = useState(currentCustomer || '');
  // the filter can also change from a client folder in the channels panel
  useEffect(() => {
    setCustomer(currentCustomer || '');
  }, [currentCustomer]);
  const [pos, setPos] = useState<any>({});
  const [open, setOpen] = useState(false);
  const ref = useClickOutside(() => {
    if (open) {
      setOpen(false);
    }
  });

  const openClose = useCallback(() => {
    if (open) {
      setOpen(false);
      return;
    }

    const { x, y, width, height } = ref.current?.getBoundingClientRect();
    setPos({ top: y + height, left: x });
    setOpen(true);
  }, [open]);

  const totalCustomers = useMemo(() => {
    return uniqBy(integrations, (i) => i?.customer?.id).length;
  }, [integrations]);

  const selectCustomer = useCallback(
    (id: string) => () => {
      setCustomer(id);
      onChange(id);
      setOpen(false);
      setCurrent('global');
    },
    [onChange]
  );

  if (totalCustomers <= 1) {
    return null;
  }

  const customers = uniqBy(integrations, (u) => u?.customer?.name).filter(
    (f) => f.customer?.name
  );
  const selected = customers.find((f) => f.customer?.id === customer);
  const options = allowAll
    ? [{ customer: { id: '', name: t('all_clients', 'All clients') } } as any, ...customers]
    : customers;

  if (list) {
    return (
      <div className="flex flex-col gap-[8px] pb-[16px]">
        <div className="text-[14px] font-[600] text-textItemBlur">
          {t('clients', 'Clients')}
        </div>
        {options.map((p) => {
          const selected = (customer || '') === (p.customer?.id || '');
          return (
            <div
              key={p.customer?.id || 'all'}
              {...clickable(selectCustomer(p.customer?.id))}
              className="min-h-[48px] flex items-center justify-between gap-[12px] cursor-pointer select-none"
            >
              <div className="text-[14px] font-[600] truncate flex items-center gap-[10px]">
                <span className={clsx('w-[10px] h-[10px] rounded-full shrink-0', !p.customer?.id && 'border border-textItemBlur')} style={{ backgroundColor: clientColor(p.customer?.id) }} />
                {p.customer?.name}
              </div>
              <div
                className={clsx(
                  'w-[24px] h-[24px] min-w-[24px] rounded-full border-[1.5px] flex justify-center items-center',
                  selected ? 'border-newTableTextFocused' : 'border-newTextColor/20'
                )}
              >
                {selected && (
                  <div className="w-[12px] h-[12px] rounded-full bg-newTableTextFocused" />
                )}
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  return (
    // above the calendar only while open: closed, it stays under the modals
    <div className={clsx('relative select-none', open && 'z-[500]')} ref={ref}>
      <div
        data-tooltip-id="tooltip"
        data-tooltip-content={t('select_customer_tooltip', 'Select Customer')}
        {...clickable(openClose)}
        aria-expanded={open}
        className={clsx(
          'relative z-[20] cursor-pointer h-[36px] rounded-[10px] ps-[12px] pe-[10px] gap-[8px] border flex items-center bg-newBgColorInner hover:bg-boxHover transition-colors',
          open ? 'border-btnPrimary' : 'border-newBorder'
        )}
      >
        <div className="text-textItemBlur flex items-center">
          {selected ? (
            <span className="w-[10px] h-[10px] rounded-full block" style={{ backgroundColor: clientColor(selected.customer?.id) }} />
          ) : (
            <UserIcon size={18} />
          )}
        </div>
        <div className="text-[13px] font-[500] max-w-[160px] truncate">
          {selected?.customer?.name ||
            (allowAll ? t('all_clients', 'All clients') : t('select_customer_tooltip', 'Select Customer'))}
        </div>
        <div className="text-textItemBlur flex items-center">
          <DropdownArrowIcon rotated={open} />
        </div>
      </div>
      {open && (
        <div
          style={pos}
          className="flex flex-col fixed mt-[6px] p-[6px] bg-newBgColorInner border border-newBorder menu-shadow !rounded-[12px] min-w-[240px]"
        >
          <div className="text-[11px] font-[600] uppercase tracking-[0.06em] text-textItemBlur px-[8px] pt-[4px] pb-[6px]">
            {t('clients', 'Clients')}
          </div>
          {options.map((p) => (
            <div
              key={p.customer?.id || 'all'}
              {...clickable(selectCustomer(p.customer?.id))}
              className={clsx(
                'px-[8px] rounded-[8px] hover:bg-boxHover text-[13px] font-[500] h-[34px] flex items-center gap-[10px] cursor-pointer',
                (customer || '') === (p.customer?.id || '') && 'font-[600]'
              )}
            >
              <span
                className={clsx('w-[10px] h-[10px] rounded-full shrink-0', !p.customer?.id && 'border border-textItemBlur')}
                style={{ backgroundColor: clientColor(p.customer?.id) }}
              />
              <span className="flex-1 truncate">{p.customer?.name}</span>
              {(customer || '') === (p.customer?.id || '') && <span className="text-newTableTextFocused">✓</span>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
