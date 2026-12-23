'use client';

import { FC } from 'react';

// Shown in place of a required select when the network has nothing to pick, or
// its list could not be loaded
export const NothingToSelect: FC<{ label: string; text: string }> = ({
  label,
  text,
}) => (
  <div className="flex flex-col gap-[6px] mb-[12px]">
    <div className="text-[14px]">{label}</div>
    <div className="text-[13px] leading-[18px] rounded-[8px] border border-newBorder bg-newBgColorInner text-textItemBlur p-[12px]">
      {text}
    </div>
  </div>
);
