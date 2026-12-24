'use client';

import { useForm, SubmitHandler, FormProvider } from 'react-hook-form';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import Link from 'next/link';
import { Button } from '@gitroom/react/form/button';
import { Input } from '@gitroom/react/form/input';
import { PasswordInput } from '@gitroom/frontend/components/auth/password.input';
import { useMemo, useState } from 'react';
import { classValidatorResolver } from '@hookform/resolvers/class-validator';
import { LoginUserDto } from '@gitroom/nestjs-libraries/dtos/auth/login.user.dto';
import { SocialSignIn } from '@gitroom/frontend/components/auth/providers/social.sign.in';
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
  // why the sign-in was refused, not the fault of one field
  const [failed, setFailed] = useState('');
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
    setFailed('');
    const login = await fetchData('/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        ...data,
        provider: 'LOCAL',
      }),
    }).catch((): null => null);
    if (login?.status === 429) {
      setFailed(
        t('sign_in_too_many', 'Too many tries. Wait a minute and try again.')
      );
      setLoading(false);
    } else if (!login || login.status > 400) {
      setFailed(
        t(
          'sign_in_failed',
          'Could not sign in. Check your internet connection and try again.'
        )
      );
      setLoading(false);
    } else if (login.status === 400) {
      const errorMessage = await login.text();
      if (errorMessage === 'User is not activated') {
        setNotActivated(true);
      } else {
        // the same for an unknown email and a wrong password
        setFailed(
          errorMessage === 'Invalid user name or password'
            ? t(
                'sign_in_refused',
                'The email or password is not right. Try again, or set a new password.'
              )
            : errorMessage
        );
      }
      setLoading(false);
    }
  };
  return (
    <FormProvider {...form}>
      <form noValidate={true} className="flex-1 flex" onSubmit={form.handleSubmit(onSubmit)}>
        <div className="flex flex-col flex-1">
          <div>
            <h1 className="font-heading text-[28px] leading-[34px] font-[650] text-start text-newTextColor">
              {t('sign_in', 'Sign in')}
            </h1>
            <p className="mt-[6px] text-[14px] text-textItemBlur">
              {t('sign_in_subtitle', 'Welcome back. Sign in to your workspace.')}
            </p>
          </div>
          <SocialSignIn />
          <div className="flex flex-col">
            <div className="flex flex-col gap-[4px]">
              <div className="text-newTextColor flex flex-col gap-[2px]">
                <Input
                  label="Email"
                  translationKey="label_email"
                  {...form.register('email')}
                  type="email"
                  autoComplete="username"
                  aria-label={t('label_email', 'Email')}
                  placeholder={t('email_address', 'Email address')}
                />
                <PasswordInput
                  label="Password"
                  translationKey="label_password"
                  {...form.register('password')}
                  autoComplete="current-password"
                  aria-label={t('label_password', 'Password')}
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
                    {t('resend_activation_email', 'Resend activation email')}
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
              {!!failed && (
                <div
                  role="alert"
                  className="mt-[12px] rounded-[10px] border border-red-500/30 bg-red-500/10 px-[14px] py-[10px] text-[14px] leading-[20px] text-red-700 dark:text-red-400"
                >
                  {failed}
                </div>
              )}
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
                  {t('don_t_have_an_account', "Don't have an account?")}&nbsp;
                  <Link href="/auth" className="text-newTableTextFocused font-[500] hover:underline underline-offset-2 cursor-pointer">
                    {t('sign_up', 'Sign up')}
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
