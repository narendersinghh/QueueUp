'use client';

import React, { FC, ReactNode } from 'react';
import clsx from 'clsx';

// Shared bits of the settings tabs: page header, cards and label/control rows

// For the shared <Button>: the small size, and a red label for destructive actions
export const smallButton =
  '!h-[32px] !px-[12px] !text-[13px] !rounded-[8px] !shadow-none';
export const dangerButton =
  '!text-red-600 dark:!text-red-400 hover:!bg-red-500/10 hover:!border-red-500/40';

export const settingsCard =
  'bg-newBgColorInner border border-newBorder rounded-[12px] shadow-[0_1px_2px_rgba(16,24,40,0.04)]';

export const SettingsHeader: FC<{
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
}> = ({ title, description, action }) => (
  <div className="flex items-start justify-between gap-[16px] mobile:flex-col mobile:items-stretch mobile:gap-[12px]">
    <div className="flex flex-col gap-[4px] min-w-0">
      <h2 className="font-heading text-[18px] leading-[24px] font-[600] text-newTextColor">
        {title}
      </h2>
      {!!description && (
        <div className="text-[13px] leading-[19px] text-textItemBlur max-w-[680px]">
          {description}
        </div>
      )}
    </div>
    {!!action && (
      <div className="flex shrink-0 items-center gap-[8px] mobile:[&>*]:flex-1">
        {action}
      </div>
    )}
  </div>
);

// A titled card. Rows inside it are separated by hairlines.
export const SettingsSection: FC<{
  title?: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  children?: ReactNode;
  className?: string;
  bodyClassName?: string;
  danger?: boolean;
}> = ({
  title,
  description,
  action,
  children,
  className,
  bodyClassName,
  danger,
}) => (
  <section
    className={clsx(
      settingsCard,
      'flex flex-col min-w-0',
      danger && '!border-red-500/30',
      className
    )}
  >
    {(!!title || !!action) && (
      <div
        className={clsx(
          'flex items-start justify-between gap-[12px] px-[20px] pt-[16px] pb-[14px] mobile:px-[16px] mobile:flex-col mobile:items-stretch',
          !!children && 'border-b border-newTableBorder'
        )}
      >
        <div className="flex flex-col gap-[2px] min-w-0">
          {!!title && (
            <h3
              className={clsx(
                'text-[14px] leading-[20px] font-[600]',
                danger ? 'text-red-600 dark:text-red-400' : 'text-newTextColor'
              )}
            >
              {title}
            </h3>
          )}
          {!!description && (
            <div className="text-[13px] leading-[18px] text-textItemBlur">
              {description}
            </div>
          )}
        </div>
        {!!action && (
          <div className="flex shrink-0 flex-wrap items-center gap-[8px]">
            {action}
          </div>
        )}
      </div>
    )}
    {children !== undefined && children !== null && children !== false && (
      <div className={clsx('px-[20px] mobile:px-[16px]', bodyClassName)}>
        {children}
      </div>
    )}
  </section>
);

// Label and description on the left, the control on the right
export const SettingsRow: FC<{
  label: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  htmlFor?: string;
  // keep the control beside the label on phones too (toggles)
  inline?: boolean;
}> = ({ label, description, children, htmlFor, inline }) => (
  <div
    className={clsx(
      'flex items-center justify-between gap-[24px] py-[16px] border-b border-newTableBorder last:border-b-0',
      !inline &&
        'mobile:flex-col mobile:items-stretch mobile:gap-[10px]'
    )}
  >
    <div className="flex flex-col gap-[2px] min-w-0 flex-1">
      {htmlFor ? (
        <label
          htmlFor={htmlFor}
          className="text-[14px] leading-[20px] font-[500] text-newTextColor"
        >
          {label}
        </label>
      ) : (
        <div className="text-[14px] leading-[20px] font-[500] text-newTextColor">
          {label}
        </div>
      )}
      {!!description && (
        <div className="text-[13px] leading-[18px] text-textItemBlur">
          {description}
        </div>
      )}
    </div>
    {!!children && (
      <div
        className={clsx(
          'flex shrink-0 items-center gap-[8px]',
          !inline && 'mobile:w-full'
        )}
      >
        {children}
      </div>
    )}
  </div>
);

// One entry of a list inside a card: title, details and its actions
export const SettingsItem: FC<{
  title: ReactNode;
  meta?: ReactNode;
  description?: ReactNode;
  leading?: ReactNode;
  actions?: ReactNode;
}> = ({ title, meta, description, leading, actions }) => (
  <div className="flex items-center gap-[14px] py-[14px] border-b border-newTableBorder last:border-b-0 mobile:flex-wrap">
    {!!leading && <div className="shrink-0">{leading}</div>}
    <div className="flex flex-col gap-[4px] min-w-0 flex-1">
      <div className="flex flex-wrap items-center gap-x-[8px] gap-y-[4px] min-w-0">
        <div className="text-[14px] leading-[20px] font-[500] text-newTextColor break-words min-w-0">
          {title}
        </div>
        {meta}
      </div>
      {!!description && (
        <div className="text-[13px] leading-[18px] text-textItemBlur min-w-0 [overflow-wrap:anywhere]">
          {description}
        </div>
      )}
    </div>
    {!!actions && (
      <div className="flex shrink-0 items-center gap-[6px] mobile:w-full mobile:[&>*]:flex-1">
        {actions}
      </div>
    )}
  </div>
);

// Small rounded label next to an item title
export const SettingsBadge: FC<{
  children: ReactNode;
  tone?: 'neutral' | 'brand' | 'success' | 'warning' | 'danger';
}> = ({ children, tone = 'neutral' }) => (
  <span
    className={clsx(
      'inline-flex items-center h-[20px] px-[8px] rounded-full text-[12px] font-[500] whitespace-nowrap',
      tone === 'neutral' && 'bg-newBgLineColor text-textItemBlur',
      tone === 'brand' && 'bg-boxFocused text-textItemFocused',
      tone === 'success' && 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
      tone === 'warning' && 'bg-amber-500/10 text-amber-700 dark:text-amber-400',
      tone === 'danger' && 'bg-red-500/10 text-red-600 dark:text-red-400'
    )}
  >
    {children}
  </span>
);

// Shown when a list in a card has nothing in it yet
export const SettingsEmpty: FC<{
  icon?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
}> = ({ icon, title, description, action }) => (
  <div className="flex flex-col items-center justify-center text-center gap-[6px] py-[36px] px-[16px]">
    {!!icon && (
      <div className="w-[40px] h-[40px] rounded-[10px] bg-newBgLineColor text-textItemBlur flex items-center justify-center mb-[6px]">
        {icon}
      </div>
    )}
    <div className="text-[14px] font-[600] text-newTextColor">{title}</div>
    {!!description && (
      <div className="text-[13px] text-textItemBlur max-w-[380px]">
        {description}
      </div>
    )}
    {!!action && <div className="mt-[10px]">{action}</div>}
  </div>
);

// 18px stroke icons used by the settings navigation and empty states
export const SettingsIcon: FC<{
  name: keyof typeof iconPaths;
  size?: number;
  className?: string;
}> = ({ name, size = 18, className }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.7"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className={className}
  >
    {iconPaths[name]}
  </svg>
);

const iconPaths = {
  general: (
    <>
      <path d="M20 7h-9" />
      <path d="M14 17H4" />
      <circle cx="17" cy="17" r="3" />
      <circle cx="7" cy="7" r="3" />
    </>
  ),
  appearance: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 3a9 9 0 0 1 0 18Z" fill="currentColor" />
    </>
  ),
  creatives: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="3" />
      <circle cx="9" cy="9.5" r="1.5" />
      <path d="m5 17 4.5-4 3 2.5L16 12l4 3.5" />
    </>
  ),
  teams: (
    <>
      <path d="M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 18.5V20" />
      <circle cx="10" cy="8" r="3.5" />
      <path d="M20 20v-1.5a3.5 3.5 0 0 0-2.5-3.35" />
      <path d="M15 4.65a3.5 3.5 0 0 1 0 6.7" />
    </>
  ),
  signatures: (
    <>
      <path d="M13 20h8" />
      <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </>
  ),
  hashtag_groups: (
    <>
      <path d="M5 9h15" />
      <path d="M4 15h15" />
      <path d="M10 3 8 21" />
      <path d="M16 3l-2 18" />
    </>
  ),
  sets: (
    <>
      <path d="m12 3 9 4.5-9 4.5-9-4.5Z" />
      <path d="m3 12 9 4.5 9-4.5" />
      <path d="m3 16.5 9 4.5 9-4.5" />
    </>
  ),
  autopost: (
    <>
      <path d="M5 11a8 8 0 0 1 8 8" />
      <path d="M5 4a15 15 0 0 1 15 15" />
      <circle cx="6" cy="18" r="1.25" fill="currentColor" />
    </>
  ),
  plugs: (
    <>
      <path d="M12 21v-4" />
      <path d="M9 7V3" />
      <path d="M15 7V3" />
      <path d="M6 7h12v4a6 6 0 0 1-12 0Z" />
    </>
  ),
  integrations: (
    <>
      <rect x="3.5" y="3.5" width="7" height="7" rx="1.75" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="1.75" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1.75" />
      <path d="M17 14v6" />
      <path d="M14 17h6" />
    </>
  ),
  webhooks: (
    <>
      <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
      <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
    </>
  ),
  apps: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2.5" />
      <path d="M3 9h18" />
      <path d="M7 6.5h.01" />
      <path d="M10 6.5h.01" />
    </>
  ),
  ai: (
    <>
      <path d="M12 4.5 13.8 10 19.5 12l-5.7 2L12 19.5 10.2 14l-5.7-2 5.7-2Z" />
      <path d="M18.5 4v3M17 5.5h3" />
    </>
  ),
  agents: (
    <>
      <path d="m5 16 5-4-5-4" />
      <path d="M13 17h6" />
    </>
  ),
  logs: (
    <>
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z" />
      <path d="M14 3v5h5" />
      <path d="M9 13h6" />
      <path d="M9 17h4" />
    </>
  ),
  setup: (
    <>
      <path d="M9 4.5H7A2 2 0 0 0 5 6.5V19a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V6.5a2 2 0 0 0-2-2h-2" />
      <rect x="9" y="3" width="6" height="3.5" rx="1" />
      <path d="m9 13.5 2 2 4-4" />
    </>
  ),
  legal: (
    <>
      <path d="M12 21s7.5-3.5 7.5-9.5V5.5L12 3 4.5 5.5v6C4.5 17.5 12 21 12 21Z" />
      <path d="m9 12 2 2 4-4" />
    </>
  ),
  updates: (
    <>
      <path d="M20.5 12a8.5 8.5 0 1 1-2.6-6.1L20.5 8.5" />
      <path d="M20.5 3.5v5h-5" />
    </>
  ),
  plus: (
    <>
      <path d="M12 5v14" />
      <path d="M5 12h14" />
    </>
  ),
  canva: (
    <>
      <rect x="3.5" y="3.5" width="12" height="12" rx="3" />
      <path d="M19 8.5a1.5 1.5 0 0 1 1.5 1.5v7.5a3 3 0 0 1-3 3H10A1.5 1.5 0 0 1 8.5 19" />
      <path d="M9.5 7v5M7 9.5h5" />
    </>
  ),
};

export type SettingsIconName = keyof typeof iconPaths;
