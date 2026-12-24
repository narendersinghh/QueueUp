'use client';

import { clickable } from '@gitroom/frontend/components/launches/helpers/clickable';
import { FC, useMemo, useState } from 'react';
import { Select } from '@gitroom/react/form/select';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { useClickOutside } from '@mantine/hooks';
import { isUSCitizen } from '@gitroom/frontend/components/launches/helpers/isuscitizen.utils';
import clsx from 'clsx';
import { RepeatIcon, DropdownArrowIcon } from '@gitroom/frontend/components/ui/icons';
const getList = (t: (key: string, fallback: string) => string) => [
  {
    value: 1,
    label: t('day', 'Day'),
  },
  {
    value: 2,
    label: t('two_days', 'Two days'),
  },
  {
    value: 3,
    label: t('three_days', 'Three days'),
  },
  {
    value: 4,
    label: t('four_days', 'Four days'),
  },
  {
    value: 5,
    label: t('five_days', 'Five days'),
  },
  {
    value: 6,
    label: t('six_days', 'Six days'),
  },
  {
    value: 7,
    label: t('week', 'Week'),
  },
  {
    value: 14,
    label: t('two_weeks', 'Two weeks'),
  },
  {
    value: 30,
    label: t('month', 'Month'),
  },
  {
    value: null,
    label: t('do_not_repeat', 'Do not repeat'),
  },
];
export const RepeatComponent: FC<{
  repeat: number | null;
  onChange: (newVal: number) => void;
  list?: boolean;
}> = (props) => {
  const { repeat } = props;
  const t = useT();
  const list = getList(t);
  const [isOpen, setIsOpen] = useState(false);

  const ref = useClickOutside(() => {
    if (!isOpen) {
      return;
    }
    setIsOpen(false);
  });

  const everyLabel = useMemo(() => {
    if (!repeat) {
      return '';
    }
    return list.find((p) => p.value === repeat)?.label;
  }, [repeat, list]);

  if (props.list) {
    // the radio list starts with "do not repeat", the dropdown ends with it
    const options = [
      ...list.filter((p) => !p.value),
      ...list.filter((p) => p.value),
    ];
    return (
      <div className="flex flex-col gap-[8px]">
        {options.map((p) => {
          const selected = p.value ? repeat === p.value : !repeat;
          return (
            <div
              key={p.label}
              {...clickable(() => props.onChange(Number(p.value)))}
              className="min-h-[48px] px-[12px] flex items-center justify-between gap-[12px] cursor-pointer select-none"
            >
              <div className="text-[14px] font-[400]">
                {p.label}
              </div>
              <div
                className={clsx(
                  'w-[24px] h-[24px] rounded-full border-[1.5px] flex justify-center items-center',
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
    <div
      ref={ref}
      className={clsx(
        'border rounded-[10px] justify-center flex items-center relative h-[40px] text-[14px] font-[600] select-none transition-colors hover:bg-boxHover',
        isOpen ? 'border-btnPrimary' : 'border-btnBorder bg-btnSimple',
      )}
    >
      <div
        {...clickable(() => setIsOpen(!isOpen))}
        aria-expanded={isOpen}
        className="px-[16px] justify-center flex gap-[8px] items-center h-full select-none flex-1"
      >
        <div className="cursor-pointer">
          <RepeatIcon />
        </div>
        <div className="cursor-pointer">
          {repeat
            ? `${t('repeats_every', 'Repeats every')} ${everyLabel}`
            : t('repeat', 'Repeat')}
        </div>
        <div className="cursor-pointer">
          <DropdownArrowIcon rotated={isOpen} />
        </div>
      </div>
      {isOpen && (
        <div className="z-[300] absolute start-0 bottom-[100%] w-[240px] bg-newBgColorInner p-[12px] menu-shadow -translate-y-[10px] flex flex-col">
          {list.map((p) => (
            <div
              key={p.label}
              {...clickable(() => {
                props.onChange(Number(p.value));
                setIsOpen(false);
              })}
              className="h-[40px] py-[8px] px-[20px] -mx-[12px] hover:bg-newBgColor"
            >
              {p.label}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
