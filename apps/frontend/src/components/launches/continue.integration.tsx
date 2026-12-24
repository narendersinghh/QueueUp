'use client';

import { FC, useCallback, useEffect, useMemo, useState } from 'react';
import { HttpStatusCode } from 'axios';
import { useRouter } from 'next/navigation';
import { Button } from '@gitroom/react/form/button';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { continueProviderList } from '@gitroom/frontend/components/new-launch/providers/continue-provider/list';
import { IntegrationContext } from '@gitroom/frontend/components/launches/helpers/use.integration';
import { newDayjs } from '@gitroom/frontend/components/layout/set.timezone';
import { useVariables } from '@gitroom/react/helpers/variable.context';
import { ToolTip } from '@gitroom/frontend/components/layout/top.tip';

interface TwoStepState {
  integrationId: string;
  onboarding: boolean;
  pages: any[];
  // the offered pages / accounts that are already channels of the workspace
  connectedIds: string[];
  // the ones of them that need to be reconnected
  brokenIds: string[];
  returnURL?: string;
}

interface SuccessState {
  message: string;
}

export const ContinueIntegration: FC<{
  provider: string;
  searchParams: any;
  logged: boolean;
}> = (props) => {
  const { provider, searchParams, logged } = props;
  const { push } = useRouter();
  const t = useT();
  const fetch = useFetch();
  const { extensionId, backendUrl } = useVariables();
  const [error, setError] = useState(false);
  const [errorTitle, setErrorTitle] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [twoStepState, setTwoStepState] = useState<TwoStepState | null>(null);
  const [successState, setSuccessState] = useState<SuccessState | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const providerDisplayName = useMemo(() => {
    const names: Record<string, string> = {
      facebook: 'Facebook',
      instagram: 'Instagram',
      'linkedin-page': 'LinkedIn',
      youtube: 'YouTube',
      gmb: 'Google Business',
      tumblr: 'Tumblr',
      'tiktok-business': 'TikTok Business',
    };
    return names[provider] || provider;
  }, [provider]);

  // Helper to handle navigation - redirects if logged or returnURL exists, otherwise shows inline
  const navigateOrShow = useCallback(
    (
      path: string,
      returnURL: string | undefined,
      message: string,
      // nothing was connected: what to say instead
      failedTitle?: string
    ) => {
      if (returnURL) {
        // If returnURL exists, always redirect to it with the path params
        const params = path.includes('?') ? path.split('?')[1] : '';
        // a returnURL of the public API may carry its own query string
        const separator = returnURL.includes('?') ? '&' : '?';
        push(params ? `${returnURL}${separator}${params}` : returnURL);
      } else if (logged) {
        // If logged in without returnURL, use normal navigation
        push(path);
      } else {
        // If not logged in without returnURL, show the result inline
        if (failedTitle) {
          setErrorTitle(failedTitle);
          setErrorMessage(message);
          setError(true);
          return;
        }
        setSuccessState({ message });
      }
    },
    [logged, push]
  );
  const modifiedParams = useMemo(() => {
    if (provider === 'mewe') {
      return {
        state: searchParams.state || '',
        code: searchParams.loginRequestToken || '',
        refresh: searchParams.refresh || '',
      };
    }
    if (provider === 'x') {
      return {
        // OAuth 1.0a returns oauth_token/oauth_verifier, OAuth 2.0 returns state/code
        state: searchParams.oauth_token || searchParams.state || '',
        code: searchParams.oauth_verifier || searchParams.code || '',
        refresh: searchParams.refresh || '',
      };
    }

    if (provider === 'tiktok-business') {
      // The TikTok Business API redirects back with `auth_code` instead of `code`
      return {
        state: searchParams.state || '',
        code: searchParams.auth_code || searchParams.code || '',
        refresh: searchParams.refresh || '',
      };
    }

    if (provider === 'vk') {
      return {
        ...searchParams,
        state: searchParams.state || '',
        code: searchParams.code + '&&&&' + searchParams.device_id,
      };
    }

    return searchParams;
  }, []);

  useEffect(() => {
    const connect = async () => {
      const timezone = String(newDayjs().utcOffset());

      // Try public endpoint first (handles both public and fallback scenarios)
      let data = await fetch(`/integrations/social-connect/${provider}`, {
        method: 'POST',
        body: JSON.stringify({ ...modifiedParams, timezone }),
      });

      // If public endpoint fails with specific errors, try authenticated endpoint
      if (data.status === HttpStatusCode.BadRequest) {
        const errorData = await data.json().catch(() => ({}));
        // "Invalid connection type" means this wasn't started as a public flow
        if (
          errorData.message?.includes('Invalid connection type') ||
          errorData.message?.includes('Invalid or expired state')
        ) {
          data = await fetch(`/integrations/social-connect/${provider}`, {
            method: 'POST',
            body: JSON.stringify({ ...modifiedParams, timezone }),
          });
        }
      }

      if (data.status === HttpStatusCode.PreconditionFailed) {
        const { returnURL } = await data.json().catch(() => ({}));
        navigateOrShow(
          `/launches?precondition=true`,
          returnURL,
          t(
            'channel_not_allowed_description',
            'This channel can not be added to this workspace. Ask the person who sent you the link.'
          ),
          t('channel_not_connected', 'Channel not connected')
        );
        return;
      }

      if (
        data.status !== HttpStatusCode.Ok &&
        data.status !== HttpStatusCode.Created
      ) {
        const errorData = await data.json().catch(() => ({}));
        setErrorMessage(errorData.message || errorData.msg || null);
        setError(true);
        return;
      }

      const {
        inBetweenSteps,
        id,
        onboarding: resOnboarding,
        pages,
        connectedIds,
        brokenIds,
        returnURL,
        extensionToken,
      } = await data.json();
      const onboarding = resOnboarding || searchParams.onboarding === 'true';

      // Store refresh token in extension for background cookie refresh
      if (
        extensionToken &&
        extensionId &&
        typeof chrome !== 'undefined' &&
        chrome?.runtime?.sendMessage
      ) {
        try {
          chrome.runtime.sendMessage(
            extensionId,
            {
              type: 'STORE_REFRESH_TOKEN',
              provider,
              integrationId: id,
              jwt: extensionToken,
              backendUrl,
            },
            () => {
              if (chrome.runtime.lastError) {
                return;
              }
            }
          );
        } catch {
          // Silently ignore — extension may not be available
        }
      }

      // If it's a two-step provider, show the selection UI inline
      if (inBetweenSteps && !searchParams.refresh) {
        setTwoStepState({
          integrationId: id,
          onboarding,
          pages: pages || [],
          connectedIds: connectedIds || [],
          brokenIds: brokenIds || [],
          returnURL,
        });
        return;
      }

      navigateOrShow(
        `/launches?added=${provider}&msg=Channel connected${
          onboarding ? '&onboarding=true' : ''
        }`,
        returnURL,
        t(
          'your_channel_is_connected_close_window',
          'Your {{platform}} channel is connected. You can close this window now.',
          { platform: providerDisplayName }
        )
      );
    };
    connect().catch(() => {
      setErrorMessage(
        t(
          'could_not_reach_server',
          'The server did not answer. Check your internet connection and try again.'
        )
      );
      setError(true);
    });
  }, []);

  const onSave = useCallback(
    async (data: any) => {
      if (!twoStepState) return;

      setIsSaving(true);
      setErrorMessage(null);

      try {
        // Use public or authenticated endpoint based on the flow
        const endpoint = logged
          ? `/integrations/provider/${twoStepState.integrationId}/connect`
          : `/integrations/public/provider/${twoStepState.integrationId}/connect`;

        const body = JSON.stringify({ ...modifiedParams, ...data });
        let response = await fetch(endpoint, {
          method: 'POST',
          body,
        });

        // Logged into another organization than the one the channel is added
        // to (a connect link or an invite link): save it by the connection state
        if (logged && response.status === HttpStatusCode.NotFound) {
          response = await fetch(
            `/integrations/public/provider/${twoStepState.integrationId}/connect`,
            {
              method: 'POST',
              body,
            }
          );
        }

        if (
          response.status !== HttpStatusCode.Ok &&
          response.status !== HttpStatusCode.Created
        ) {
          const errorData = await response.json().catch(() => ({}));
          setErrorMessage(
            errorData.message ||
              t(
                'could_not_save_channel',
                'Could not save the channel. Please try again.'
              )
          );
          return;
        }

        // several pages picked: the ones the platform refused are named,
        // the others are channels already
        const result = await response.json().catch((): null => null);
        if (result?.failed?.length) {
          if (result.saved) {
            setErrorTitle(
              t('some_channels_not_added', 'Some channels were not added')
            );
          }
          setErrorMessage(
            t(
              'channels_added_and_not_added',
              '{{saved}} added. {{count}} not added: {{failed}}',
              {
                saved: result.saved,
                count: result.failed.length,
                failed: result.failed.join('; '),
                interpolation: { escapeValue: false },
              }
            )
          );
          setTwoStepState(null);
          setError(true);
          return;
        }

        navigateOrShow(
          `/launches?added=${provider}&msg=Channel connected${
            twoStepState.onboarding ? '&onboarding=true' : ''
          }`,
          twoStepState.returnURL,
          t(
            'your_channel_is_connected_close_window',
            'Your {{platform}} channel is connected. You can close this window now.',
            { platform: providerDisplayName }
          )
        );
      } catch (err) {
        setErrorMessage(
          t(
            'could_not_save_channel',
            'Could not save the channel. Please try again.'
          )
        );
      } finally {
        setIsSaving(false);
      }
    },
    [twoStepState, fetch, modifiedParams, provider, navigateOrShow]
  );

  // Leaving the picker without picking: the channel waiting for its page is
  // removed instead of staying in the list with an error (a channel nobody
  // finishes is also removed after an hour). Without a login (a client's
  // connect link) only that hour removes it.
  const onBack = useCallback(async () => {
    if (!twoStepState) return;

    if (logged) {
      await fetch(
        `/integrations/provider/${twoStepState.integrationId}/connect`,
        {
          method: 'DELETE',
        }
      ).catch(() => {});
    }

    navigateOrShow(
      '/launches',
      twoStepState.returnURL,
      t(
        'channel_setup_cancelled_description',
        'No page was picked, so nothing was added. Open the link again to start over.'
      ),
      t('channel_setup_cancelled', 'Channel setup cancelled')
    );
  }, [twoStepState, logged, fetch, navigateOrShow]);

  const Provider = useMemo(() => {
    return (
      continueProviderList[provider as keyof typeof continueProviderList] ||
      null
    );
  }, [provider]);

  // Success state for non-logged users without returnURL
  if (successState) {
    return (
      <div className="flex flex-1 items-center justify-center text-newTextColor relative overflow-hidden px-[16px]">
        <div className="relative z-10 text-center">
          <div className="w-[56px] h-[56px] mx-auto mb-[20px] rounded-[12px] bg-green-500/15 flex items-center justify-center">
            <svg
              className="w-[28px] h-[28px] text-green-500"
              fill="currentColor"
              viewBox="0 0 20 20"
            >
              <path
                fillRule="evenodd"
                d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                clipRule="evenodd"
              />
            </svg>
          </div>
          <div className="font-heading text-[19px] font-[650] mb-[8px]">
            {t('channel_connected', 'Channel connected!')}
          </div>
          <div className="text-[14px] text-textItemBlur max-w-[400px] mx-auto">
            {successState.message}
          </div>
        </div>
      </div>
    );
  }

  // Show the two-step selection UI
  if (twoStepState && Provider) {
    return (
      <div className="flex flex-1 items-center justify-center text-newTextColor relative px-[16px] mobile:px-0 py-[24px]">
        <ToolTip />

        {/* Content */}
        <div className="relative z-10 w-full max-w-[550px] mx-auto px-[20px]">
          <div className="bg-newBgColorInner border border-newBorder rounded-[12px] shadow-[0_1px_2px_rgba(16,24,40,0.04)] p-[32px] mobile:p-[20px] flex flex-col gap-[24px]">
            <div className="flex flex-col gap-[8px] text-center">
              <h1 className="font-heading text-[19px] font-[650]">
                {t('configure_your_channel', 'Configure your channel')}
              </h1>
              <p className="text-[14px] text-textItemBlur">
                {t(
                  'select_the_platform_page_or_account',
                  'Select the {{platform}} page or account you want to connect.',
                  { platform: providerDisplayName }
                )}
              </p>
            </div>

            {!!errorMessage && (
              <div
                role="alert"
                className="text-[13px] text-center text-red-600 dark:text-red-400"
              >
                {errorMessage}
              </div>
            )}

            <IntegrationContext.Provider
              value={{
                date: newDayjs(),
                value: [],
                allIntegrations: [],
                integration: {
                  editor: 'normal',
                  additionalSettings: '',
                  display: '',
                  time: [{ time: 0 }],
                  id: twoStepState.integrationId,
                  type: '',
                  name: '',
                  picture: '',
                  inBetweenSteps: true,
                  changeNickName: false,
                  changeProfilePicture: false,
                  identifier: provider,
                },
              }}
            >
              <Provider
                onSave={onSave}
                existingId={[]}
                connectedId={twoStepState.connectedIds}
                brokenId={twoStepState.brokenIds}
                initialData={twoStepState.pages}
                isSaving={isSaving}
                onBack={logged || twoStepState.returnURL ? onBack : undefined}
              />
            </IntegrationContext.Provider>
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-1 items-center justify-center text-newTextColor relative overflow-hidden px-[16px]">
        <div className="relative z-10 text-center">
          <div className="w-[56px] h-[56px] mx-auto mb-[20px] rounded-[12px] bg-red-500/15 flex items-center justify-center">
            <svg
              className="w-[28px] h-[28px] text-red-500"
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
          <div className="font-heading text-[19px] font-[650] mb-[8px]">
            {errorTitle ||
              t('could_not_add_channel', 'Could not add the channel')}
          </div>
          <div className="text-[14px] text-textItemBlur max-w-[400px] mx-auto">
            {errorMessage ||
              t(
                'could_not_add_channel_description',
                'Something went wrong. Please try again.'
              )}
          </div>
          {logged && (
            <div className="mt-[24px] flex justify-center">
              <Button type="button" onClick={() => push('/launches')}>
                {t('back_to_queueup', 'Back to QueueUp')}
              </Button>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Loading state
  return (
    <div className="flex flex-1 items-center justify-center text-newTextColor relative overflow-hidden px-[16px]">
      <div className="relative z-10 text-center">
        <div className="font-heading text-[19px] font-[650] mb-[8px]">
          {t('adding_channel', 'Adding channel')}
        </div>
        <div className="text-[14px] text-textItemBlur">
          {t('please_wait', 'Please wait while we connect your account...')}
        </div>
        {/* Loading spinner */}
        <div className="mt-[32px] flex justify-center">
          <div className="w-[48px] h-[48px] border-[3px] border-btnPrimary border-t-transparent rounded-full animate-spin" />
        </div>
      </div>
    </div>
  );
};
