'use client';

import { FC, ReactNode, useCallback, useState } from 'react';
import useSWR from 'swr';
import { HttpStatusCode } from 'axios';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { PlatformIcon } from '@gitroom/frontend/components/ui/platform.icon.component';
import { LogoTextComponent } from '@gitroom/frontend/components/ui/logo-text.component';

interface ConnectLinkDetails {
  identifier: string;
  name: string;
  redirectTo?: string;
  organizationName?: string;
}

const useConnectLink = (token: string) => {
  const fetch = useFetch();
  const load = useCallback(async (): Promise<ConnectLinkDetails> => {
    const response = await fetch(`/integrations/public/connect/${token}`);
    if (!response.ok) {
      throw new Error('Connection link not found');
    }
    return response.json();
  }, [token]);
  return useSWR(`connect-link-${token}`, load, {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    revalidateIfStale: false,
    shouldRetryOnError: false,
  });
};

const Wrapper: FC<{ children: ReactNode }> = ({ children }) => (
  <div className="flex flex-1 items-center justify-center text-newTextColor relative overflow-hidden">
    {/* Background gradient decoration */}
    <div className="absolute inset-0 opacity-30">
      <div className="absolute top-[20%] left-[10%] w-[300px] h-[300px] bg-btnPrimary rounded-full blur-[120px]" />
      <div className="absolute bottom-[20%] right-[10%] w-[250px] h-[250px] bg-boxFocused rounded-full blur-[120px]" />
    </div>
    {children}
  </div>
);

const Status: FC<{
  success?: boolean;
  title: string;
  children: ReactNode;
  identifier?: string;
}> = ({ success, title, children, identifier }) => (
  <Wrapper>
    <div className="relative z-10 text-center px-[20px] max-w-[460px]">
      <div className="relative w-[80px] h-[80px] mx-auto mb-[24px]">
        <div
          className={
            success
              ? 'w-full h-full rounded-full bg-green-500/20 flex items-center justify-center'
              : 'w-full h-full rounded-full bg-red-500/20 flex items-center justify-center'
          }
        >
          {success ? (
            <svg
              className="w-[40px] h-[40px] text-green-500"
              fill="currentColor"
              viewBox="0 0 20 20"
            >
              <path
                fillRule="evenodd"
                d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                clipRule="evenodd"
              />
            </svg>
          ) : (
            <svg
              className="w-[40px] h-[40px] text-red-500"
              fill="currentColor"
              viewBox="0 0 20 20"
            >
              <path
                fillRule="evenodd"
                d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z"
                clipRule="evenodd"
              />
            </svg>
          )}
        </div>
        {!!identifier && (
          <div className="absolute -bottom-[4px] -end-[4px] w-[32px] h-[32px] rounded-full bg-newBgColorInner border border-newBorder flex items-center justify-center">
            <PlatformIcon
              identifier={identifier}
              size={22}
              iconClassName="w-[22px] h-[22px] rounded-full"
              channel=""
            />
          </div>
        )}
      </div>
      <div className="text-[28px] font-semibold mb-[12px]">{title}</div>
      <div className="text-[16px] text-textItemBlur">{children}</div>
    </div>
  </Wrapper>
);

const Item: FC<{ allowed: boolean; children: ReactNode }> = ({
  allowed,
  children,
}) => (
  <li className="flex gap-[10px] items-start">
    <svg
      className={
        allowed
          ? 'w-[18px] h-[18px] shrink-0 mt-[2px] text-green-500'
          : 'w-[18px] h-[18px] shrink-0 mt-[2px] text-red-500'
      }
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {allowed ? (
        <path d="M5 12l5 5L20 7" />
      ) : (
        <path d="M6 6l12 12M18 6L6 18" />
      )}
    </svg>
    <div className="flex-1">{children}</div>
  </li>
);

export const ConnectLink: FC<{
  token: string;
  // back from the platform: the channel is connected
  connected?: boolean;
}> = ({ token, connected }) => {
  const t = useT();
  const fetch = useFetch();
  const { data, error, isLoading, mutate } = useConnectLink(token);
  const [submitting, setSubmitting] = useState(false);
  const [failed, setFailed] = useState(false);
  const [failedMessage, setFailedMessage] = useState('');

  const connect = useCallback(async () => {
    setSubmitting(true);
    setFailed(false);
    setFailedMessage('');
    try {
      const response = await fetch(`/integrations/public/connect/${token}`, {
        method: 'POST',
      });
      const { url, message } = await response.json();
      if (!response.ok || !url) {
        // a refused connection says why (e.g. the plan has no channels left)
        if (response.status === HttpStatusCode.BadRequest) {
          setFailedMessage(message);
        }
        throw new Error('Could not connect to the platform');
      }
      window.location.href = url;
    } catch {
      setFailed(true);
      setSubmitting(false);
      // an expired link shows the expired screen instead
      mutate();
    }
  }, [token]);

  // i18next escapes interpolated values for HTML, React already does
  const values = {
    platform: data?.name || '',
    site: data?.redirectTo,
    organization: data?.organizationName,
    interpolation: { escapeValue: false },
  };

  if (isLoading) {
    return (
      <Wrapper>
        <div className="relative z-10 flex justify-center">
          <div className="w-[48px] h-[48px] border-[3px] border-btnPrimary border-t-transparent rounded-full animate-spin" />
        </div>
      </Wrapper>
    );
  }

  if (connected) {
    return (
      <Status
        success
        identifier={data?.identifier}
        title={t('connect_link_done', "You're all set!")}
      >
        {data?.organizationName
          ? t(
              'connect_link_done_description_org',
              'Your {{platform}} account is now connected and {{organization}} can schedule posts on it. You can close this page.',
              values
            )
          : t(
              'connect_link_done_description',
              'Your account is now connected. You can close this page.'
            )}
      </Status>
    );
  }

  if (error || !data) {
    return (
      <Status title={t('connect_link_expired', 'This link is no longer valid')}>
        {t(
          'connect_link_expired_ask',
          'This link has expired. Ask whoever sent it to you for a new one.'
        )}
      </Status>
    );
  }

  return (
    <Wrapper>
      <div className="relative z-10 w-full max-w-[500px] mx-auto px-[20px] py-[40px]">
        <div className="bg-newBgColorInner border border-newBorder rounded-[16px] overflow-hidden flex flex-col">
          <div className="relative h-[140px] bg-newBgColor overflow-hidden flex items-center justify-center">
            <div className="absolute -top-[70px] left-[5%] w-[260px] h-[200px] bg-btnPrimary rounded-full blur-[60px] opacity-60" />
            <div className="absolute -bottom-[90px] right-0 w-[240px] h-[200px] bg-boxFocused rounded-full blur-[70px] opacity-40" />
            <div className="relative w-[80px] h-[80px] rounded-[20px] bg-newBgColorInner border-[2px] border-newBorder shadow-[0_8px_24px_rgba(0,0,0,0.25)] flex items-center justify-center">
              <PlatformIcon
                identifier={data.identifier}
                size={48}
                iconClassName="w-[48px] h-[48px] rounded-[12px]"
                channel=""
              />
            </div>
          </div>

          <div className="p-[32px] mobile:p-[20px] flex flex-col gap-[24px]">
            <div className="flex flex-col gap-[8px] text-center">
              <div className="text-[14px] font-[600] text-textItemBlur">
                {data.name}
              </div>
              <h1 className="text-[24px] leading-[32px] font-semibold">
                {data.organizationName
                  ? t(
                      'connect_link_title_org',
                      '{{organization}} is asking to schedule posts on your {{platform}} account',
                      values
                    )
                  : t(
                      'connect_link_title',
                      'QueueUp wants to connect to your {{platform}}',
                      values
                    )}
              </h1>
              <div className="text-[14px] text-textItemBlur">
                {t(
                  'connect_link_subtitle',
                  'You log in on {{platform}} yourself and choose to allow access. It takes less than a minute.',
                  values
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 mobile:grid-cols-1 gap-[12px] text-[14px]">
              <div className="border border-newBorder rounded-[12px] p-[16px] flex flex-col gap-[10px]">
                <div className="text-[12px] uppercase tracking-[0.5px] font-[600] text-textItemBlur">
                  {t('connect_link_allows', 'This allows')}
                </div>
                <ul className="flex flex-col gap-[10px]">
                  <Item allowed={true}>
                    {t(
                      'connect_link_allows_posts',
                      'Scheduling and publishing posts on your account'
                    )}
                  </Item>
                  <Item allowed={true}>
                    {t(
                      'connect_link_allows_profile',
                      'Showing your account name and picture'
                    )}
                  </Item>
                </ul>
              </div>
              <div className="border border-newBorder rounded-[12px] p-[16px] flex flex-col gap-[10px]">
                <div className="text-[12px] uppercase tracking-[0.5px] font-[600] text-textItemBlur">
                  {t('connect_link_not_allows', 'This does not')}
                </div>
                <ul className="flex flex-col gap-[10px]">
                  <Item allowed={false}>
                    {t(
                      'connect_link_no_password',
                      'Share your password: we never see it'
                    )}
                  </Item>
                  <Item allowed={false}>
                    {t(
                      'connect_link_no_lock_in',
                      'Lock you in: you can remove the access at any time from your {{platform}} settings',
                      values
                    )}
                  </Item>
                </ul>
              </div>
            </div>

            <div className="flex flex-col gap-[8px] text-[13px] text-textItemBlur">
              <div>
                {t(
                  'connect_link_trust',
                  'Only continue if you trust whoever sent you this link'
                )}
              </div>
              {!!data.redirectTo && (
                <div>
                  {t(
                    'connect_link_redirect',
                    'When you are done you will be sent to {{site}}, a website outside of QueueUp',
                    values
                  )}
                </div>
              )}
            </div>

            <div className="flex flex-col gap-[12px]">
              <button
                onClick={connect}
                disabled={submitting}
                className="bg-btnPrimary hover:opacity-90 disabled:opacity-50 text-white rounded-[10px] h-[52px] px-[16px] text-[16px] font-semibold transition-opacity flex items-center justify-center gap-[10px]"
              >
                {submitting ? (
                  t('connect_link_connecting', 'Connecting...')
                ) : (
                  <>
                    <PlatformIcon
                      identifier={data.identifier}
                      size={22}
                      iconClassName="w-[22px] h-[22px] rounded-full"
                      channel=""
                    />
                    {t(
                      'connect_link_continue_with',
                      'Continue with {{platform}}',
                      values
                    )}
                  </>
                )}
              </button>
              {failed && (
                <div className="text-[14px] text-red-500 text-center">
                  {failedMessage ||
                    t(
                      'could_not_connect_to_platform',
                      'Could not connect to the platform'
                    )}
                </div>
              )}
              <div className="text-[12px] text-textItemBlur text-center">
                {t(
                  'connect_link_close',
                  'Not what you expected? Close this page and nothing will be connected.'
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="mt-[20px] flex items-center justify-center gap-[8px] text-[14px] text-textItemBlur">
          {t('connect_link_secured_by', 'Secured by')}
          <span className="text-newTextColor flex">
            <LogoTextComponent />
          </span>
        </div>
      </div>
    </Wrapper>
  );
};
