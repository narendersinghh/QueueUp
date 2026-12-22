'use client';

import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { useCallback } from 'react';
import useSWR from 'swr';
import { useUser } from '@gitroom/frontend/components/layout/user.context';

export const useIntegrationList = () => {
  const fetch = useFetch();
  const user = useUser();

  const load = useCallback(async (path: string) => {
    const response = await fetch(path);
    if (!response.ok) {
      throw new Error('Could not load the channels');
    }
    return (await response.json()).integrations;
  }, []);

  // graphic designers and content creators can't list the channels
  return useSWR(user?.creativeOnly ? null : '/integrations/list', load, {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    revalidateIfStale: false,
    revalidateOnMount: true,
    refreshWhenHidden: false,
    refreshWhenOffline: false,
    fallbackData: [],
  });
};