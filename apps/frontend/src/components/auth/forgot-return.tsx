'use client';
import { useForm, SubmitHandler, FormProvider } from 'react-hook-form';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import Link from 'next/link';
import { Button } from '@gitroom/react/form/button';
import { Input } from '@gitroom/react/form/input';
import { useMemo, useState } from 'react';
import { classValidatorResolver } from '@hookform/resolvers/class-validator';
import { ForgotReturnPasswordDto } from '@gitroom/nestjs-libraries/dtos/auth/forgot-return.password.dto';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
type Inputs = {
  password: string;
  repeatPassword: string;
  token: string;
};
export function ForgotReturn({ token }: { token: string }) {
  const [loading, setLoading] = useState(false);
  const t = useT();
  const [state, setState] = useState(false);
  const [expired, setExpired] = useState(false);
  const resolver = useMemo(() => {
    return classValidatorResolver(ForgotReturnPasswordDto);
  }, []);
  const form = useForm<Inputs>({
    resolver,
    defaultValues: {
      token,
    },
  });
  const fetchData = useFetch();
  const onSubmit: SubmitHandler<Inputs> = async (data) => {
    setLoading(true);
    const response = await fetchData('/auth/forgot-return', {
      method: 'POST',
      body: JSON.stringify({
        ...data,
      }),
    }).catch((): null => null);
    setLoading(false);
    if (!response) {
      form.setError('password', {
        type: 'manual',
        message: t(
          'could_not_change_password',
          'Could not change the password. Please try again.'
        ),
      });
      return;
    }
    // a link that is not complete fails too
    const { reset } = await response.json().catch(() => ({} as any));
    if (!reset) {
      setExpired(true);
      form.setError('password', {
        type: 'manual',
        message: t(
          'password_link_expired',
          'This link does not work anymore. Ask for a new one.'
        ),
      });
      return;
    }
    setState(true);
  };
  return (
    <div className="flex flex-1 flex-col">
      <FormProvider {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)}>
          <div>
            <h1 className="font-heading text-[28px] leading-[34px] font-[650] text-start text-newTextColor mb-[20px]">
              {state
                ? t('password_changed', 'Password changed')
                : t('choose_new_password', 'Choose a new password')}
            </h1>
          </div>
          {!state ? (
            <>
              <div className="flex flex-col gap-[2px] text-newTextColor">
                <Input
                  label="New Password"
                  translationKey="label_new_password"
                  {...form.register('password')}
                  type="password"
                  autoComplete="new-password"
                  aria-label={t('label_new_password', 'New Password')}
                  placeholder={t(
                    'at_least_8_characters',
                    'At least 8 characters'
                  )}
                />
                <Input
                  label="Repeat Password"
                  translationKey="label_repeat_password"
                  {...form.register('repeatPassword')}
                  type="password"
                  autoComplete="new-password"
                  aria-label={t('label_repeat_password', 'Repeat Password')}
                  placeholder={t('label_repeat_password', 'Repeat Password')}
                />
              </div>
              <div className="text-center mt-[12px]">
                {expired && (
                  <Link
                    href="/auth/forgot"
                    className="block mb-[16px] text-start text-[14px] text-newTableTextFocused font-[500] hover:underline underline-offset-2"
                  >
                    {t('send_new_link', 'Send me a new link')}
                  </Link>
                )}
                <div className="w-full flex">
                  <Button type="submit" className="flex-1 !h-[44px]" loading={loading}>
                    {t('change_password', 'Change Password')}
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
              <div className="text-start text-[14px] text-textItemBlur">
                {t(
                  'password_changed_description',
                  'Sign in with your new password.'
                )}
              </div>
              <p className="mt-[20px] text-[14px] text-textItemBlur">
                <Link href="/auth/login" className="text-newTableTextFocused font-[500] hover:underline underline-offset-2 cursor-pointer">
                  {t('sign_in', 'Sign In')}
                </Link>
              </p>
            </>
          )}
        </form>
      </FormProvider>
    </div>
  );
}
