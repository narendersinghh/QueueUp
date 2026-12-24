'use client';

import { FC, KeyboardEvent, MouseEvent, ReactNode, Ref } from 'react';
import clsx from 'clsx';
import ImageWithFallback from '@gitroom/react/helpers/image.with.fallback';
import {
  isBrandMark,
  PlatformIcon,
} from '@gitroom/frontend/components/ui/platform.icon.component';
import {
  clientColor,
  clientInitials,
  clientWash,
} from '@gitroom/frontend/components/launches/select.customer';
import { useT } from '@gitroom/react/translation/get.transation.service.client';

// The side panel with the client folders and their channels, the calendar and
// the analytics show the same one.

export const channelsPanelClass =
  'mix-dark text-newTextColor bg-newBgColorInner px-[14px] pt-[16px] pb-[12px] group-[.sidebar]:px-[12px] flex flex-col gap-[14px] transition-all absolute start-0 top-0 w-full h-full mobile:static mobile:h-auto overflow-x-hidden overflow-y-auto scrollbar scrollbar-thumb-fifth scrollbar-track-newBgColor';

export const channelRowClass =
  'flex gap-[10px] group-[.sidebar]:gap-[2px] items-center h-[36px] px-[6px] group-[.sidebar]:px-[4px] rounded-[8px] text-[13px] group/profile transition-colors';

export const OpenClose: FC<{
  isOpen: boolean;
}> = (props) => {
  const { isOpen } = props;
  return (
    <svg
      width="11"
      height="6"
      viewBox="0 0 22 12"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={clsx(
        'rotate-180 transition-all',
        isOpen ? 'rotate-180' : 'rotate-90'
      )}
    >
      <path
        d="M21.9245 11.3823C21.8489 11.5651 21.7207 11.7213 21.5563 11.8312C21.3919 11.9411 21.1986 11.9998 21.0008 11.9998H1.00079C0.802892 12 0.609399 11.9414 0.444805 11.8315C0.280212 11.7217 0.151917 11.5654 0.076165 11.3826C0.000412494 11.1998 -0.0193921 10.9986 0.0192583 10.8045C0.0579087 10.6104 0.153276 10.4322 0.293288 10.2923L10.2933 0.29231C10.3862 0.199333 10.4964 0.125575 10.6178 0.0752506C10.7392 0.0249263 10.8694 -0.000976562 11.0008 -0.000976562C11.1322 -0.000976562 11.2623 0.0249263 11.3837 0.0752506C11.5051 0.125575 11.6154 0.199333 11.7083 0.29231L21.7083 10.2923C21.8481 10.4322 21.9433 10.6105 21.9818 10.8045C22.0202 10.9985 22.0003 11.1996 21.9245 11.3823Z"
        fill="currentColor"
      />
    </svg>
  );
};

export const ChannelsPanelTitle: FC<{
  count: number;
  collapsed: boolean;
  onCollapse: () => void;
  className?: string;
  children?: ReactNode;
}> = ({ count, collapsed, onCollapse, className, children }) => {
  const t = useT();
  return (
    <div
      className={clsx(
        'flex items-center gap-[8px] min-h-[32px] group-[.sidebar]:justify-center',
        className
      )}
    >
      <h2 className="group-[.sidebar]:hidden flex-1 min-w-0 flex items-center gap-[8px] font-heading text-[15px] font-[600] text-newTextColor">
        <span className="truncate">{t('channels')}</span>
        {count > 0 && (
          <span className="h-[20px] min-w-[20px] px-[6px] rounded-full bg-newBgLineColor text-[11px] font-[600] tabular-nums text-textItemBlur flex items-center justify-center">
            {count}
          </span>
        )}
      </h2>
      {children}
      <button
        type="button"
        onClick={onCollapse}
        aria-label={
          collapsed ? t('expand', 'Expand') : t('collapse', 'Collapse')
        }
        data-tooltip-id="tooltip"
        data-tooltip-content={
          collapsed ? t('expand', 'Expand') : t('collapse', 'Collapse')
        }
        className="mobile:hidden w-[32px] h-[32px] rounded-[8px] flex items-center justify-center text-textItemBlur hover:text-newTextColor hover:bg-boxHover"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          className="rtl:rotate-180 group-[.sidebar]:rotate-180 transition-transform"
        >
          <rect
            x="3"
            y="4"
            width="18"
            height="16"
            rx="3"
            stroke="currentColor"
            strokeWidth="1.7"
          />
          <path
            d="M9 4v16M15.5 10l-2 2 2 2"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>
    </div>
  );
};

export const ChannelsSearch: FC<{
  value: string;
  onChange: (value: string) => void;
  className?: string;
}> = ({ value, onChange, className }) => {
  const t = useT();
  return (
    <div className={clsx('relative', className)}>
      <svg className="absolute start-[11px] top-1/2 -translate-y-1/2 text-textItemBlur pointer-events-none" width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="2" />
        <path d="m20 20-3.5-3.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
      <input
        id="channel-search"
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => e.key === 'Escape' && onChange('')}
        placeholder={t('search_channels', 'Search channels')}
        aria-label={t('search_channels', 'Search channels')}
        className="w-full h-[34px] ps-[32px] pe-[10px] rounded-[8px] bg-newBgColor border border-btnBorder text-[13px] text-newTextColor placeholder:text-textItemBlur outline-none transition-colors focus-visible:border-btnPrimary focus-visible:ring-[3px] focus-visible:ring-boxFocused"
      />
    </div>
  );
};

export const NoChannelsMatch: FC = () => {
  const t = useT();
  return (
    <div className="text-[13px] text-textItemBlur text-center py-[16px]">
      {t('no_channels_match', 'No channels match your search')}
    </div>
  );
};

// The channels of a client, in a box of the client's colour
export const ClientFolder: FC<{
  id: string;
  name: string;
  channels: Array<{ id: string; name: string; picture?: string | null }>;
  // without a header there is no box either
  header: boolean;
  collapsed: boolean;
  isOpen: boolean;
  onToggle: (e: MouseEvent | KeyboardEvent) => void;
  // keeps the hover colour of the name row
  highlight?: boolean;
  // buttons of the name row, they take the place of the count on hover
  actions?: ReactNode;
  // on phones the folder and its channels are one row
  phoneRow?: boolean;
  className?: string;
  boxRef?: Ref<HTMLDivElement>;
  children: ReactNode;
}> = (props) => {
  const {
    id,
    name,
    channels,
    header,
    collapsed,
    isOpen,
    onToggle,
    highlight,
    actions,
    phoneRow,
    className,
    boxRef,
    children,
  } = props;
  const t = useT();
  const color = clientColor(id);
  const label = name || t('no_client', 'No client');
  const wash = (percent: number) =>
    name && color && !collapsed
      ? { backgroundImage: clientWash(color, percent) }
      : undefined;
  return (
    <div
      className={clsx(
        'flex flex-col relative rounded-[12px] transition-colors',
        // each client is its own box, washed with its colour
        header && !collapsed && 'border border-newBorder p-[8px]',
        phoneRow &&
          'mobile:flex-row mobile:items-center mobile:gap-[6px] mobile:p-[4px] mobile:shrink-0',
        className
      )}
      // a light wash of the client's colour, so boxes next to each other read
      // as different clients
      style={header ? wash(9) : undefined}
      ref={boxRef}
    >
      {header && (
        <div
          role="button"
          tabIndex={0}
          aria-expanded={isOpen}
          onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onToggle(e)}
          className={clsx(
            'flex items-center gap-[8px] h-[32px] px-[6px] rounded-[8px] cursor-pointer group/folder select-none transition-colors',
            collapsed && 'justify-center',
            highlight ? 'bg-boxHover' : 'hover:bg-boxHover',
            phoneRow && 'mobile:shrink-0'
          )}
          // the client's name row is a shade deeper than its box
          style={wash(16)}
          onClick={onToggle}
          {...(collapsed
            ? {
                'data-tooltip-id': 'tooltip',
                'data-tooltip-content': `${label} (${channels.length})`,
              }
            : {})}
        >
          {!collapsed && (
            <span className="text-textItemBlur w-[12px] flex justify-center">
              <OpenClose isOpen={isOpen} />
            </span>
          )}
          {name ? (
            <span
              className="w-[20px] h-[20px] min-w-[20px] rounded-[6px] flex items-center justify-center text-[9px] font-[700] tracking-[0.02em] text-white"
              style={{ backgroundColor: color }}
            >
              {clientInitials(name)}
            </span>
          ) : (
            <span className="w-[20px] h-[20px] min-w-[20px] rounded-[6px] flex items-center justify-center border border-dashed border-textItemBlur text-textItemBlur text-[11px]">
              ?
            </span>
          )}
          {!collapsed && (
            <>
              <span
                className={clsx(
                  'flex-1 min-w-0 truncate text-[13px] font-[600] text-newTextColor',
                  !name && '!text-textItemBlur font-[500]',
                  phoneRow && 'mobile:flex-none mobile:max-w-[140px]'
                )}
              >
                {label}
              </span>
              {actions}
              <span
                className={clsx(
                  'min-w-[20px] h-[18px] px-[4px] text-[11px] font-[500] tabular-nums text-textItemBlur flex items-center justify-end',
                  !!actions && 'group-hover/folder:hidden'
                )}
              >
                {channels.length}
              </span>
            </>
          )}
        </div>
      )}
      {!isOpen && !collapsed && (
        <div
          className={clsx(
            'flex -space-x-[6px] rtl:space-x-reverse ps-[32px] pt-[2px] pb-[6px] cursor-pointer',
            phoneRow && 'mobile:hidden'
          )}
          onClick={onToggle}
        >
          {channels.slice(0, 6).map((channel) => (
            <ImageWithFallback
              key={channel.id}
              fallbackSrc={'/no-picture.jpg'}
              src={channel.picture || '/no-picture.jpg'}
              className="rounded-full border-2 border-newBgColorInner"
              alt={channel.name}
              width={20}
              height={20}
            />
          ))}
          {channels.length > 6 && (
            <span className="w-[20px] h-[20px] rounded-full bg-newBgLineColor border-2 border-newBgColorInner text-[9px] font-[600] text-textItemBlur flex items-center justify-center">
              +{channels.length - 6}
            </span>
          )}
        </div>
      )}
      <div
        className={clsx(
          'gap-[1px] flex flex-col relative pt-[4px]',
          header && !collapsed && 'mt-[4px] border-t border-newBorder',
          phoneRow &&
            'mobile:flex-row mobile:gap-[6px] mobile:mt-0 mobile:pt-0 mobile:border-t-0',
          !isOpen && 'hidden'
        )}
      >
        {children}
      </div>
    </div>
  );
};

// The picture of a channel with its reconnect mark and platform
export const ChannelPicture: FC<{
  integration: any;
  collapsed: boolean;
  // the row is selected
  active?: boolean;
  // links a brand mark to the channel
  linkMark?: boolean;
  onContinue?: () => void;
}> = ({ integration, collapsed, active, linkMark, onContinue }) => (
  <div
    className={clsx(
      // isolated: the reconnect mark stays under the popups
      'relative isolate flex justify-center items-center shrink-0',
      !isBrandMark(integration.identifier) &&
        integration.disabled &&
        'opacity-50'
    )}
  >
    {(integration.inBetweenSteps || integration.refreshNeeded) && (
      <div
        className="absolute start-0 top-0 w-[28px] h-[28px] cursor-pointer"
        onClick={integration.refreshNeeded ? undefined : onContinue}
      >
        <div className="bg-red-500 text-white w-[13px] h-[13px] rounded-full -start-[5px] -top-[4px] absolute z-[200] text-[9px] flex justify-center items-center">
          !
        </div>
        <div className="bg-primary/60 w-[28px] h-[28px] start-0 top-0 absolute rounded-full z-[199]" />
      </div>
    )}
    <ImageWithFallback
      fallbackSrc={'/no-picture.jpg'}
      src={integration.picture || '/no-picture.jpg'}
      className={clsx(
        'rounded-full min-w-[28px] min-h-[28px] object-cover',
        isBrandMark(integration.identifier) &&
          integration.disabled &&
          'opacity-50'
      )}
      alt={integration.identifier}
      width={28}
      height={28}
    />
    {/* a brand mark stays above the reconnect overlay (z-[199]), the
        wrapper is isolated so it stays under the tooltips, and it hangs a
        little off the corner to hide less of the picture */}
    {/* a brand mark can't be shrunk or cover the picture, it sits at the end
        of the row instead (see ChannelBrandMark) */}
    {(!isBrandMark(integration.identifier) || collapsed) && (
      <PlatformIcon
        identifier={integration.identifier}
        size={14}
        inactive={integration.disabled}
        channel={brandMarkChannel(integration, linkMark)}
        className="absolute -bottom-[3px] -end-[4px]"
        iconClassName={clsx(
          'z-10 rounded-full ring-2',
          active
            ? 'ring-boxFocused'
            : 'ring-newBgColorInner group-hover/profile:ring-boxHover'
        )}
        markClassName={clsx(
          'z-[201] -mb-[5px] -me-[3px] transition-all',
          active
            ? 'bg-boxFocused'
            : 'bg-newBgColorInner group-hover/profile:bg-boxHover'
        )}
      />
    )}
  </div>
);

export const ChannelBrandMark: FC<{
  integration: any;
  collapsed: boolean;
  linkMark?: boolean;
}> = ({ integration, collapsed, linkMark }) =>
  isBrandMark(integration.identifier) && !collapsed ? (
    <PlatformIcon
      identifier={integration.identifier}
      size={14}
      inactive={integration.disabled}
      channel={brandMarkChannel(integration, linkMark)}
      className="group-[.sidebar]:hidden"
    />
  ) : null;

const brandMarkChannel = (integration: any, linkMark?: boolean) =>
  !linkMark || integration.refreshNeeded || integration.inBetweenSteps
    ? undefined
    : integration.internalId;
