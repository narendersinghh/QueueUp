'use client';

import { FC, ReactNode, useCallback, useState } from 'react';
import useSWR from 'swr';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { FormProvider, SubmitHandler, useForm } from 'react-hook-form';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { Button } from '@gitroom/react/form/button';
import { Input } from '@gitroom/react/form/input';
import { useVariables } from '@gitroom/react/helpers/variable.context';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { LoadingComponent } from '@gitroom/frontend/components/layout/loading';
import { setCookie } from '@gitroom/frontend/components/layout/layout.context';
import { GithubProvider } from '@gitroom/frontend/components/auth/providers/github.provider';
import { OauthProvider } from '@gitroom/frontend/components/auth/providers/oauth.provider';
import { GoogleProvider } from '@gitroom/frontend/components/auth/providers/google.provider';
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

type InvalidReason = 'expired' | 'used' | 'not_found';

interface Invite {
  valid: true;
  organization: string;
  invitedBy: string | null;
  // without it anyone with the link can join
  email: string | null;
  role: 'ADMIN' | 'USER';
  teamRoles?: ('DESIGNER' | 'CONTENT_CREATOR')[];
  hasAccount: boolean;
  // they sign in with this instead of a password
  socialLogin: string | null;
  signedInAs: string | null;
}

type Inputs = {
  email: string;
  name: string;
  password: string;
};

// names and emails are shown as they are, React escapes them
const plain = { interpolation: { escapeValue: false } };

const linkClass =
  'text-newTableTextFocused font-[500] hover:underline underline-offset-2 cursor-pointer';

const useInvite = (token: string) => {
  const fetch = useFetch();
  const load = useCallback(async () => {
    const response = await fetch(`/auth/invite/${token}`);
    if (!response.ok) {
      throw new Error('Could not load the invitation');
    }
    return (await response.json()) as
      | Invite
      | { valid: false; reason: InvalidReason };
  }, [token]);
  return useSWR(`invite-${token}`, load, {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
  });
};

const JoinHeader: FC<{ title: string; children?: ReactNode }> = ({
  title,
  children,
}) => (
  <div>
    <h1 className="font-heading text-[28px] leading-[34px] font-[650] text-start text-newTextColor [overflow-wrap:anywhere]">
      {title}
    </h1>
    {!!children && (
      <div className="mt-[6px] text-[14px] leading-[20px] text-textItemBlur [overflow-wrap:anywhere]">
        {children}
      </div>
    )}
  </div>
);

const InviteHeader: FC<{ invite: Invite }> = ({ invite }) => {
  const t = useT();
  const role =
    invite.role === 'ADMIN'
      ? t('admin', 'Admin')
      : invite.teamRoles?.length
      ? invite.teamRoles
          .map((p) =>
            p === 'DESIGNER'
              ? t('graphic_designer', 'Graphic designer')
              : t('content_creator', 'Content creator')
          )
          .join(` ${t('and', 'and')} `)
      : t('social_media_manager', 'Social media manager');
  return (
    <JoinHeader
      title={t('join_organization', 'Join {{organization}}', {
        organization: invite.organization,
        ...plain,
      })}
    >
      {invite.invitedBy
        ? t('join_invited_by_as', '{{name}} invited you as {{role}}.', {
            name: invite.invitedBy,
            role,
            ...plain,
          })
        : t('join_invited_as', 'You are invited as {{role}}.', {
            role,
            ...plain,
          })}
    </JoinHeader>
  );
};

const InvalidInvite: FC<{ reason: InvalidReason }> = ({ reason }) => {
  const t = useT();
  return (
    <div className="flex flex-col flex-1">
      <JoinHeader
        title={
          reason === 'expired'
            ? t('join_expired_title', 'This invitation has expired')
            : reason === 'used'
            ? t('join_used_title', 'This invitation was already used')
            : t('join_not_found_title', 'This invitation does not work')
        }
      >
        {reason === 'expired'
          ? t(
              'join_expired_description',
              'Ask the person who invited you to send it again.'
            )
          : reason === 'used'
          ? t(
              'join_used_description',
              'If you joined already, sign in. If not, ask the person who invited you for a new invitation.'
            )
          : t(
              'join_not_found_description',
              'It was cancelled, or the link is not complete. Open the link once more, or ask the person who invited you for a new one.'
            )}
      </JoinHeader>
      <p className="mt-[24px] text-[14px] text-textItemBlur">
        {t('already_have_an_account', 'Already Have An Account?')}&nbsp;
        <Link href="/auth/login" className={linkClass}>
          {t('sign_in', 'Sign In')}
        </Link>
      </p>
    </div>
  );
};

const JoinSignedIn: FC<{
  token: string;
  invite: Invite;
  reload: () => void;
}> = ({ token, invite, reload }) => {
  const t = useT();
  const fetch = useFetch();
  const { isSecured } = useVariables();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const rightPerson =
    !invite.email ||
    invite.email.toLowerCase() === invite.signedInAs!.toLowerCase();

  const join = useCallback(async () => {
    setLoading(true);
    setError('');
    const joinOrg = () =>
      fetch('/user/join-org', {
        method: 'POST',
        body: JSON.stringify({ org: token }),
      });
    try {
      let response = await joinOrg();
      // the team they had selected is gone, it is not selected anymore now
      if (response.status === 403) {
        response = await joinOrg();
      }
      const { id, message } = await response.json().catch(() => ({} as any));
      if (response.ok && id) {
        window.location.href = '/';
        return;
      }
      setError(
        (typeof message === 'string' && message) ||
          t('could_not_join', 'Could not join. Please try again.')
      );
      reload();
    } catch (err) {
      setError(t('could_not_join', 'Could not join. Please try again.'));
    }
    setLoading(false);
  }, [token, reload]);

  const signOut = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      if (!isSecured) {
        setCookie('auth', '', -10);
        setCookie('showorg', '', -10);
        setCookie('impersonate', '', -10);
      } else {
        await fetch('/user/logout', {
          method: 'POST',
        });
      }
      // opens this invitation again, signed out
      window.location.reload();
    } catch (err) {
      setError(
        t('could_not_sign_out', 'Could not sign out. Please try again.')
      );
      setLoading(false);
    }
  }, []);

  return (
    <div className="flex flex-col flex-1">
      <InviteHeader invite={invite} />
      {!rightPerson && (
        <p className="mt-[20px] text-[14px] leading-[20px] text-newTextColor [overflow-wrap:anywhere]">
          {t(
            'join_other_account',
            'This invitation is for {{email}}. You are signed in as {{current}}.',
            { email: invite.email, current: invite.signedInAs, ...plain }
          )}
        </p>
      )}
      {!!error && (
        <div
          role="alert"
          className="mt-[20px] text-[13px] text-red-600 dark:text-red-400"
        >
          {error}
        </div>
      )}
      <Button
        className="mt-[24px] w-full !h-auto min-h-[44px] py-[8px] [overflow-wrap:anywhere]"
        onClick={rightPerson ? join : signOut}
        loading={loading}
      >
        {rightPerson
          ? t('join_as', 'Join as {{email}}', {
              email: invite.signedInAs,
              ...plain,
            })
          : t('sign_out_and_continue', 'Sign out and continue')}
      </Button>
      {rightPerson && (
        <p className="mt-[20px] text-center text-[14px] text-textItemBlur">
          {t('join_not_you', 'Not you?')}&nbsp;
          <button type="button" onClick={signOut} className={linkClass}>
            {t('sign_out_and_continue', 'Sign out and continue')}
          </button>
        </p>
      )}
    </div>
  );
};

const JoinForm: FC<{ token: string; invite: Invite; reload: () => void }> = ({
  token,
  invite,
  reload,
}) => {
  const t = useT();
  const fetch = useFetch();
  const router = useRouter();
  const {
    isGeneral,
    neynarClientId,
    appleClientId,
    billingEnabled,
    genericOauth,
  } = useVariables();
  const { hasAccount, socialLogin } = invite;
  // joins them after they signed in there
  const keepInvite = useCallback(() => {
    fetch(`/auth/invite/${token}/keep`, {
      method: 'POST',
      body: JSON.stringify({}),
      // goes on while the page of the provider opens
      keepalive: true,
    }).catch(() => {});
  }, [token]);
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const form = useForm<Inputs>({
    defaultValues: { email: invite.email || '', name: '', password: '' },
  });
  const { errors } = form.formState;

  const onSubmit: SubmitHandler<Inputs> = async ({ email, name, password }) => {
    setLoading(true);
    // the server refuses an email with an account, the rest is the password
    const field = invite.email ? 'password' : 'email';
    try {
      const response = await fetch(`/auth/invite/${token}`, {
        method: 'POST',
        body: JSON.stringify({
          ...(invite.email ? {} : { email: email.trim() }),
          ...(hasAccount ? {} : { name: name.trim() }),
          password,
        }),
      });
      const answer = await response.text();
      if (response.ok) {
        if (JSON.parse(answer).activate) {
          router.push('/auth/activate');
          return;
        }
        window.location.href = '/';
        return;
      }
      form.setError(
        field,
        {
          message:
            response.status === 400 && !answer.startsWith('{')
              ? answer
              : t('could_not_join', 'Could not join. Please try again.'),
        },
        { shouldFocus: true }
      );
      // shows it when the invitation was used or cancelled in the meantime
      reload();
    } catch (err) {
      form.setError(field, {
        message: t('could_not_join', 'Could not join. Please try again.'),
      });
    }
    setLoading(false);
  };

  // what screen readers need to tell which field has which error
  const field = (name: keyof Inputs, label: string) => ({
    'aria-label': label,
    'aria-invalid': !!errors[name],
    error: errors[name] && <span role="alert">{errors[name]?.message}</span>,
  });

  return (
    <FormProvider {...form}>
      <form
        className="flex-1 flex min-w-0"
        noValidate={true}
        onSubmit={form.handleSubmit(onSubmit)}
      >
        <div className="flex flex-col flex-1 min-w-0">
          <InviteHeader invite={invite} />
          {!!socialLogin && (
            <p className="mt-[12px] text-[14px] leading-[20px] text-newTextColor [overflow-wrap:anywhere]">
              {t(
                'join_with_social_login',
                '{{email}} has a QueueUp account with {{provider}}. Continue with it to join.',
                { email: invite.email, provider: socialLogin, ...plain }
              )}
            </p>
          )}
          {hasAccount && (
            <p className="mt-[12px] text-[14px] leading-[20px] text-newTextColor">
              {t(
                'join_has_account',
                'You already have a QueueUp account. Enter your password to join.'
              )}
            </p>
          )}
          <div className="text-[13px] font-[500] text-textItemBlur mt-[28px] mb-[10px]">
            {t('continue_with', 'Continue With')}
          </div>
          <div className="flex" onClickCapture={keepInvite}>
            {isGeneral && genericOauth ? (
              <OauthProvider />
            ) : !isGeneral ? (
              <GithubProvider />
            ) : (
              <div className="gap-[8px] flex flex-1">
                <GoogleProvider />
                {!!appleClientId && <AppleProvider />}
                {!!neynarClientId && <FarcasterProvider />}
                {billingEnabled && <WalletProvider />}
              </div>
            )}
          </div>
          {!socialLogin && (
            <>
              <div className="flex items-center gap-[12px] my-[20px] text-[12px] font-[500] uppercase tracking-[0.06em] text-textItemBlur">
                <div className="flex-1 h-[1px] bg-newBorder" />
                <div>{t('or', 'or')}</div>
                <div className="flex-1 h-[1px] bg-newBorder" />
              </div>
              <div className="flex flex-col gap-[2px] text-newTextColor">
                <Input
                  label="Email"
                  translationKey="label_email"
                  {...form.register('email', {
                    required: t('enter_your_email', 'Enter your email'),
                    pattern: {
                      value: /^\s*[^\s@]+@[^\s@]+\.[^\s@]+\s*$/,
                      message: t('enter_valid_email', 'Enter a valid email'),
                    },
                  })}
                  {...field('email', t('label_email', 'Email'))}
                  type="email"
                  autoComplete="username"
                  readOnly={!!invite.email}
                  className={invite.email ? '!bg-newBgLineColor' : undefined}
                  placeholder={t('email_address', 'Email Address')}
                />
                {!hasAccount && (
                  <Input
                    label="Your name"
                    translationKey="label_your_name"
                    {...form.register('name', {
                      validate: (value) =>
                        !!value.trim() ||
                        t('enter_your_name', 'Enter your name'),
                      maxLength: {
                        value: 100,
                        message: t(
                          'name_too_long',
                          'Use at most 100 characters'
                        ),
                      },
                    })}
                    {...field('name', t('label_your_name', 'Your name'))}
                    type="text"
                    autoComplete="name"
                    placeholder={t('label_your_name', 'Your name')}
                  />
                )}
                <div className="relative">
                  <Input
                    label={hasAccount ? 'Password' : 'Choose a password'}
                    translationKey={
                      hasAccount ? 'label_password' : 'label_choose_password'
                    }
                    {...form.register('password', {
                      required: t('enter_your_password', 'Enter your password'),
                      ...(hasAccount
                        ? {}
                        : {
                            minLength: {
                              value: 8,
                              message: t(
                                'password_min_length',
                                'Use at least 8 characters'
                              ),
                            },
                            maxLength: {
                              value: 64,
                              message: t(
                                'password_max_length',
                                'Use at most 64 characters'
                              ),
                            },
                          }),
                    })}
                    {...field(
                      'password',
                      hasAccount
                        ? t('label_password', 'Password')
                        : t('label_choose_password', 'Choose a password')
                    )}
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={
                      hasAccount ? 'current-password' : 'new-password'
                    }
                    className="[&>input]:!pe-[64px]"
                    placeholder={
                      hasAccount
                        ? t('label_password', 'Password')
                        : t('at_least_8_characters', 'At least 8 characters')
                    }
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={
                      showPassword
                        ? t('hide_password', 'Hide password')
                        : t('show_password', 'Show password')
                    }
                    className="absolute end-[4px] top-[28px] h-[32px] px-[10px] rounded-[8px] text-[13px] font-[500] text-textItemBlur hover:text-newTextColor outline-none focus-visible:ring-2 focus-visible:ring-btnPrimary"
                  >
                    {showPassword
                      ? t('hide', 'Hide')
                      : t('show_the_password', 'Show')}
                  </button>
                </div>
              </div>
              {hasAccount ? (
                <div className="flex justify-end">
                  <Link
                    href="/auth/forgot"
                    onClick={keepInvite}
                    className={`text-[13px] ${linkClass}`}
                  >
                    {t('forgot_password', 'Forgot password')}
                  </Link>
                </div>
              ) : (
                <div className="mt-[4px] text-[12px] text-textItemBlur">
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
                </div>
              )}
              <Button
                type="submit"
                className="mt-[16px] w-full !h-[44px]"
                loading={loading}
              >
                {hasAccount
                  ? t('sign_in_and_join', 'Sign in and join')
                  : t('create_account_and_join', 'Create account and join')}
              </Button>
            </>
          )}
          {!invite.email && (
            <p className="mt-[20px] text-center text-[14px] text-textItemBlur">
              {t('already_have_an_account', 'Already Have An Account?')}&nbsp;
              <Link
                href="/auth/login"
                onClick={keepInvite}
                className={linkClass}
              >
                {t('sign_in', 'Sign In')}
              </Link>
            </p>
          )}
        </div>
      </form>
    </FormProvider>
  );
};

// The page of a team invitation: it asks new people for a name and a password
// only, their team has everything else
export const Join: FC<{ token: string }> = ({ token }) => {
  const t = useT();
  const { data, error, mutate } = useInvite(token);
  const reload = useCallback(() => {
    mutate();
  }, [mutate]);

  if (!data) {
    if (!error) {
      return <LoadingComponent />;
    }
    return (
      <div className="flex flex-col flex-1" role="alert">
        <JoinHeader
          title={t('join_load_failed', 'Could not open the invitation')}
        >
          {t(
            'join_load_failed_description',
            'Check your internet connection and try again.'
          )}
        </JoinHeader>
        <Button className="mt-[24px] w-full !h-[44px]" onClick={reload}>
          {t('try_again', 'Try again')}
        </Button>
      </div>
    );
  }

  if (data.valid === false) {
    return <InvalidInvite reason={data.reason} />;
  }

  if (data.signedInAs) {
    return <JoinSignedIn token={token} invite={data} reload={reload} />;
  }

  return <JoinForm token={token} invite={data} reload={reload} />;
};
