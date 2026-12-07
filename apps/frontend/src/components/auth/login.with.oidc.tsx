'use client';

import { OauthProvider } from '@gitroom/frontend/components/auth/providers/oauth.provider';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { useVariables } from '@gitroom/react/helpers/variable.context';

export const LoginWithOidc = () => {
  const { isGeneral, genericOauth } = useVariables();
  const t = useT();

  if (!(isGeneral && genericOauth)) {
    return null;
  }

  return (
    <>
      <div>
        <h1 className="font-heading text-[28px] leading-[34px] font-[650] tracking-[-0.02em] text-start text-newTextColor mb-[20px]">
          {t('sign_up', 'Sign Up')}
        </h1>
      </div>
      <OauthProvider />
      <div className="h-[1px] my-[20px] bg-newBorder" />
    </>
  );
};
