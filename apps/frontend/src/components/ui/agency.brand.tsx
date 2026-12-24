'use client';

import { FC, useState } from 'react';
import clsx from 'clsx';

// The agency on what its clients see: its logo (Settings, Workspace), or its
// name when there is none or it can't be loaded
export const AgencyBrand: FC<{
  name: string;
  logo?: string | null;
  className?: string;
  imageClassName?: string;
}> = ({ name, logo, className, imageClassName = 'max-h-[36px]' }) => {
  const [failed, setFailed] = useState<string>();

  return logo && logo !== failed ? (
    <img
      src={logo}
      alt={name}
      onError={() => setFailed(logo)}
      // a dark logo stays readable in the dark theme
      className={clsx(
        'max-w-[200px] object-contain dark:bg-white dark:rounded-[6px] dark:p-[4px]',
        imageClassName
      )}
    />
  ) : (
    <span
      className={clsx(
        'font-heading font-[700] leading-tight min-w-0 [overflow-wrap:anywhere]',
        className
      )}
    >
      {name}
    </span>
  );
};
