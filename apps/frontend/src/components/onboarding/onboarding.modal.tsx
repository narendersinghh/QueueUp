'use client';

import React, { FC, Fragment, useCallback, useMemo, useState } from 'react';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import useSWR from 'swr';
import { orderBy } from 'lodash';
import clsx from 'clsx';
import SafeImage from '@gitroom/react/helpers/safe.image';
import {
  isBrandMark,
  PlatformIcon,
} from '@gitroom/frontend/components/ui/platform.icon.component';
import { AddProviderComponent } from '@gitroom/frontend/components/launches/add.provider.component';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { useUser } from '@gitroom/frontend/components/layout/user.context';
import { ConnectAssistant } from '@gitroom/frontend/components/public-api/connect.assistant.component';
import { DocsLink } from '@gitroom/frontend/components/public-api/copy.code.component';

interface OnboardingModalProps {
  onClose: () => void;
}

export const OnboardingModal: FC<OnboardingModalProps> = ({ onClose }) => {
  const [step, setStep] = useState(1);
  const t = useT();

  const steps = useMemo(
    () => [
      t('connect_channels', 'Connect channels'),
      t('connect_assistant_step', 'Connect an assistant'),
    ],
    [t]
  );

  return (
    <div className="w-full min-h-full flex-1 p-[24px] mobile:p-0 flex relative">
      <style>{`#support-discord {display: none}`}</style>
      <div className="flex flex-1 bg-newBgColorInner rounded-[16px] mobile:rounded-none flex-col relative">
        <button
          className="absolute z-[1] end-[16px] top-[16px] w-[36px] h-[36px] rounded-[10px] flex items-center justify-center text-textItemBlur hover:text-newTextColor hover:bg-boxHover"
          type="button"
          aria-label={t('close', 'Close')}
          onClick={onClose}
        >
          <svg
            viewBox="0 0 15 15"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            width="16"
            height="16"
          >
            <path
              d="M11.7816 4.03157C12.0062 3.80702 12.0062 3.44295 11.7816 3.2184C11.5571 2.99385 11.193 2.99385 10.9685 3.2184L7.50005 6.68682L4.03164 3.2184C3.80708 2.99385 3.44301 2.99385 3.21846 3.2184C2.99391 3.44295 2.99391 3.80702 3.21846 4.03157L6.68688 7.49999L3.21846 10.9684C2.99391 11.193 2.99391 11.557 3.21846 11.7816C3.44301 12.0061 3.80708 12.0061 4.03164 11.7816L7.50005 8.31316L10.9685 11.7816C11.193 12.0061 11.5571 12.0061 11.7816 11.7816C12.0062 11.557 12.0062 11.193 11.7816 10.9684L8.31322 7.49999L11.7816 4.03157Z"
              fill="currentColor"
              fillRule="evenodd"
              clipRule="evenodd"
            ></path>
          </svg>
        </button>
        <div className="flex-1 min-w-0 flex p-[32px] mobile:p-[16px] mobile:pt-[56px]">
          <div className="flex flex-col gap-[24px] flex-1 min-w-0">
            {/* Step indicators */}
            <div className="flex items-center justify-center gap-[16px] mobile:gap-[10px]">
              {steps.map((label, index) => (
                <Fragment key={label}>
                  {index > 0 && (
                    <div className="w-[40px] mobile:w-[16px] h-[2px] bg-boxFocused" />
                  )}
                  <div className="flex items-center gap-[8px]">
                    <div
                      className={clsx(
                        'w-[32px] h-[32px] rounded-full flex items-center justify-center text-[14px] font-semibold transition-colors',
                        step === index + 1
                          ? 'bg-boxFocused text-textItemFocused'
                          : 'bg-newTableHeader'
                      )}
                    >
                      {index + 1}
                    </div>
                    <span
                      className={clsx(
                        'text-[14px]',
                        step === index + 1 ? 'font-[600]' : 'text-textItemBlur'
                      )}
                    >
                      {label}
                    </span>
                  </div>
                </Fragment>
              ))}
            </div>

            {/* Step content */}
            {step === 1 && (
              <OnboardingStep1 onNext={() => setStep(2)} />
            )}
            {step === 2 && (
              <OnboardingStep2
                onBack={() => setStep(1)}
                onNext={onClose}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

const OnboardingStep1: FC<{ onNext: () => void }> = ({ onNext }) => {
  const fetch = useFetch();
  const t = useT();

  const getIntegrations = useCallback(async () => {
    return (await fetch('/integrations')).json();
  }, []);

  const load = useCallback(async (path: string) => {
    const list = (await (await fetch(path)).json()).integrations;
    return list;
  }, []);

  const { data: integrations } = useSWR('/integrations/list', load, {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    revalidateIfStale: false,
    revalidateOnMount: true,
    refreshWhenHidden: false,
    refreshWhenOffline: false,
    fallbackData: [],
  });

  const sortedIntegrations = useMemo(() => {
    return orderBy(
      integrations,
      ['type', 'disabled', 'identifier'],
      ['desc', 'asc', 'asc']
    );
  }, [integrations]);

  const { data } = useSWR('get-all-integrations-onboarding', getIntegrations);

  return (
    <div className="flex flex-col gap-[24px]">
      <div className="flex gap-[4px] flex-col text-center">
        <div className="font-heading text-[24px] mobile:text-[20px] font-[600]">
          {t('connect_your_channels', 'Connect your channels')}
        </div>
        <div className="text-[14px] text-textItemBlur">
          {t(
            'connect_social_media_to_start',
            'Connect your social media accounts to start scheduling posts'
          )}
        </div>
      </div>

      {/* Connected channels */}
      {sortedIntegrations.length > 0 && (
        <div className="bg-newTableHeader rounded-[8px] p-[16px]">
          <div className="text-[14px] font-medium mb-[12px]">
            {t('connected_channels', 'Connected channels')} (
            {sortedIntegrations.length})
          </div>
          <div className="flex flex-wrap gap-[12px]">
            {sortedIntegrations.map((integration: any) => (
              <div
                key={integration.id}
                className="flex items-center gap-[8px] bg-newBgColorInner border border-newBorder rounded-[8px] px-[12px] py-[8px]"
              >
                {/* a brand mark is bigger than this avatar: it sits next to
                    it, on the chip (see isBrandMark) */}
                <div
                  className={clsx(
                    'relative',
                    isBrandMark(integration.identifier)
                      ? 'flex items-center gap-[8px]'
                      : 'w-[28px] h-[28px]'
                  )}
                >
                  <SafeImage
                    src={integration.picture}
                    className="rounded-full"
                    alt={integration.identifier}
                    width={28}
                    height={28}
                  />
                  <PlatformIcon
                    identifier={integration.identifier}
                    size={14}
                    channel={integration.internalId}
                    className={clsx(
                      !isBrandMark(integration.identifier) &&
                        'absolute -bottom-[3px] -end-[3px]'
                    )}
                    iconClassName="rounded-full border border-newBgColorInner"
                  />
                </div>
                <span className="text-[13px]">{integration.name}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Available platforms - using AddProviderComponent */}
      <div className="flex flex-col gap-[12px]">
        <div className="text-[14px] font-medium">
          {t('click_channel_to_add', 'Click a channel to add it')}
        </div>
        {data && (
          <AddProviderComponent
            invite={false}
            social={data.social || []}
            article={data.article || []}
            onboarding={true}
          />
        )}
      </div>

      {/* Action buttons */}
      <div className="flex justify-end pt-[24px] mt-[8px]">
        <button
          onClick={onNext}
          className="group flex items-center gap-[10px] h-[44px] px-[24px] rounded-[10px] bg-btnPrimary text-white text-[15px] font-[600] hover:brightness-[1.15] transition-[filter] mobile:flex-1 mobile:justify-center"
        >
          {sortedIntegrations.length > 0
            ? t('continue', 'Continue')
            : t('continue_without_channels', 'Continue without channels')}
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="group-hover:translate-x-1 transition-transform"
          >
            <path d="M5 12h14" />
            <path d="m12 5 7 7-7 7" />
          </svg>
        </button>
      </div>
    </div>
  );
};

const OnboardingStep2: FC<{ onBack: () => void; onNext: () => void }> = ({
  onBack,
  onNext,
}) => {
  const t = useT();
  const user = useUser();
  const available = !!user?.publicApi && !!user?.tier?.public_api;

  return (
    <div className="flex flex-col gap-[24px] flex-1">
      <div className="flex gap-[4px] flex-col text-center">
        <div className="font-heading text-[24px] mobile:text-[20px] font-[600]">
          {t('connect_your_ai_assistant', 'Connect your AI assistant')}
        </div>
        <div className="text-[14px] text-textItemBlur">
          {t(
            'connect_assistant_optional',
            'Optional: you can skip this and do it later in Settings → API & developers'
          )}
        </div>
      </div>

      {available ? (
        <div className="flex flex-col gap-[16px] w-full max-w-[860px] mx-auto">
          <ConnectAssistant />
          <div className="flex flex-wrap items-center gap-[8px] text-[13px] text-textItemBlur">
            {t(
              'onboarding_api_docs',
              'Do you use n8n, Make, Zapier or your own program?'
            )}
            <DocsLink page="automations" />
          </div>
        </div>
      ) : (
        <div className="bg-newTableHeader rounded-[8px] p-[16px] text-[14px] text-textItemBlur text-center w-full max-w-[860px] mx-auto">
          {t(
            'assistant_access_unavailable',
            'Only an admin whose plan includes the API can connect an assistant. You can continue without it.'
          )}
        </div>
      )}

      {/* Action buttons */}
      <div className="flex justify-between items-center gap-[12px] pt-[8px] mt-auto w-full max-w-[1100px] mx-auto">
        <button
          onClick={onBack}
          className="group flex items-center gap-[8px] h-[44px] px-[20px] rounded-[10px] border border-btnBorder bg-btnSimple text-[15px] font-[600] hover:bg-btnHover transition-colors"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="group-hover:-translate-x-1 transition-transform"
          >
            <path d="m12 19-7-7 7-7" />
            <path d="M19 12H5" />
          </svg>
          {t('back', 'Back')}
        </button>
        <button
          onClick={onNext}
          className="group flex items-center gap-[10px] h-[44px] px-[24px] rounded-[10px] bg-btnPrimary text-white text-[15px] font-[600] hover:brightness-[1.15] transition-[filter] mobile:flex-1 mobile:justify-center"
        >
          {t('open_the_calendar', 'Open the calendar')}
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="group-hover:translate-x-1 transition-transform"
          >
            <path d="M5 12h14" />
            <path d="m12 5 7 7-7 7" />
          </svg>
        </button>
      </div>
    </div>
  );
};
