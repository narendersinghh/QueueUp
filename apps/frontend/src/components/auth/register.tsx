'use client';

import { FormProvider, SubmitHandler, useForm } from 'react-hook-form';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import Link from 'next/link';
import { Button } from '@gitroom/react/form/button';
import { Input } from '@gitroom/react/form/input';
import { PasswordInput } from '@gitroom/frontend/components/auth/password.input';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { classValidatorResolver } from '@hookform/resolvers/class-validator';
import { CreateOrgUserDto } from '@gitroom/nestjs-libraries/dtos/auth/create.org.user.dto';
import { useRouter, useSearchParams } from 'next/navigation';
import { LoadingComponent } from '@gitroom/frontend/components/layout/loading';
import clsx from 'clsx';
import { useFireEvents } from '@gitroom/helpers/utils/use.fire.events';
import { useTrack } from '@gitroom/react/helpers/use.track';
import { TrackEnum } from '@gitroom/nestjs-libraries/user/track.enum';
import { SocialSignIn } from '@gitroom/frontend/components/auth/providers/social.sign.in';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import useCookie from 'react-use-cookie';
import { useAttribution } from '@gitroom/frontend/components/auth/attribution.component';
type Inputs = {
  email: string;
  password: string;
  company: string;
  providerToken: string;
  provider: string;
};
export function Register() {
  const getQuery = useSearchParams();
  const fetch = useFetch();
  const [provider] = useState(getQuery?.get('provider')?.toUpperCase());
  const [code, setCode] = useState(getQuery?.get('code') || '');
  const [state] = useState(getQuery?.get('state') || '');
  const [show, setShow] = useState(false);
  const [problem, setProblem] = useState('');
  const t = useT();
  useEffect(() => {
    if (provider && code) {
      load();
    }
  }, []);
  const load = useCallback(async () => {
    const { token, message } = await (
      await fetch(`/auth/oauth/${provider?.toUpperCase() || 'LOCAL'}/exists`, {
        method: 'POST',
        body: JSON.stringify({
          code,
          state,
        }),
      })
    )
      .json()
      .catch(() => ({
        message: t(
          'sign_in_failed',
          'Could not sign in. Check your internet connection and try again.'
        ),
      }));
    if (token) {
      setCode(token);
      setShow(true);
    }
    if (message) {
      setProblem(message);
    }
  }, [provider, code]);
  // a provider without its code is someone who cancelled there
  if (!code || !provider) {
    return <RegisterAfter token="" provider="LOCAL" />;
  }
  if (problem) {
    return (
      <div className="flex-1 text-[14px] text-newTextColor" role="alert">
        {problem}
        <Link
          href="/auth/login"
          className="block mt-[16px] text-newTableTextFocused font-[500] hover:underline underline-offset-2"
        >
          {t('back_to_sign_in', 'Back to sign in')}
        </Link>
      </div>
    );
  }
  if (!show) {
    return <LoadingComponent />;
  }
  return (
    <RegisterAfter token={code} provider={provider?.toUpperCase() || 'LOCAL'} />
  );
}
export function RegisterAfter({
  token,
  provider,
}: {
  token: string;
  provider: string;
}) {
  const t = useT();
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const fireEvents = useFireEvents();
  const track = useTrack();
  const [datafast_visitor_id] = useCookie('datafast_visitor_id');
  const getAttribution = useAttribution();
  const isAfterProvider = useMemo(() => {
    return !!token && !!provider;
  }, [token, provider]);
  const resolver = useMemo(() => {
    return classValidatorResolver(CreateOrgUserDto);
  }, []);
  const form = useForm<Inputs>({
    resolver,
    defaultValues: {
      providerToken: token,
      provider: provider,
    },
  });
  const fetchData = useFetch();
  const onSubmit: SubmitHandler<Inputs> = async (data) => {
    setLoading(true);
    await fetchData('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        ...data,
        datafast_visitor_id,
        attribution: getAttribution(),
      }),
    })
      .then(async (response) => {
        setLoading(false);
        if (response.status === 200) {
          fireEvents('register');
          return track(TrackEnum.CompleteRegistration).then(() => {
            if (response.headers.get('activate') === 'true') {
              router.push('/auth/activate');
            } else {
              router.push('/auth/login');
            }
          });
        } else {
          const message = await response.text();
          form.setError(isAfterProvider ? 'company' : 'email', {
            // the answer of a failed server is not for people
            message:
              response.status === 400 && !message.startsWith('{')
                ? message
                : t(
                    'could_not_create_account',
                    'Could not create the account. Please try again.'
                  ),
          });
        }
      })
      .catch(() => {
        setLoading(false);
        form.setError(isAfterProvider ? 'company' : 'email', {
          message: t(
            'could_not_create_account',
            'Could not create the account. Please try again.'
          ),
        });
      });
  };
  return (
    <FormProvider {...form}>
      <form noValidate={true} className="flex-1 flex" onSubmit={form.handleSubmit(onSubmit)}>
        <div className="flex flex-col flex-1">
          <div>
            <h1 className="font-heading text-[28px] leading-[34px] font-[650] text-start text-newTextColor">
              {t('sign_up', 'Sign up')}
            </h1>
            <p className="mt-[6px] text-[14px] text-textItemBlur">
              {t('sign_up_subtitle', 'Create your workspace and connect your first channels.')}
            </p>
          </div>
          {isAfterProvider ? <div className="h-[28px]" /> : <SocialSignIn />}
          <div className="flex flex-col text-[14px]">
            <div className="flex flex-col gap-[4px]">
              <div className="text-newTextColor flex flex-col gap-[2px]">
                {!isAfterProvider && (
                  <>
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
                      autoComplete="new-password"
                      aria-label={t('label_password', 'Password')}
                      placeholder={t(
                        'at_least_8_characters',
                        'At least 8 characters'
                      )}
                    />
                  </>
                )}
                <Input
                  label="Company"
                  translationKey="label_company"
                  {...form.register('company')}
                  autoComplete="organization"
                  aria-label={t('label_company', 'Company')}
                  type="text"
                  placeholder={t('label_company', 'Company')}
                />
              </div>
              <div className={clsx('text-[12px] text-textItemBlur')}>
                {t(
                  'by_registering_you_agree_to_our',
                  'By registering you agree to our'
                )}
                &nbsp;
                <a
                  href="/legal/terms"
                  className="underline underline-offset-2 hover:text-newTextColor"
                  rel="nofollow"
                >
                  {t('terms_of_service', 'Terms of Service')}
                </a>
                &nbsp;
                {t('and', 'and')}&nbsp;
                <a
                  href="/legal/privacy"
                  rel="nofollow"
                  className="underline underline-offset-2 hover:text-newTextColor"
                >
                  {t('privacy_policy', 'Privacy Policy')}
                </a>
                &nbsp;
              </div>
              <div className="text-center mt-[16px]">
                <div className="w-full flex">
                  <Button
                    type="submit"
                    className="flex-1 !h-[44px]"
                    loading={loading}
                  >
                    {t('create_account', 'Create account')}
                  </Button>
                </div>
                <p className="mt-[20px] text-[14px] text-textItemBlur">
                  {t('already_have_an_account', 'Already have an account?')}
                  &nbsp;
                  <Link
                    href="/auth/login"
                    className="text-newTableTextFocused font-[500] hover:underline underline-offset-2 cursor-pointer"
                  >
                    {t('sign_in', 'Sign in')}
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
