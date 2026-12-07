'use client';

import { FC, useCallback } from 'react';
import clsx from 'clsx';
export const Slider: FC<{
  value: 'on' | 'off';
  fill?: boolean;
  // what is turned on and off, for screen readers
  label?: string;
  onChange: (value: 'on' | 'off') => void;
}> = (props) => {
  // `fill` is kept for callers; the on state is always filled now
  const { value, onChange, label } = props;
  const change = useCallback(() => {
    onChange(value === 'on' ? 'off' : 'on');
  }, [value]);
  return (
    <div
      role="switch"
      aria-checked={value === 'on'}
      aria-label={label}
      tabIndex={0}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          change();
        }
      }}
      className={clsx(
        'relative shrink-0 w-[36px] h-[20px] rounded-full cursor-pointer transition-colors duration-150 outline-none focus-visible:ring-[3px] focus-visible:ring-brand-blue/30',
        value === 'on' ? 'bg-btnPrimary' : 'bg-newSep hover:brightness-95'
      )}
      onClick={change}
    >
      <span
        className={clsx(
          'absolute top-[2px] start-[2px] w-[16px] h-[16px] bg-white rounded-full shadow-[0_1px_2px_rgba(16,24,40,0.25)] transition-transform duration-150',
          value === 'on' && 'translate-x-[16px] rtl:-translate-x-[16px]'
        )}
      />
    </div>
  );
};
