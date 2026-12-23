'use client';

import React, { FC, ReactNode, forwardRef } from 'react';
import clsx from 'clsx';
import { newDayjs } from '@gitroom/frontend/components/layout/set.timezone';
import { useT } from '@gitroom/react/translation/get.transation.service.client';

// Shared bits of the two log tabs

export const inputClass =
  'h-[40px] bg-newBgColorInner border border-newBorder rounded-[10px] px-[12px] text-[14px] text-newTextColor placeholder:text-textItemBlur outline-none transition-shadow focus:border-btnPrimary focus:ring-[3px] focus:ring-brand-blue/15';

export const focusRing =
  'outline-none focus-visible:ring-2 focus-visible:ring-btnPrimary focus-visible:ring-offset-1 focus-visible:ring-offset-newBgColorInner';

export const ghostButton = clsx(
  'h-[40px] px-[14px] rounded-[10px] text-[14px] font-[500] flex items-center justify-center gap-[6px] border border-btnBorder bg-btnSimple text-newTextColor hover:bg-btnHover transition-colors disabled:opacity-50 disabled:pointer-events-none whitespace-nowrap',
  focusRing
);

export const primaryButton = clsx(
  'h-[40px] px-[16px] rounded-[10px] text-[14px] font-[600] flex items-center justify-center gap-[6px] bg-btnPrimary text-white hover:brightness-[1.15] transition-[filter] disabled:opacity-50 disabled:pointer-events-none whitespace-nowrap',
  focusRing
);

// A pill segmented control, like the theme and billing period switches
export const Segmented = <T extends string>({
  value,
  options,
  onChange,
  label,
  className,
  size = 'md',
}: {
  value: T;
  options: { value: T; label: ReactNode }[];
  onChange: (value: T) => void;
  label: string;
  className?: string;
  size?: 'sm' | 'md';
}) => (
  <div
    role="radiogroup"
    aria-label={label}
    className={clsx(
      'inline-flex p-[3px] gap-[2px] rounded-[10px] bg-newBgLineColor max-w-full overflow-x-auto',
      className
    )}
  >
    {options.map((option) => (
      <button
        key={option.value}
        type="button"
        role="radio"
        aria-checked={value === option.value}
        onClick={() => onChange(option.value)}
        className={clsx(
          'flex items-center gap-[6px] rounded-[8px] font-[500] whitespace-nowrap transition-colors',
          size === 'sm'
            ? 'h-[28px] px-[10px] text-[13px]'
            : 'h-[34px] px-[12px] text-[13px]',
          focusRing,
          value === option.value
            ? 'bg-newBgColorInner dark:bg-btnSimple text-newTextColor shadow-[0_1px_2px_rgba(16,24,40,0.08)]'
            : 'text-textItemBlur hover:text-newTextColor'
        )}
      >
        {option.label}
      </button>
    ))}
  </div>
);

export const Chip: FC<{
  active: boolean;
  onClick: () => void;
  children: ReactNode;
  title?: string;
}> = ({ active, onClick, children, title }) => (
  <button
    type="button"
    aria-pressed={active}
    title={title}
    onClick={onClick}
    className={clsx(
      'h-[30px] px-[12px] rounded-full text-[13px] font-[500] border flex items-center gap-[6px] whitespace-nowrap transition-colors',
      focusRing,
      active
        ? 'bg-boxFocused text-textItemFocused border-btnPrimary dark:border-newTableTextFocused'
        : 'border-btnBorder bg-btnSimple text-textItemBlur hover:text-newTextColor hover:bg-btnHover'
    )}
  >
    {children}
  </button>
);

export const SearchInput = forwardRef<
  HTMLInputElement,
  {
    value: string;
    onChange: (value: string) => void;
    placeholder: string;
    label: string;
    className?: string;
  }
>(({ value, onChange, placeholder, label, className }, ref) => (
  <div className={clsx('relative', className)}>
    <svg
      className="absolute start-[10px] top-1/2 -translate-y-1/2 text-textItemBlur pointer-events-none"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M21 21L16.65 16.65M19 11C19 15.4183 15.4183 19 11 19C6.58172 19 3 15.4183 3 11C3 6.58172 6.58172 3 11 3C15.4183 3 19 6.58172 19 11Z"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
    <input
      ref={ref}
      type="search"
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className={clsx(inputClass, 'w-full ps-[34px] pe-[34px]')}
    />
    <kbd className="absolute end-[10px] top-1/2 -translate-y-1/2 text-[11px] text-textItemBlur bg-newBgLineColor rounded-[5px] px-[6px] leading-[18px] pointer-events-none mobile:hidden">
      /
    </kbd>
  </div>
));
SearchInput.displayName = 'SearchInput';

export const Skeleton: FC<{ className?: string }> = ({ className }) => (
  <div
    className={clsx('animate-pulse rounded-[6px] bg-newBgLineColor', className)}
  />
);

export const ListSkeleton: FC<{ rows?: number }> = ({ rows = 6 }) => (
  <div className="flex flex-col" aria-busy="true" aria-live="polite">
    {Array.from({ length: rows }).map((_, index) => (
      <div
        key={index}
        className="flex items-center gap-[12px] px-[16px] py-[14px] border-b border-newTableBorder last:border-b-0"
      >
        <Skeleton className="w-[32px] h-[32px] !rounded-full shrink-0" />
        <div className="flex-1 flex flex-col gap-[8px]">
          <Skeleton className="h-[12px] w-[60%]" />
          <Skeleton className="h-[10px] w-[30%]" />
        </div>
        <Skeleton className="h-[20px] w-[64px] shrink-0" />
      </div>
    ))}
  </div>
);

export const EmptyState: FC<{
  icon?: ReactNode;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
}> = ({ icon, title, description, action }) => (
  <div className="flex flex-col items-center justify-center text-center gap-[8px] py-[56px] px-[20px]">
    {!!icon && (
      <div className="w-[40px] h-[40px] rounded-[10px] bg-boxFocused text-textItemFocused flex items-center justify-center mb-[8px] [&_svg]:w-[20px] [&_svg]:h-[20px]">
        {icon}
      </div>
    )}
    <div className="font-heading text-[16px] font-[600]">{title}</div>
    {!!description && (
      <div className="text-[14px] text-textItemBlur max-w-[420px]">
        {description}
      </div>
    )}
    {!!action && <div className="mt-[8px]">{action}</div>}
  </div>
);

export const NoAccess: FC = () => {
  const t = useT();
  return (
    <EmptyState
      icon={
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
          <path
            d="M7 11V7a5 5 0 0 1 10 0v4M5 11h14v10H5V11Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      }
      title={t('logs_admins_only', 'Only workspace admins can see logs')}
      description={t(
        'logs_admins_only_description',
        'Ask an admin of this workspace to give you the admin role, or to look into the logs for you.'
      )}
    />
  );
};

export const LoadFailed: FC<{ onRetry: () => void; title?: string }> = ({
  onRetry,
  title,
}) => {
  const t = useT();
  return (
    <EmptyState
      title={title || t('logs_load_failed', 'Could not load the logs')}
      description={t(
        'logs_load_failed_description',
        'Something went wrong while loading. Check your connection and try again.'
      )}
      action={
        <button type="button" className={ghostButton} onClick={onRetry}>
          {t('try_again', 'Try again')}
        </button>
      }
    />
  );
};

// "3 minutes ago", with the exact date and time on hover
export const RelativeTime: FC<{ date: string; prefix?: string }> = ({
  date,
  prefix,
}) => {
  const value = newDayjs(date);
  return (
    <time
      dateTime={date}
      title={`${prefix ? `${prefix} ` : ''}${value.format(
        'ddd, D MMM YYYY HH:mm:ss'
      )}`}
      className="whitespace-nowrap"
    >
      {value.fromNow()}
    </time>
  );
};

export const Avatar: FC<{
  name?: string | null;
  email?: string | null;
  picture?: string | null;
  size?: number;
}> = ({ name, email, picture, size = 32 }) => {
  const label = (name || email || '?').trim();
  const initials =
    label
      .split(/[\s@._-]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join('') || '?';
  if (picture) {
    return (
      <img
        src={picture}
        alt=""
        width={size}
        height={size}
        style={{ width: size, height: size }}
        className="rounded-full object-cover shrink-0 bg-newBgLineColor"
      />
    );
  }
  return (
    <div
      aria-hidden="true"
      style={{ width: size, height: size }}
      className="rounded-full shrink-0 bg-newBgLineColor text-textItemBlur flex items-center justify-center text-[12px] font-[600]"
    >
      {initials}
    </div>
  );
};

// The definition list of an expanded row
export const DetailGrid: FC<{
  items: { label: string; value?: ReactNode; mono?: boolean }[];
}> = ({ items }) => (
  <dl className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-[16px] gap-y-[6px] text-[13px]">
    {items
      .filter((item) => item.value !== undefined && item.value !== '')
      .map((item) => (
        <React.Fragment key={item.label}>
          <dt className="text-textItemBlur">{item.label}</dt>
          <dd
            className={clsx(
              'break-all min-w-0',
              item.mono && 'font-mono text-[12px]'
            )}
          >
            {item.value}
          </dd>
        </React.Fragment>
      ))}
  </dl>
);

export const DownloadIcon: FC = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M12 4v12m0 0-5-5m5 5 5-5M5 20h14"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const Pager: FC<{
  page: number;
  pageSize: number;
  total: number;
  onChange: (page: number) => void;
}> = ({ page, pageSize, total, onChange }) => {
  const t = useT();
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (total <= pageSize) {
    return null;
  }
  const first = (page - 1) * pageSize + 1;
  const last = Math.min(total, page * pageSize);
  return (
    <nav
      aria-label={t('pagination', 'Pagination')}
      className="flex items-center justify-between gap-[12px] px-[16px] py-[12px] border-t border-newTableBorder text-[13px] text-textItemBlur"
    >
      <div>
        {t('logs_showing_range', '{{first}}–{{last}} of {{total}}', {
          first,
          last,
          total,
        })}
      </div>
      <div className="flex items-center gap-[8px]">
        <button
          type="button"
          className={ghostButton}
          disabled={page <= 1}
          onClick={() => onChange(page - 1)}
        >
          {t('previous', 'Previous')}
        </button>
        <span className="mobile:hidden">
          {t('logs_page_of', 'Page {{page}} of {{pages}}', { page, pages })}
        </span>
        <button
          type="button"
          className={ghostButton}
          disabled={page >= pages}
          onClick={() => onChange(page + 1)}
        >
          {t('next', 'Next')}
        </button>
      </div>
    </nav>
  );
};

// "/" focuses the search (unless typing somewhere already)
export const isTypingTarget = (target: EventTarget | null) => {
  const element = target as HTMLElement | null;
  return (
    !!element &&
    (element.tagName === 'INPUT' ||
      element.tagName === 'TEXTAREA' ||
      element.tagName === 'SELECT' ||
      element.isContentEditable)
  );
};
