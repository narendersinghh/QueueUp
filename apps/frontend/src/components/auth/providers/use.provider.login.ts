'use client';

import { useCallback } from 'react';
import { useToaster } from '@gitroom/react/toaster/toaster';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { useT } from '@gitroom/react/translation/get.transation.service.client';

// Goes to the sign in page of a provider, like GOOGLE
export const useProviderLogin = (provider: string) => {
  const fetch = useFetch();
  const toaster = useToaster();
  const t = useT();
  return useCallback(async () => {
    const response = await fetch(`/auth/oauth/${provider}`).catch(
      (): null => null
    );
    const link = response?.ok ? await response.text() : '';
    if (!/^https?:\/\//.test(link)) {
      toaster.show(
        t(
          'provider_not_available',
          'This way to sign in does not work right now. Use your email.'
        ),
        'warning'
      );
      return;
    }
    window.location.href = link;
  }, []);
};
