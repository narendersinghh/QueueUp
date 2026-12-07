'use client';

import { FC, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { Logo } from '@gitroom/frontend/components/new-layout/logo';
import { OAuthSelfHosted } from '@gitroom/frontend/components/oauth/self.hosted.component';
import useSWR from 'swr';

const useCurrentUser = (logged: boolean) => {
  const fetch = useFetch();
  const load = useCallback(async () => {
    return await (await fetch('/user/self')).json();
  }, []);
  return useSWR(logged ? '/user/self' : null, load);
};

const useOrganizations = (logged: boolean) => {
  const fetch = useFetch();
  const load = useCallback(async () => {
    return await (await fetch('/user/organizations')).json();
  }, []);
  return useSWR(logged ? 'organizations' : null, load);
};

export const OAuthAuthorize: FC<{ logged: boolean }> = ({ logged }) => {
  const searchParams = useSearchParams();
  const fetch = useFetch();
  const [appInfo, setAppInfo] = useState<any>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [selfHosted, setSelfHosted] = useState(false);

  const clientId = searchParams.get('client_id');
  const responseType = searchParams.get('response_type');
  const state = searchParams.get('state');
  const redirectUri = searchParams.get('redirect_uri');
  const codeChallenge = searchParams.get('code_challenge');
  const codeChallengeMethod = searchParams.get('code_challenge_method');
  const resource = searchParams.get('resource');

  const { data: user } = useCurrentUser(logged);
  const { data: organizations } = useOrganizations(logged);
  const organization = organizations?.find?.(
    (org: { id: string }) => org.id === user?.orgId
  );

  useEffect(() => {
    if (!clientId || !responseType) {
      setError('Missing required parameters (client_id, response_type)');
      setLoading(false);
      return;
    }
    if (responseType !== 'code') {
      setError('Only response_type=code is supported');
      setLoading(false);
      return;
    }

    const params = new URLSearchParams({
      client_id: clientId,
      response_type: responseType,
      ...(state ? { state } : {}),
      ...(redirectUri ? { redirect_uri: redirectUri } : {}),
      ...(codeChallenge ? { code_challenge: codeChallenge } : {}),
      ...(codeChallengeMethod
        ? { code_challenge_method: codeChallengeMethod }
        : {}),
      ...(resource ? { resource } : {}),
    });

    fetch(`/oauth/authorize?${params}`)
      .then((r) => r.json())
      .then((data) => {
        if (data.statusCode && data.statusCode >= 400) {
          setError(data.message || 'Invalid OAuth request');
        } else {
          setAppInfo(data);
        }
        setLoading(false);
      })
      .catch(() => {
        setError('Failed to validate OAuth request');
        setLoading(false);
      });
  }, [
    clientId,
    responseType,
    state,
    redirectUri,
    codeChallenge,
    codeChallengeMethod,
    resource,
  ]);

  const handleAction = useCallback(
    async (action: 'approve' | 'deny') => {
      setSubmitting(true);
      try {
        const result = await (
          await fetch('/oauth/authorize', {
            method: 'POST',
            body: JSON.stringify({
              client_id: clientId,
              state,
              action,
              ...(organization ? { organization_id: organization.id } : {}),
              ...(redirectUri ? { redirect_uri: redirectUri } : {}),
              ...(codeChallenge ? { code_challenge: codeChallenge } : {}),
              ...(codeChallengeMethod
                ? { code_challenge_method: codeChallengeMethod }
                : {}),
            }),
          })
        ).json();

        if (result.redirect) {
          window.location.href = result.redirect;
        } else {
          setError(result.message || 'Failed to process authorization');
        }
      } catch {
        setError('Failed to process authorization');
        setSubmitting(false);
      }
    },
    [
      clientId,
      state,
      redirectUri,
      codeChallenge,
      codeChallengeMethod,
      organization,
    ]
  );

  // Sign in (or sign up) and land back on this same request
  const signIn = useCallback(() => {
    window.location.href = `/auth/login?returnUrl=${encodeURIComponent(
      window.location.href
    )}`;
  }, []);

  if (loading) {
    return (
      <div className="flex flex-1 items-center justify-center px-[16px] py-[40px] text-newTextColor">
        <div className="text-center">
          <div className="flex justify-center mb-[24px]">
            <Logo />
          </div>
          <div className="text-[14px] text-textItemBlur">
            Please wait...
          </div>
          <div className="mt-[24px] flex justify-center">
            <div className="w-[32px] h-[32px] border-[3px] border-btnPrimary border-t-transparent rounded-full animate-spin" />
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-1 items-center justify-center px-[16px] py-[40px] text-newTextColor">
        <div className="text-center">
          <div className="flex justify-center mb-[24px]">
            <Logo />
          </div>
          <div className="w-[48px] h-[48px] mx-auto mb-[16px] rounded-[12px] bg-red-500/10 text-red-600 dark:text-red-400 flex items-center justify-center">
            <svg
              className="w-[22px] h-[22px]"
              fill="currentColor"
              viewBox="0 0 20 20"
            >
              <path
                fillRule="evenodd"
                d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z"
                clipRule="evenodd"
              />
            </svg>
          </div>
          <div className="font-heading text-[20px] leading-[26px] font-[650] tracking-[-0.01em] mb-[8px]">
            Authorization Error
          </div>
          <div className="text-[14px] text-textItemBlur max-w-[400px] mx-auto">
            {error}
          </div>
        </div>
      </div>
    );
  }

  if (!appInfo) {
    return null;
  }

  return (
    <div className="flex flex-1 items-center justify-center px-[16px] py-[40px] text-newTextColor">
      <div className="w-full max-w-[480px] mx-auto">
        <div className="flex justify-center mb-[24px]">
          <Logo />
        </div>

        <div className="bg-newBgColorInner border border-newBorder rounded-[12px] shadow-[0_1px_2px_rgba(16,24,40,0.04)] p-[28px] mobile:p-[20px] flex flex-col gap-[20px]">
          <div className="flex flex-col items-center gap-[10px]">
            {appInfo.app.picture?.path ? (
              <img
                src={appInfo.app.picture.path}
                alt={appInfo.app.name}
                className="w-[56px] h-[56px] rounded-full object-cover"
              />
            ) : (
              <div className="w-[56px] h-[56px] rounded-full bg-newBgLineColor flex items-center justify-center text-[22px] font-[600] text-textItemBlur">
                {appInfo.app.name?.[0]?.toUpperCase() || '?'}
              </div>
            )}
            <h2 className="font-heading text-[20px] leading-[26px] font-[650] tracking-[-0.01em] text-center">
              {appInfo.app.name}
            </h2>
            {appInfo.app.description && (
              <div className="text-textItemBlur text-center text-[14px]">
                {appInfo.app.description}
              </div>
            )}
          </div>

          {selfHosted ? (
            <OAuthSelfHosted
              appName={appInfo.app.name}
              askEmail={!!appInfo.selfHostedEmail}
              params={{
                client_id: clientId,
                state,
                redirect_uri: redirectUri,
                code_challenge: codeChallenge,
                code_challenge_method: codeChallengeMethod,
                resource,
              }}
              onBack={() => setSelfHosted(false)}
            />
          ) : (
            <>
              <div className="border-t border-newBorder pt-[20px]">
                <div className="text-[14px] text-textItemBlur mb-[10px]">
                  This application is requesting access to your QueueUp
                  account. It will be able to:
                </div>
                <ul className="text-[14px] list-disc ps-[20px] space-y-[4px] marker:text-textItemBlur">
                  <li>Access your integrations and channels</li>
                  <li>Create and schedule posts on your behalf</li>
                  <li>Read your post analytics</li>
                </ul>
              </div>

              {logged && (
                <div className="text-[14px] text-textItemBlur">
                  Access will be granted to the organization{' '}
                  <span className="text-newTextColor font-[600]">
                    {organization?.name || '...'}
                  </span>
                </div>
              )}

              {logged ? (
                <div className="flex gap-[12px]">
                  <button
                    onClick={() => handleAction('approve')}
                    disabled={submitting || !organization}
                    className="flex-1 h-[40px] px-[16px] rounded-[10px] bg-btnPrimary text-white text-[14px] font-[600] hover:brightness-[1.15] disabled:opacity-50 disabled:hover:brightness-100 transition-[filter]"
                  >
                    Authorize
                  </button>
                  <button
                    onClick={() => handleAction('deny')}
                    disabled={submitting}
                    className="flex-1 h-[40px] px-[14px] rounded-[10px] border border-newBorder bg-btnSimple text-newTextColor text-[14px] font-[600] hover:bg-boxHover disabled:opacity-50 transition-colors"
                  >
                    Deny
                  </button>
                </div>
              ) : (
                <button
                  onClick={signIn}
                  className="h-[40px] px-[16px] rounded-[10px] bg-btnPrimary text-white text-[14px] font-[600] hover:brightness-[1.15] transition-[filter]"
                >
                  Sign in to QueueUp
                </button>
              )}

              {!!appInfo.selfHosted && (
                <button
                  onClick={() => setSelfHosted(true)}
                  disabled={submitting}
                  className="text-[14px] text-textItemBlur hover:text-newTextColor disabled:opacity-50 transition-colors"
                >
                  Use self-hosted
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
