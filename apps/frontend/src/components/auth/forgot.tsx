'use client';

import { useForm, SubmitHandler, FormProvider } from 'react-hook-form';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import Link from 'next/link';
import { Button } from '@gitroom/react/form/button';
import { Input } from '@gitroom/react/form/input';
import { useMemo, useState } from 'react';
import { classValidatorResolver } from '@hookform/resolvers/class-validator';
import { ForgotPasswordDto } from '@gitroom/nestjs-libraries/dtos/auth/forgot.password.dto';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
type Inputs = {
  email: string;
};
export function Forgot() {
  const t = useT();
  const [loading, setLoading] = useState(false);
  const [sentTo, setSentTo] = useState('');
  const resolver = useMemo(() => {
    return classValidatorResolver(ForgotPasswordDto);
  }, []);
  const form = useForm<Inputs>({
    resolver,
  });
  const fetchData = useFetch();
  const onSubmit: SubmitHandler<Inputs> = async (data) => {
    setLoading(true);
    const response = await fetchData('/auth/forgot', {
      method: 'POST',
      body: JSON.stringify({
        ...data,
        provider: 'LOCAL',
      }),
    }).catch((): null => null);
    if (response?.ok && (await response.json()).forgot) {
      setSentTo(data.email);
    } else {
      form.setError('email', {
        message: t(
          'could_not_send_email',
          'Could not send the email. Please try again.'
        ),
      });
    }
    setLoading(false);
  };
  return (
    <div className="flex flex-1 flex-col">
      <FormProvider {...form}>
        <form noValidate={true} onSubmit={form.handleSubmit(onSubmit)}>
          <div>
            <h1 className="font-heading text-[28px] leading-[34px] font-[650] text-start text-newTextColor mb-[20px]">
              {t('forgot_password_1', 'Forgot password')}
            </h1>
          </div>
          {!sentTo ? (
            <>
              <div className="flex flex-col gap-[2px] text-newTextColor">
                <Input
                  label="Email"
                  translationKey="label_email"
                  {...form.register('email')}
                  type="email"
                  autoComplete="username"
                  aria-label={t('label_email', 'Email')}
                  placeholder={t('email_address', 'Email address')}
                />
              </div>
              <div className="text-center mt-[12px]">
                <div className="w-full flex">
                  <Button type="submit" className="flex-1 !h-[44px]" loading={loading}>
                    {t(
                      'send_password_reset_email',
                      'Send password reset email'
                    )}
                  </Button>
                </div>
                <p className="mt-[20px] text-[14px] text-textItemBlur">
                  <Link href="/auth/login" className="text-newTableTextFocused font-[500] hover:underline underline-offset-2 cursor-pointer">
                    {t('go_back_to_login', 'Go back to login')}
                  </Link>
                </p>
              </div>
            </>
          ) : (
            <>
              <div role="status"
                className="text-start text-[14px] leading-[21px] text-textItemBlur [overflow-wrap:anywhere]">
                {t(
                  'password_reset_sent',
                  'If {{email}} has an account, an email with a link to set a new password is on its way. The link works for 20 minutes. Look in the spam folder too.',
                  { email: sentTo, interpolation: { escapeValue: false } }
                )}
              </div>
              <p className="mt-[20px] text-[14px] text-textItemBlur">
                <Link href="/auth/login" className="text-newTableTextFocused font-[500] hover:underline underline-offset-2 cursor-pointer">
                  {t('go_back_to_login', 'Go back to login')}
                </Link>
              </p>
            </>
          )}
        </form>
      </FormProvider>
    </div>
  );
}
