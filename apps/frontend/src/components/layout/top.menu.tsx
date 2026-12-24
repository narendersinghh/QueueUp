'use client';

import { FC, ReactNode } from 'react';
import clsx from 'clsx';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useUser } from '@gitroom/frontend/components/layout/user.context';
import { useVariables } from '@gitroom/react/helpers/variable.context';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { MenuItem } from '@gitroom/frontend/components/new-layout/menu-item';

interface MenuItemInterface {
  name: string;
  icon: ReactNode;
  path: string;
  role?: string[];
  hide?: boolean;
  // also for graphic designers and content creators
  creative?: boolean;
  requireBilling?: boolean;
  onClick?: () => void;
}

// the icons of the main pages: one grid, one size and one line width
const menuIcon = (path: ReactNode) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    {path}
  </svg>
);

export const useMenuItem = () => {
  const { isGeneral, automations } = useVariables();
  const t = useT();

  const firstMenu = [
    {
      name: t('home', 'Home'),
      icon: menuIcon(
        <path d="M3.5 11.3 10.7 4.6a2 2 0 0 1 2.7 0l7.1 6.7M5.5 9.7v7.8a3 3 0 0 0 3 3h7a3 3 0 0 0 3-3V9.7M9.7 20.5v-4.2a2.3 2.3 0 0 1 4.6 0v4.2" />
      ),
      path: '/home',
    },
    {
      name: isGeneral ? t('calendar', 'Calendar') : t('launches', 'Launches'),
      icon: menuIcon(
        <>
          <rect x="3.5" y="5" width="17" height="15.5" rx="3.5" />
          <path d="M3.5 10h17M8 3v4M16 3v4M8 14h.01M12 14h.01M16 14h.01M8 17h.01M12 17h.01" />
        </>
      ),
      path: '/launches',
    },
    {
      name: t('creatives', 'Creatives'),
      creative: true,
      icon: menuIcon(
        <path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.3 0 2-.9 2-1.9 0-1.3-1-1.6-1-2.7 0-.9.7-1.6 1.7-1.6h2.1a3.7 3.7 0 0 0 3.7-3.7c0-4-3.8-7.1-8.5-7.1ZM7.5 12.5h.01M9.5 8.3h.01M14.5 8.3h.01" />
      ),
      path: '/creatives',
    },
    {
      name: 'Agent',
      icon: menuIcon(
        <>
          <path d="M20.5 12.5V13a5.5 5.5 0 0 1-5.5 5.5h-3.5L7 21.5v-3.2A5.5 5.5 0 0 1 3.5 13v-2A5.5 5.5 0 0 1 9 5.5h3.5" />
          <path d="M18 2.5c.4 2.3 1.2 3.1 3.5 3.5-2.3.4-3.1 1.2-3.5 3.5-.4-2.3-1.2-3.1-3.5-3.5 2.3-.4 3.1-1.2 3.5-3.5ZM8.5 12h.01M12 12h.01M15.5 12h.01" />
        </>
      ),
      path: '/agents',
      creative: true,
    },
    {
      name: t('analytics', 'Analytics'),
      icon: menuIcon(
        <>
          <path d="M3.5 20.5h17" />
          <rect x="4.5" y="12" width="3.6" height="5.5" rx="1.2" />
          <rect x="10.2" y="4" width="3.6" height="13.5" rx="1.2" />
          <rect x="15.9" y="8.5" width="3.6" height="9" rx="1.2" />
        </>
      ),
      path: '/analytics',
    },
    {
      name: t('automations', 'Automations'),
      hide: !automations,
      icon: (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="21"
          height="21"
          viewBox="0 0 21 21"
          fill="none"
        >
          <path
            d="M11.5 1.5L2.5 12.5H10.5L9.5 19.5L18.5 8.5H10.5L11.5 1.5Z"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      ),
      path: '/automations',
    },
    {
      name: t('media', 'Media'),
      icon: menuIcon(
        <>
          <rect x="3.5" y="4" width="17" height="16" rx="3.5" />
          <circle cx="8.7" cy="9.2" r="1.7" />
          <path d="m4 17 4.3-3.8a1.5 1.5 0 0 1 2 0l2.2 2 2.7-2.7a1.5 1.5 0 0 1 2.1 0l3.2 3.2" />
        </>
      ),
      path: '/media',
    },
    {
      name: t('post_tools', 'Post tools'),
      icon: menuIcon(
        <>
          <path d="M4 20.5 14.2 10.3M12.6 8.7l2.7 2.7" />
          <path d="M17.5 3.5c.3 1.9 1.1 2.7 3 3-1.9.3-2.7 1.1-3 3-.3-1.9-1.1-2.7-3-3 1.9-.3 2.7-1.1 3-3ZM8 4c.2 1.3.7 1.8 2 2-1.3.2-1.8.7-2 2-.2-1.3-.7-1.8-2-2 1.3-.2 1.8-.7 2-2ZM18.5 14.5c.2 1.3.7 1.8 2 2-1.3.2-1.8.7-2 2-.2-1.3-.7-1.8-2-2 1.3-.2 1.8-.7 2-2Z" />
        </>
      ),
      path: '/post-tools',
    },
  ] satisfies MenuItemInterface[] as MenuItemInterface[];

  const secondMenu = [
    {
      name: t('billing', 'Billing'),
      icon: (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="20"
          height="21"
          viewBox="0 0 20 21"
          fill="none"
        >
          <path
            d="M7.08341 12.7225C7.08341 13.7964 7.95397 14.667 9.02786 14.667H10.8334C11.984 14.667 12.9167 13.7343 12.9167 12.5837C12.9167 11.4331 11.984 10.5003 10.8334 10.5003H9.16675C8.01615 10.5003 7.08341 9.56759 7.08341 8.41699C7.08341 7.2664 8.01615 6.33366 9.16675 6.33366H10.9723C12.0462 6.33366 12.9167 7.20422 12.9167 8.2781M10.0001 5.08366V6.33366M10.0001 14.667V15.917M18.3334 10.5003C18.3334 15.1027 14.6025 18.8337 10.0001 18.8337C5.39771 18.8337 1.66675 15.1027 1.66675 10.5003C1.66675 5.89795 5.39771 2.16699 10.0001 2.16699C14.6025 2.16699 18.3334 5.89795 18.3334 10.5003Z"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      ),
      path: '/billing',
      role: ['ADMIN', 'SUPERADMIN'],
      requireBilling: true,
    },
    {
      name: t('logs', 'Logs'),
      icon: menuIcon(
        <path d="M13.5 3.5H8a3 3 0 0 0-3 3v11a3 3 0 0 0 3 3h8a3 3 0 0 0 3-3V9l-5.5-5.5ZM13.5 3.5V9H19M9 13h6M9 16.5h4" />
      ),
      path: '/logs',
      role: ['ADMIN', 'SUPERADMIN'],
    },
    {
      name: t('settings', 'Settings'),
      icon: (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="20"
          height="21"
          viewBox="0 0 20 21"
          fill="none"
        >
          <path
            d="M7.82912 16.6429L8.31616 17.7383C8.46094 18.0644 8.69722 18.3414 8.99635 18.5358C9.29547 18.7303 9.64458 18.8337 10.0013 18.8337C10.3581 18.8337 10.7072 18.7303 11.0063 18.5358C11.3055 18.3414 11.5417 18.0644 11.6865 17.7383L12.1736 16.6429C12.3469 16.2542 12.6386 15.9302 13.0069 15.717C13.3776 15.5032 13.8063 15.4121 14.2319 15.4568L15.4236 15.5837C15.7783 15.6212 16.1363 15.555 16.4541 15.3931C16.772 15.2312 17.0361 14.9806 17.2143 14.6716C17.3928 14.3628 17.4778 14.0089 17.4591 13.6527C17.4403 13.2966 17.3186 12.9535 17.1087 12.6651L16.4032 11.6957C16.152 11.3479 16.0177 10.9293 16.0199 10.5003C16.0198 10.0725 16.1553 9.65562 16.4069 9.30959L17.1125 8.34014C17.3223 8.05179 17.444 7.70872 17.4628 7.35255C17.4815 6.99639 17.3965 6.64244 17.218 6.33366C17.0398 6.02469 16.7757 5.77407 16.4578 5.61218C16.14 5.4503 15.782 5.3841 15.4273 5.42162L14.2356 5.54847C13.81 5.59317 13.3813 5.50209 13.0106 5.28829C12.6415 5.07387 12.3498 4.74812 12.1773 4.35773L11.6865 3.26236C11.5417 2.9363 11.3055 2.65925 11.0063 2.46482C10.7072 2.27039 10.3581 2.16693 10.0013 2.16699C9.64458 2.16693 9.29547 2.27039 8.99635 2.46482C8.69722 2.65925 8.46094 2.9363 8.31616 3.26236L7.82912 4.35773C7.65656 4.74812 7.36485 5.07387 6.99579 5.28829C6.62513 5.50209 6.19634 5.59317 5.77079 5.54847L4.57542 5.42162C4.22069 5.3841 3.8627 5.4503 3.54485 5.61218C3.22699 5.77407 2.96293 6.02469 2.78468 6.33366C2.60619 6.64244 2.52116 6.99639 2.5399 7.35255C2.55864 7.70872 2.68034 8.05179 2.89023 8.34014L3.59579 9.30959C3.8474 9.65562 3.9829 10.0725 3.98282 10.5003C3.9829 10.9282 3.8474 11.345 3.59579 11.6911L2.89023 12.6605C2.68034 12.9489 2.55864 13.2919 2.5399 13.6481C2.52116 14.0043 2.60619 14.3582 2.78468 14.667C2.96311 14.9758 3.2272 15.2263 3.54501 15.3882C3.86282 15.55 4.22072 15.6163 4.57542 15.579L5.76708 15.4522C6.19264 15.4075 6.62143 15.4986 6.99208 15.7124C7.36252 15.9262 7.65559 16.252 7.82912 16.6429Z"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M9.99985 13.0003C11.3806 13.0003 12.4999 11.881 12.4999 10.5003C12.4999 9.11961 11.3806 8.00033 9.99985 8.00033C8.61914 8.00033 7.49985 9.11961 7.49985 10.5003C7.49985 11.881 8.61914 13.0003 9.99985 13.0003Z"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      ),
      path: '/settings',
      creative: true,
      role: ['ADMIN', 'USER', 'SUPERADMIN'],
    },
  ] satisfies MenuItemInterface[] as MenuItemInterface[];

  return {
    all: [...firstMenu, ...secondMenu],
    firstMenu,
    secondMenu,
  };
};

// the menu entries this user can open, also listed by the command palette
export const useVisibleMenuItems = () => {
  const user = useUser();
  const { firstMenu, secondMenu } = useMenuItem();
  const { isGeneral, billingEnabled } = useVariables();
  const visible = (f: MenuItemInterface) => {
    if (f.hide) {
      return false;
    }
    if (user?.creativeOnly && !f.creative) {
      return false;
    }
    if (f.requireBilling && !billingEnabled) {
      return false;
    }
    if (f.name === 'Billing' && user?.isLifetime) {
      return false;
    }
    if (f.role) {
      return f.role.includes(user?.role!);
    }
    return true;
  };
  return {
    firstMenu:
      // @ts-ignore
      user?.orgId &&
      // @ts-ignore
      (user.tier !== 'FREE' || !isGeneral || !billingEnabled)
        ? firstMenu.filter(visible)
        : [],
    secondMenu: secondMenu.filter(visible),
  };
};

export const TopMenu: FC = () => {
  const { firstMenu, secondMenu } = useVisibleMenuItems();
  return (
    <>
      <div className="flex flex-1 flex-col gap-[6px] blurMe">
        {firstMenu.map((item) => (
          <MenuItem
            path={item.path}
            label={item.name}
            icon={item.icon}
            key={item.name}
            onClick={item.onClick}
          />
        ))}
      </div>
      <div className="flex flex-col gap-[6px] pt-[12px] mt-[12px] border-t border-newBorder blurMe">
        {secondMenu.map((item) => (
          <MenuItem
            path={item.path}
            label={item.name}
            icon={item.icon}
            key={item.name}
            onClick={item.onClick}
          />
        ))}
      </div>
    </>
  );
};

// the main pages at the bottom of the screen on phones, the others are in More
export const BottomMenu: FC<{ open: boolean; openMenu: () => void }> = ({
  open,
  openMenu,
}) => {
  const t = useT();
  const currentPath = usePathname();
  const { firstMenu, secondMenu } = useVisibleMenuItems();
  const all = [...firstMenu, ...secondMenu];
  const main = all.length > 5 ? all.slice(0, 4) : all;
  const inMore =
    main.length < all.length &&
    !main.some((item) => currentPath.indexOf(item.path) === 0);
  const className = (active: boolean) =>
    clsx(
      'relative flex-1 min-w-0 h-[60px] flex flex-col items-center justify-center gap-[4px] font-[500] transition-colors',
      active ? 'text-newTextColor' : 'text-textItemBlur'
    );
  const inner = (label: string, icon: ReactNode, active: boolean) => (
    <>
      {active && (
        <span className="absolute top-0 h-[3px] w-[32px] rounded-b-[3px] bg-brand-yellow" />
      )}
      <span className="w-[20px] h-[20px] flex items-center justify-center [&>svg]:max-w-[20px] [&>svg]:max-h-[20px]">
        {icon}
      </span>
      <span className="w-full truncate text-center text-[12px] leading-[1.2]">
        {label}
      </span>
    </>
  );

  return (
    <nav
      aria-label={t('main_pages', 'Main pages')}
      className="mix-dark nav-dark hidden mobile:flex fixed inset-x-0 bottom-0 z-[22] pb-[env(safe-area-inset-bottom)] bg-newBgColorInner border-t border-newBorder blurMe"
    >
      {main.map((item) => {
        const active = currentPath.indexOf(item.path) === 0;
        return (
          <Link
            key={item.path}
            href={item.path}
            aria-current={active ? 'page' : undefined}
            className={className(active)}
          >
            {inner(item.name, item.icon, active)}
          </Link>
        );
      })}
      {main.length < all.length && (
        <button
          type="button"
          onClick={openMenu}
          aria-expanded={open}
          aria-controls="left-menu"
          className={className(inMore)}
        >
          {inner(
            t('more_pages', 'More'),
            menuIcon(<path d="M4 7h16M4 12h16M4 17h16" />),
            inMore
          )}
        </button>
      )}
    </nav>
  );
};
