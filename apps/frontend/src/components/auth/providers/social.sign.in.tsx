'use client';

import { FC } from 'react';
import dynamic from 'next/dynamic';
import { useVariables } from '@gitroom/react/helpers/variable.context';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { GithubProvider } from '@gitroom/frontend/components/auth/providers/github.provider';
import { OauthProvider } from '@gitroom/frontend/components/auth/providers/oauth.provider';
import { AppleProvider } from '@gitroom/frontend/components/auth/providers/apple.provider';
import { FarcasterProvider } from '@gitroom/frontend/components/auth/providers/farcaster.provider';
import { WalletUiProvider } from '@gitroom/frontend/components/auth/providers/placeholder/wallet.ui.provider';

const WalletProvider = dynamic(
  () => import('@gitroom/frontend/components/auth/providers/wallet.provider'),
  {
    ssr: false,
    loading: () => <WalletUiProvider />,
  }
);

// The other ways to sign in that are set up on this server, above the form
// with email and password. Nothing when there are none.
export const SocialSignIn: FC<{ divider?: boolean; onClick?: () => void }> = ({
  divider = true,
  onClick,
}) => {
  const t = useT();
  const {
    isGeneral,
    neynarClientId,
    appleClientId,
    billingEnabled,
    genericOauth,
  } = useVariables();

  if (
    isGeneral &&
    !genericOauth &&
    !appleClientId &&
    !neynarClientId &&
    !billingEnabled
  ) {
    return <div className="h-[28px]" />;
  }

  return (
    <>
      <div className="text-[13px] font-[500] text-textItemBlur mt-[28px] mb-[10px]">
        {t('continue_with', 'Continue with')}
      </div>
      <div className="flex" onClickCapture={onClick}>
        {!isGeneral ? (
          <GithubProvider />
        ) : (
          <div className="gap-[8px] flex flex-1">
            {genericOauth && <OauthProvider />}
            {!!appleClientId && <AppleProvider />}
            {!!neynarClientId && <FarcasterProvider />}
            {billingEnabled && <WalletProvider />}
          </div>
        )}
      </div>
      {divider && (
        <div className="flex items-center gap-[12px] my-[20px] text-[12px] font-[500] uppercase tracking-[0.06em] text-textItemBlur">
          <div className="flex-1 h-[1px] bg-newBorder" />
          <div>{t('or', 'or')}</div>
          <div className="flex-1 h-[1px] bg-newBorder" />
        </div>
      )}
    </>
  );
};
