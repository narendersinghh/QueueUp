'use client';

import React, { FC, useCallback, useState } from 'react';
import { useSWRConfig } from 'swr';
import { FormProvider, SubmitHandler, useForm } from 'react-hook-form';
import { classValidatorResolver } from '@hookform/resolvers/class-validator';
import { Button } from '@gitroom/react/form/button';
import { Input } from '@gitroom/react/form/input';
import { PasswordInput } from '@gitroom/frontend/components/auth/password.input';
import { useToaster } from '@gitroom/react/toaster/toaster';
import { useModals } from '@gitroom/frontend/components/layout/new-modal';
import { useSettingsRequest } from '@gitroom/frontend/components/settings/use.settings.request';
import { ChangePasswordDto } from '@gitroom/nestjs-libraries/dtos/users/change.password.dto';
import {
  ChangeEmailDto,
  ConfirmEmailDto,
} from '@gitroom/nestjs-libraries/dtos/users/change.email.dto';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { useUser } from '@gitroom/frontend/components/layout/user.context';
import {
  SettingsRow,
  SettingsSection,
  smallButton,
} from '@gitroom/frontend/components/settings/settings.ui';

const passwordResolver = classValidatorResolver(ChangePasswordDto);
const emailResolver = classValidatorResolver(ChangeEmailDto);
const codeResolver = classValidatorResolver(ConfirmEmailDto);

// for who has no password yet, or does not remember it
const usePasswordLink = () => {
  const t = useT();
  const user = useUser();
  const toaster = useToaster();
  const request = useSettingsRequest();
  const [sending, setSending] = useState(false);

  const sendLink = useCallback(async () => {
    setSending(true);
    const sent = await request(
      '/auth/forgot',
      { method: 'POST', body: JSON.stringify({ email: user?.email }) },
      t('could_not_send_email', 'Could not send the email. Please try again.')
    );
    setSending(false);
    if (sent) {
      toaster.show(
        sent.forgot
          ? t(
              'password_link_sent',
              'Look in your inbox, the link to set a password works for 20 minutes'
            )
          : t(
              'could_not_send_email',
              'Could not send the email. Please try again.'
            ),
        sent.forgot ? 'success' : 'warning'
      );
    }
  }, [user?.email, t]);

  return { sending, sendLink };
};

const ForgotPassword: FC = () => {
  const t = useT();
  const user = useUser();
  const { sending, sendLink } = usePasswordLink();

  return (
    <div className="mt-[12px] flex flex-col gap-[8px] border-t border-newTableBorder pt-[16px]">
      <p className="text-[13px] leading-[18px] text-textItemBlur [overflow-wrap:anywhere]">
        {t(
          'forgot_current_password',
          'Do not remember your current password? We send a link to {{email}} to set a new one.',
          { email: user?.email, interpolation: { escapeValue: false } }
        )}
      </p>
      <Button
        type="button"
        secondary={true}
        loading={sending}
        onClick={sendLink}
      >
        {t('email_me_a_link', 'Email me a link')}
      </Button>
    </div>
  );
};

const ChangePassword: FC = () => {
  const t = useT();
  const toaster = useToaster();
  const modals = useModals();
  const request = useSettingsRequest();
  const form = useForm<ChangePasswordDto>({
    resolver: passwordResolver,
    defaultValues: { currentPassword: '', password: '', repeatPassword: '' },
  });
  const save: SubmitHandler<ChangePasswordDto> = async (data) => {
    const saved = await request(
      '/user/password',
      { method: 'POST', body: JSON.stringify(data) },
      t(
        'could_not_change_password',
        'Could not change the password. Please try again.'
      )
    );
    if (saved) {
      toaster.show(t('password_changed', 'Password changed'), 'success');
      modals.closeCurrent();
    }
  };

  return (
    <FormProvider {...form}>
      <form
        className="flex flex-col gap-[4px]"
        onSubmit={form.handleSubmit(save)}
      >
        <PasswordInput
          label="Current password"
          translationKey="label_current_password"
          {...form.register('currentPassword')}
          autoComplete="current-password"
          autoFocus={true}
        />
        <PasswordInput
          label="New password"
          translationKey="label_new_password"
          {...form.register('password')}
          autoComplete="new-password"
          placeholder={t('at_least_8_characters', 'At least 8 characters')}
        />
        <PasswordInput
          label="Repeat password"
          translationKey="label_repeat_password"
          {...form.register('repeatPassword')}
          autoComplete="new-password"
        />
        <Button
          type="submit"
          className="mt-[8px]"
          loading={form.formState.isSubmitting}
        >
          {t('change_password', 'Change password')}
        </Button>
        <ForgotPassword />
      </form>
    </FormProvider>
  );
};

const ChangeEmail: FC = () => {
  const t = useT();
  const toaster = useToaster();
  const modals = useModals();
  const request = useSettingsRequest();
  const { mutate } = useSWRConfig();
  // the address the code went to
  const [sentTo, setSentTo] = useState('');
  const form = useForm<ChangeEmailDto>({
    resolver: emailResolver,
    defaultValues: { email: '', currentPassword: '' },
  });
  const codeForm = useForm<ConfirmEmailDto>({
    resolver: codeResolver,
    defaultValues: { code: '' },
  });
  const error = t(
    'could_not_change_email',
    'Could not change your email. Please try again.'
  );
  const done = () => {
    mutate('/user/self');
    mutate('/api/teams');
    toaster.show(t('email_changed', 'Your email is changed'), 'success');
    modals.closeCurrent();
  };
  const ask: SubmitHandler<ChangeEmailDto> = async (data) => {
    const saved = await request(
      '/user/email',
      { method: 'POST', body: JSON.stringify(data) },
      error
    );
    if (saved) {
      saved.changed ? done() : setSentTo(data.email);
    }
  };
  const confirm: SubmitHandler<ConfirmEmailDto> = async (data) => {
    if (
      await request(
        '/user/email/confirm',
        { method: 'POST', body: JSON.stringify(data) },
        error
      )
    ) {
      done();
    }
  };

  if (sentTo) {
    return (
      <FormProvider {...codeForm} key="code">
        <form
          className="flex flex-col gap-[4px]"
          onSubmit={codeForm.handleSubmit(confirm)}
        >
          <p className="mb-[12px] text-[14px] leading-[20px] text-textItemBlur [overflow-wrap:anywhere]">
            {t(
              'email_code_sent',
              'We sent a code with 6 digits to {{email}}. Enter it here within 20 minutes. Until then you sign in with your old email.',
              { email: sentTo, interpolation: { escapeValue: false } }
            )}
          </p>
          <Input
            label="Code"
            translationKey="label_code"
            {...codeForm.register('code')}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            autoFocus={true}
          />
          <div className="mt-[8px] flex gap-[8px]">
            <Button
              type="button"
              secondary={true}
              onClick={() => setSentTo('')}
            >
              {t('back', 'Back')}
            </Button>
            <Button
              type="submit"
              className="flex-1"
              loading={codeForm.formState.isSubmitting}
            >
              {t('change_email', 'Change email')}
            </Button>
          </div>
        </form>
      </FormProvider>
    );
  }

  return (
    <FormProvider {...form} key="email">
      <form
        className="flex flex-col gap-[4px]"
        onSubmit={form.handleSubmit(ask)}
      >
        <Input
          label="New email"
          translationKey="label_new_email"
          {...form.register('email')}
          type="email"
          autoComplete="email"
          autoFocus={true}
        />
        <PasswordInput
          label="Current password"
          translationKey="label_current_password"
          {...form.register('currentPassword')}
          autoComplete="current-password"
        />
        <Button
          type="submit"
          className="mt-[8px]"
          loading={form.formState.isSubmitting}
        >
          {t('continue', 'Continue')}
        </Button>
        <ForgotPassword />
      </form>
    </FormProvider>
  );
};

const AuthenticationComponent = () => {
  const t = useT();
  const user = useUser();
  const modals = useModals();
  const { sending, sendLink } = usePasswordLink();

  const changeEmail = useCallback(() => {
    modals.openModal({
      title: t('change_email', 'Change email'),
      withCloseButton: true,
      size: 440,
      children: <ChangeEmail />,
    });
  }, [modals, t]);

  const changePassword = useCallback(() => {
    modals.openModal({
      title: t('change_password', 'Change password'),
      withCloseButton: true,
      size: 440,
      children: <ChangePassword />,
    });
  }, [modals, t]);

  const methods: Record<
    string,
    { label: string; showEmail: boolean; showId?: boolean }
  > = {
    LOCAL: {
      label: t('auth_method_local', 'Email and password'),
      showEmail: true,
    },
    GITHUB: { label: t('auth_method_github', 'GitHub'), showEmail: true },
    GOOGLE: { label: t('auth_method_google', 'Google'), showEmail: true },
    APPLE: { label: t('auth_method_apple', 'Apple'), showEmail: true },
    FARCASTER: {
      label: t('auth_method_farcaster', 'Farcaster'),
      showEmail: false,
      showId: true,
    },
    WALLET: {
      label: t('auth_method_wallet', 'Wallet'),
      showEmail: false,
      showId: true,
    },
    GENERIC: {
      label: t('auth_method_generic', 'Single sign-on'),
      showEmail: false,
      showId: true,
    },
  };

  const method = user?.providerName && methods[user.providerName];

  if (!method) {
    return null;
  }

  return (
    <SettingsSection title={t('authentication', 'Authentication')}>
      <SettingsRow
        label={t('sign_in_method', 'Sign-in method')}
        description={method.label}
      >
        {method.showEmail && (
          <div className="text-[14px] text-textItemBlur truncate max-w-[320px]">
            {user.email}
          </div>
        )}
        {user.providerName === 'LOCAL' && (
          <Button
            secondary={true}
            className={smallButton}
            onClick={changeEmail}
          >
            {t('change_email', 'Change email')}
          </Button>
        )}
        {method.showId && (
          <div className="text-[14px] text-textItemBlur truncate max-w-[320px]">
            {t('user_id', 'User ID')}: {user.id}
          </div>
        )}
      </SettingsRow>
      {['LOCAL', 'GOOGLE'].includes(user.providerName) && (
        <SettingsRow
          label={t('label_password', 'Password')}
          description={
            user.providerName === 'LOCAL'
              ? t(
                  'password_description',
                  'Change it with your current password, or with a link we email you.'
                )
              : t(
                  'no_password_description',
                  'You have none yet. Set one to sign in with your email, the sign-in with Google is gone.'
                )
          }
        >
          {user.providerName === 'LOCAL' ? (
            <Button
              secondary={true}
              className={smallButton}
              onClick={changePassword}
            >
              {t('change_password', 'Change password')}
            </Button>
          ) : (
            <Button
              className={smallButton}
              loading={sending}
              onClick={sendLink}
            >
              {t('set_a_password', 'Set a password')}
            </Button>
          )}
        </SettingsRow>
      )}
    </SettingsSection>
  );
};

export default AuthenticationComponent;
