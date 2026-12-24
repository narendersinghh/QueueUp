'use client';

import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { LoadingComponent } from '@gitroom/frontend/components/layout/loading';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import useCookie from 'react-use-cookie';
export const AfterActivate = () => {
  const fetch = useFetch();
  const params = useParams();
  const [showLoader, setShowLoader] = useState(true);
  const run = useRef(false);
  const t = useT();
  const [datafast_visitor_id] = useCookie('datafast_visitor_id');

  useEffect(() => {
    if (!run.current) {
      run.current = true;
      loadCode();
    }
  }, []);
  const loadCode = useCallback(async () => {
    if (params.code) {
      const response = await fetch(`/auth/activate`, {
        method: 'POST',
        body: JSON.stringify({
          code: params.code,
          datafast_visitor_id,
        }),
        headers: {
          'Content-Type': 'application/json',
        },
      }).catch((): null => null);
      if (!response) {
        setShowLoader(false);
        return;
      }
      if (response.headers.get('onboarding')) {
        return;
      }
      const { can } = await response.json().catch(() => ({} as any));
      if (!can) {
        setShowLoader(false);
      }
    }
  }, []);
  return (
    <>
      {showLoader ? (
        <LoadingComponent />
      ) : (
        <div className="flex flex-col flex-1">
          <h1 className="font-heading text-[28px] leading-[34px] font-[650] text-start text-newTextColor">
            {t('activation_link_dead', 'This link does not work anymore')}
          </h1>
          <p className="mt-[6px] text-[14px] leading-[20px] text-textItemBlur">
            {t(
              'activation_link_used_description',
              'Your account is probably active: try to sign in. If that does not work, ask for a new email.'
            )}
          </p>
          <Link
            href="/auth/login"
            className="mt-[24px] h-[44px] rounded-[10px] bg-btnPrimary text-white text-[14px] font-[600] flex items-center justify-center hover:brightness-[1.15] transition-[filter]"
          >
            {t('sign_in', 'Sign in')}
          </Link>
          <Link
            href="/auth/activate"
            className="mt-[20px] text-center text-[14px] text-newTableTextFocused font-[500] hover:underline underline-offset-2"
          >
            {t('resend_activation_email', 'Resend activation email')}
          </Link>
        </div>
      )}
    </>
  );
};
