'use client';

import { usePathname } from 'next/navigation';
import { useMemo } from 'react';
import { useMenuItem } from '@gitroom/frontend/components/layout/top.menu';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
export const Title = () => {
  const path = usePathname();
  const t = useT();
  const { all: menuItems } = useMenuItem();
  const currentTitle = useMemo(() => {
    // the admin pages are not in the menu
    return [
      ...menuItems,
      { path: '/admin/errors', name: t('admin_errors', 'Admin errors') },
      { path: '/admin/stats', name: t('admin_stats', 'Admin stats') },
    ].find((item) => path.indexOf(item.path) > -1)?.name;
  }, [path]);

  return <h1 className="truncate">{currentTitle}</h1>;
};
