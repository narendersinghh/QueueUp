'use client';

import { useForm, SubmitHandler, FormProvider } from 'react-hook-form';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import Link from 'next/link';
import { Button } from '@gitroom/react/form/button';
import { Input } from '@gitroom/react/form/input';
import { useMemo, useState } from 'react';
import { classValidatorResolver } from '@hookform/resolvers/class-validator';
import { LoginUserDto } from '@gitroom/nestjs-libraries/dtos/auth/login.user.dto';
import { GithubProvider } from '@gitroom/frontend/components/auth/providers/github.provider';
import { OauthProvider } from '@gitroom/frontend/components/auth/providers/oauth.provider';
import { GoogleProvider } from '@gitroom/frontend/components/auth/providers/google.provider';
import { AppleProvider } from '@gitroom/frontend/components/auth/providers/apple.provider';
import { useVariables } from '@gitroom/react/helpers/variable.context';
import { FarcasterProvider } from '@gitroom/frontend/components/auth/providers/farcaster.provider';
import WalletProvider from '@gitroom/frontend/components/auth/providers/wallet.provider';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
type Inputs = {
  email: string;
  password: string;
  providerToken: '';
  provider: 'LOCAL';
};
export function Login() {
  const t = useT();
  const [loading, setLoading] = useState(false);
  const [notActivated, setNotActivated] = useState(false);
  const {
    isGeneral,
    neynarClientId,
    appleClientId,
    billingEnabled,
    genericOauth,
  } = useVariables();
  const resolver = useMemo(() => {
    return classValidatorResolver(LoginUserDto);
  }, []);
  const form = useForm<Inputs>({
    resolver,
    defaultValues: {
      providerToken: '',
      provider: 'LOCAL',
    },
  });
  const fetchData = useFetch();
  const onSubmit: SubmitHandler<Inputs> = async (data) => {
    setLoading(true);
    setNotActivated(false);
    const login = await fetchData('/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        ...data,
        provider: 'LOCAL',
      }),
    }).catch((): null => null);
    if (login?.status === 429) {
      form.setError('email', {
        message: t(
          'sign_in_too_many',
          'Too many tries. Wait a minute and try again.'
        ),
      });
      setLoading(false);
    } else if (!login || login.status > 400) {
      form.setError('email', {
        message: t(
          'sign_in_failed',
          'Could not sign in. Check your internet connection and try again.'
        ),
      });
      setLoading(false);
    } else if (login.status === 400) {
      const errorMessage = await login.text();
      if (errorMessage === 'User is not activated') {
        setNotActivated(true);
      } else {
        form.setError('email', {
          message: errorMessage,
        });
      }
      setLoading(false);
    }
  };
  return (
    <FormProvider {...form}>
      <form className="flex-1 flex" onSubmit={form.handleSubmit(onSubmit)}>
        <div className="flex flex-col flex-1">
          <div>
            <h1 className="font-heading text-[28px] leading-[34px] font-[650] text-start text-newTextColor">
              {t('sign_in', 'Sign In')}
            </h1>
            <p className="mt-[6px] text-[14px] text-textItemBlur">
              {t('sign_in_subtitle', 'Welcome back. Sign in to your workspace.')}
            </p>
          </div>
          <div className="text-[13px] font-[500] text-textItemBlur mt-[28px] mb-[10px]">
            {t('continue_with', 'Continue With')}
          </div>
          <div className="flex flex-col">
            {isGeneral && genericOauth ? (
              <OauthProvider />
            ) : !isGeneral ? (
              <GithubProvider />
            ) : (
              <div className="gap-[8px] flex">
                <GoogleProvider />
                {!!appleClientId && <AppleProvider />}
                {!!neynarClientId && <FarcasterProvider />}
                {billingEnabled && <WalletProvider />}
              </div>
            )}
            <div className="flex items-center gap-[12px] my-[20px] text-[12px] font-[500] uppercase tracking-[0.06em] text-textItemBlur">
              <div className="flex-1 h-[1px] bg-newBorder" />
              <div>{t('or', 'or')}</div>
              <div className="flex-1 h-[1px] bg-newBorder" />
            </div>
            <div className="flex flex-col gap-[4px]">
              <div className="text-newTextColor flex flex-col gap-[2px]">
                <Input
                  label="Email"
                  translationKey="label_email"
                  {...form.register('email')}
                  type="email"
                  autoComplete="username"
                  aria-label={t('label_email', 'Email')}
                  placeholder={t('email_address', 'Email Address')}
                />
                <Input
                  label="Password"
                  translationKey="label_password"
                  {...form.register('password')}
                  autoComplete="current-password"
                  aria-label={t('label_password', 'Password')}
                  type="password"
                  placeholder={t('label_password', 'Password')}
                />
              </div>
              {notActivated && (
                <div className="bg-amber-500/10 border border-amber-500/30 rounded-[10px] p-4 mb-4">
                  <p className="text-amber-700 dark:text-amber-400 text-sm mb-2">
                    {t(
                      'account_not_activated',
                      'Your account is not activated yet. Please check your email for the activation link.'
                    )}
                  </p>
                  <Link
                    href="/auth/activate"
                    className="text-amber-700 dark:text-amber-400 underline hover:font-bold text-sm"
                  >
                    {t('resend_activation_email', 'Resend Activation Email')}
                  </Link>
                </div>
              )}
              <div className="flex justify-end -mt-[4px]">
                <Link
                  href="/auth/forgot"
                  className="text-[13px] text-newTableTextFocused font-[500] hover:underline underline-offset-2 cursor-pointer"
                >
                  {t('forgot_password', 'Forgot password')}
                </Link>
              </div>
              <div className="text-center mt-[16px]">
                <div className="w-full flex">
                  <Button
                    type="submit"
                    className="flex-1 !h-[44px]"
                    loading={loading}
                  >
                    {t('sign_in_1', 'Sign in')}
                  </Button>
                </div>
                <p className="mt-[20px] text-[14px] text-textItemBlur">
                  {t('don_t_have_an_account', "Don't Have An Account?")}&nbsp;
                  <Link href="/auth" className="text-newTableTextFocused font-[500] hover:underline underline-offset-2 cursor-pointer">
                    {t('sign_up', 'Sign Up')}
                  </Link>
                </p>
              </div>
            </div>
          </div>
        </div>
      </form>
    </FormProvider>
  );
}
