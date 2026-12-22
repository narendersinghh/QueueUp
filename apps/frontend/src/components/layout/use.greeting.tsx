'use client';

import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { useUser } from '@gitroom/frontend/components/layout/user.context';
import { newDayjs } from '@gitroom/frontend/components/layout/set.timezone';

export const useGreeting = () => {
  const t = useT();
  const user = useUser();
  const name = user?.name?.trim().split(' ')[0];
  const hour = newDayjs().hour();
  const greeting =
    hour < 12
      ? t('good_morning', 'Good morning')
      : hour < 17
      ? t('good_afternoon', 'Good afternoon')
      : t('good_evening', 'Good evening');
  return name ? `${greeting}, ${name}` : greeting;
};
