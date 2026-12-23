'use client';

import { useCallback } from 'react';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { useToaster } from '@gitroom/react/toaster/toaster';

// The answer of a change, or false after showing what went wrong
export const useSettingsRequest = () => {
  const fetch = useFetch();
  const toast = useToaster();
  return useCallback(
    async (url: string, options: RequestInit, error: string) => {
      try {
        const response = await fetch(url, options);
        const body = await response.json().catch(() => ({} as any));
        if (response.ok) {
          return body ?? {};
        }
        toast.show(
          (Array.isArray(body?.message) ? body.message[0] : body?.message) ||
            error,
          'warning'
        );
      } catch (err) {
        toast.show(error, 'warning');
      }
      return false;
    },
    []
  );
};
