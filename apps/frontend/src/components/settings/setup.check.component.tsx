'use client';

import React, { FC, useCallback, useMemo, useState } from 'react';
import useSWR from 'swr';
import copy from 'copy-to-clipboard';
import clsx from 'clsx';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { Button } from '@gitroom/react/form/button';
import { Input } from '@gitroom/react/form/input';
import { useToaster } from '@gitroom/react/toaster/toaster';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { TextWithLinks } from '@gitroom/frontend/components/ui/text.with.links';
import { PlatformIcon } from '@gitroom/frontend/components/ui/platform.icon.component';
import {
  SettingsBadge,
  SettingsHeader,
  SettingsSection,
  smallButton,
} from '@gitroom/frontend/components/settings/settings.ui';

// ready: every key is set, missing: one is not, extra: the keys are set but
// the platform needs more than keys, none: people connect with their own
// credentials, unknown: the platform doesn't declare its keys
export type SetupCheckStatus =
  | 'ready'
  | 'missing'
  | 'extra'
  | 'none'
  | 'unknown';

export interface SetupCheckProvider {
  identifier: string;
  name: string;
  status: SetupCheckStatus;
  // one entry per setting, met when any of its names is set
  env: { names: string[]; set: boolean }[];
  // steps outside QueueUp, shown while the status is extra
  extraSetup: string[];
  // keys that add something, connecting works without them
  optionalEnv: {
    name: string;
    description: string;
    steps: string[];
    set: boolean;
  }[];
  // listed in HIDDEN_PROVIDERS
  hidden: boolean;
  // OAuth platforms: the redirect URL to register in their developer console
  callbackUrl?: string;
}

// Instance admin only: the backend answers 403 to anyone else
export const useSetupCheck = (enabled: boolean) => {
  const fetch = useFetch();
  const load = useCallback(async () => {
    const response = await fetch('/setup-check');
    if (!response.ok) {
      throw new Error(String(response.status));
    }
    return response.json();
  }, []);

  return useSWR<{ providers: SetupCheckProvider[] }>(
    enabled ? 'setup-check' : null,
    load,
    { revalidateOnFocus: false }
  );
};

export interface SetupCheckUsage {
  identifier: string;
  // prepaid platforms: the admins hear when the balance is below it (USD)
  creditLimit?: number;
  usage: {
    label: string;
    value: string;
    level?: 'ok' | 'warning' | 'danger';
    note?: string;
    caveat?: string;
  }[];
}

// Credits, rate limits and quotas: the backend asks the platforms, so it is
// loaded apart from the check and not refreshed on focus
export const useSetupCheckUsage = (enabled: boolean) => {
  const fetch = useFetch();
  const load = useCallback(async () => {
    const response = await fetch('/setup-check/usage');
    if (!response.ok) {
      throw new Error(String(response.status));
    }
    return response.json();
  }, []);

  return useSWR<{ providers: SetupCheckUsage[] }>(
    enabled ? 'setup-check-usage' : null,
    load,
    { revalidateOnFocus: false }
  );
};

const CreditLimit: FC<{ identifier: string; limit: number }> = ({
  identifier,
  limit,
}) => {
  const t = useT();
  const fetch = useFetch();
  const toaster = useToaster();
  const { mutate } = useSetupCheckUsage(true);
  const [value, setValue] = useState(String(limit));
  const [saving, setSaving] = useState(false);

  const save = useCallback(async () => {
    setSaving(true);
    const response = await fetch('/setup-check/credit-limit', {
      method: 'PUT',
      body: JSON.stringify({ identifier, limit: Number(value) }),
    });
    setSaving(false);
    if (!response.ok) {
      toaster.show(
        t('credit_limit_invalid', 'Enter an amount of 0 or more'),
        'warning'
      );
      return;
    }
    toaster.show(t('saved', 'Saved'), 'success');
    mutate();
  }, [identifier, value]);

  return (
    <div className="flex flex-wrap items-center gap-[8px] text-[13px] text-textItemBlur">
      {t('credit_limit_label', 'Email me when it falls below')}
      <div className="flex items-center gap-[4px]">
        $
        <div className="w-[90px]">
          <Input
            name="creditLimit"
            type="number"
            min={0}
            label=""
            disableForm={true}
            removeError={true}
            className="!h-[36px]"
            aria-label={t('credit_limit_label', 'Email me when it falls below')}
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
        </div>
      </div>
      {!!value && Number(value) !== limit && (
        <Button className="!h-[36px]" onClick={save} loading={saving}>
          {t('save', 'Save')}
        </Button>
      )}
      <span className="w-full text-[12px] leading-[17px]">
        {t(
          'credit_limit_hint',
          'Checked every day, and every hour while it is low. You also hear when it is empty.'
        )}
      </span>
    </div>
  );
};

const UsageRow: FC<{ provider: SetupCheckUsage; name: string }> = ({
  provider,
  name,
}) => (
  <div className="flex items-start gap-[14px] py-[14px] border-b border-newTableBorder last:border-b-0">
    <PlatformIcon
      identifier={provider.identifier}
      size={28}
      className="mt-[2px] shrink-0"
      iconClassName="w-[28px] h-[28px] rounded-full"
    />
    <div className="flex flex-col gap-[10px] min-w-0 flex-1">
      <div className="text-[14px] leading-[20px] font-[500] text-newTextColor">
        {name}
      </div>
      {provider.usage.map((line) => (
        <div key={line.label} className="flex flex-col gap-[4px] min-w-0">
          <div className="flex flex-wrap items-center gap-x-[8px] gap-y-[4px]">
            <span className="text-[13px] text-textItemBlur">{line.label}</span>
            <SettingsBadge
              tone={line.level === 'ok' ? 'success' : line.level || 'neutral'}
            >
              {line.value}
            </SettingsBadge>
          </div>
          {!!line.note && (
            <div className="text-[12px] leading-[17px] text-textItemBlur">
              <TextWithLinks text={line.note} />
            </div>
          )}
          {!!line.caveat && (
            <div className="text-[12px] leading-[17px] text-textItemBlur">
              {line.caveat}
            </div>
          )}
        </div>
      ))}
      {provider.creditLimit !== undefined && (
        <CreditLimit
          identifier={provider.identifier}
          limit={provider.creditLimit}
        />
      )}
    </div>
  </div>
);

const CheckIcon: FC<{ ok: boolean }> = ({ ok }) => (
  <svg
    width="12"
    height="12"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.6"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className="shrink-0"
  >
    {ok ? (
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    ) : (
      <path d="M7 7l10 10M17 7 7 17" />
    )}
  </svg>
);

const EnvChip: FC<{ names: string[]; set: boolean }> = ({ names, set }) => {
  const t = useT();
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-[5px] max-w-full h-[24px] px-[8px] rounded-[6px] border text-[12px] font-mono',
        set
          ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
          : 'border-red-500/25 bg-red-500/10 text-red-600 dark:text-red-400'
      )}
      title={
        set
          ? t('setup_check_env_set', 'Set on the server')
          : t('setup_check_env_missing', 'Not set on the server')
      }
    >
      <CheckIcon ok={set} />
      <span className="truncate">{names.join(' or ')}</span>
    </span>
  );
};

const SetupCheckRow: FC<{ provider: SetupCheckProvider }> = ({ provider }) => {
  const t = useT();
  const toaster = useToaster();
  const copyUrl = useCallback(() => {
    copy(provider.callbackUrl || '');
    toaster.show(t('callback_url_copied', 'Callback URL copied'), 'success');
  }, [provider.callbackUrl]);

  return (
    <div className="flex items-start gap-[14px] py-[14px] border-b border-newTableBorder last:border-b-0">
      <PlatformIcon
        identifier={provider.identifier}
        size={28}
        className="mt-[2px] shrink-0"
        iconClassName={clsx(
          'w-[28px] h-[28px]',
          provider.identifier !== 'google_my_business' && 'rounded-full'
        )}
      />
      <div className="flex flex-col gap-[8px] min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-[8px] gap-y-[4px] min-w-0">
          <div className="text-[14px] leading-[20px] font-[500] text-newTextColor">
            {provider.name}
          </div>
          {provider.status === 'ready' && (
            <SettingsBadge tone="success">{t('ready', 'Ready')}</SettingsBadge>
          )}
          {provider.status === 'missing' && (
            <SettingsBadge tone="danger">
              {t('setup_check_missing_keys', 'Missing keys')}
            </SettingsBadge>
          )}
          {provider.status === 'extra' && (
            <SettingsBadge tone="brand">
              {t('setup_check_extra', 'Needs extra setup')}
            </SettingsBadge>
          )}
          {provider.status === 'none' && (
            <SettingsBadge>
              {t('setup_check_no_keys', 'No server keys needed')}
            </SettingsBadge>
          )}
          {provider.status === 'unknown' && (
            <SettingsBadge>
              {t('setup_check_unknown', 'Not checked')}
            </SettingsBadge>
          )}
          {provider.hidden && (
            <SettingsBadge>
              {t('setup_check_hidden', 'Hidden (HIDDEN_PROVIDERS)')}
            </SettingsBadge>
          )}
        </div>
        {!!provider.env.length && (
          <div className="flex flex-wrap gap-[6px] min-w-0">
            {provider.env.map((p) => (
              <EnvChip key={p.names.join()} names={p.names} set={p.set} />
            ))}
          </div>
        )}
        {!!provider.extraSetup?.length && (
          <ol className="list-decimal ps-[18px] flex flex-col gap-[4px] text-[13px] leading-[18px] text-textItemBlur">
            {provider.extraSetup.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        )}
        {provider.optionalEnv?.map((key) => (
          <details
            key={key.name}
            className="text-[13px] leading-[18px] text-textItemBlur"
          >
            <summary className="cursor-pointer">
              <span className="font-mono text-[12px] text-newTextColor">
                {key.name}
              </span>{' '}
              ·{' '}
              {key.set
                ? t('setup_check_env_set', 'Set on the server')
                : t('optional', 'optional')}
              <span className="block ps-[16px]">{key.description}</span>
            </summary>
            <ol className="list-decimal ps-[34px] pt-[6px] flex flex-col gap-[4px]">
              {key.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          </details>
        ))}
        {provider.status === 'none' && (
          <div className="text-[13px] leading-[18px] text-textItemBlur">
            {t(
              'setup_check_none_description',
              'People connect with their own credentials (API key, instance URL, wallet or browser extension).'
            )}
          </div>
        )}
        {provider.status === 'unknown' && (
          <div className="text-[13px] leading-[18px] text-textItemBlur">
            {t(
              'setup_check_unknown_description',
              "This platform doesn't list the server keys it needs, see docs/QUEUEUP.md."
            )}
          </div>
        )}
        {!!provider.callbackUrl && (
          <div className="flex items-center gap-[8px] min-w-0 mobile:flex-col mobile:items-stretch">
            <span className="shrink-0 text-[12px] text-textItemBlur">
              {t('callback_url', 'Callback URL')}
            </span>
            <div className="flex items-center gap-[4px] min-w-0 flex-1 min-h-[32px] py-[3px] ps-[10px] pe-[3px] rounded-[8px] border border-newBorder bg-newBgColor">
              <code className="flex-1 min-w-0 break-all text-[12px] leading-[16px] text-newTextColor">
                {provider.callbackUrl}
              </code>
              <button
                type="button"
                onClick={copyUrl}
                aria-label={t('copy_callback_url', 'Copy callback URL')}
                data-tooltip-id="tooltip"
                data-tooltip-content={t('copy', 'Copy')}
                className="shrink-0 w-[26px] h-[26px] rounded-[6px] flex items-center justify-center text-textItemBlur hover:text-newTextColor hover:bg-boxHover"
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <rect x="9" y="9" width="12" height="12" rx="2" />
                  <path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1" />
                </svg>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export const SetupCheckSettings: FC = () => {
  const t = useT();
  const { data, error, isLoading, mutate } = useSetupCheck(true);
  const { data: usage, isLoading: usageLoading } = useSetupCheckUsage(!!data);
  const usageList = useMemo(
    () => (usage?.providers || []).filter((p) => p.usage.length),
    [usage]
  );

  const groups = useMemo(() => {
    const list = data?.providers || [];
    return [
      {
        key: 'missing',
        title: t('setup_check_needs_keys', 'Needs server keys'),
        description: t(
          'setup_check_needs_keys_description',
          "Hidden from Add channel until they're set. Add them to the server's environment (compose file or .env) and restart QueueUp."
        ),
        items: list.filter((p) => p.status === 'missing'),
      },
      {
        key: 'extra',
        title: t('setup_check_extra_title', 'Keys set, needs extra setup'),
        description: t(
          'setup_check_extra_description',
          "The keys are set, but the platform also needs the steps listed, done in its own console. Connecting fails until they're done."
        ),
        items: list.filter((p) => p.status === 'extra'),
      },
      {
        key: 'ready',
        title: t('setup_check_ready', 'Ready'),
        description: t(
          'setup_check_ready_description',
          "The keys are set. Register the callback URL in the platform's developer console, exactly as shown."
        ),
        items: list.filter((p) => p.status === 'ready'),
      },
      {
        key: 'other',
        title: t('setup_check_other', 'Other platforms'),
        description: undefined,
        items: list.filter(
          (p) => p.status === 'none' || p.status === 'unknown'
        ),
      },
    ].filter((p) => p.items.length);
  }, [data, t]);

  const missing = (data?.providers || []).filter(
    (p) => p.status === 'missing'
  ).length;

  return (
    <div className="flex flex-col gap-[24px]">
      <SettingsHeader
        title={t('setup_check', 'Setup check')}
        help={{ guide: 'settings', topic: 'setup-and-updates' }}
        description={t(
          'setup_check_description',
          'Which platforms this server has the keys for, and the callback URL each one needs. Only the names of the settings are shown, never their values.'
        )}
        action={
          data ? (
            // the header stretches its actions on phones, the badge keeps its width
            <div>
              <SettingsBadge tone={missing ? 'danger' : 'success'}>
                {missing
                  ? t('setup_check_count_missing', '{{count}} need keys', {
                      count: missing,
                    })
                  : t('setup_check_all_ready', 'Everything is set up')}
              </SettingsBadge>
            </div>
          ) : undefined
        }
      />
      {isLoading && (
        <div className="text-[13px] text-textItemBlur">
          {t('loading', 'Loading...')}
        </div>
      )}
      {!!error && !data && (
        <SettingsSection>
          <div className="py-[16px] flex flex-wrap items-center justify-between gap-[12px] text-[13px] text-textItemBlur">
            {error.message === '403'
              ? t(
                  'setup_check_forbidden',
                  'Only the instance admin can see the setup check.'
                )
              : t(
                  'setup_check_failed',
                  'The setup check could not be loaded, try again.'
                )}
            {error.message !== '403' && (
              <Button
                className={smallButton}
                secondary={true}
                onClick={() => mutate()}
              >
                {t('try_again', 'Try again')}
              </Button>
            )}
          </div>
        </SettingsSection>
      )}
      {!!data && (usageLoading || !!usageList.length) && (
        <SettingsSection
          title={t('setup_check_usage', 'Credits, rate limits and quotas')}
          description={t(
            'setup_check_usage_description',
            "What this server's platform apps have left, read when this page opens."
          )}
        >
          {usageLoading ? (
            <div className="py-[16px] text-[13px] text-textItemBlur">
              {t('setup_check_usage_loading', 'Asking the platforms...')}
            </div>
          ) : (
            usageList.map((provider) => (
              <UsageRow
                key={provider.identifier}
                provider={provider}
                name={
                  data.providers.find(
                    (p) => p.identifier === provider.identifier
                  )?.name || provider.identifier
                }
              />
            ))
          )}
        </SettingsSection>
      )}
      {groups.map((group) => (
        <SettingsSection
          key={group.key}
          title={`${group.title} · ${group.items.length}`}
          description={group.description}
        >
          {group.items.map((provider) => (
            <SetupCheckRow key={provider.identifier} provider={provider} />
          ))}
        </SettingsSection>
      ))}
    </div>
  );
};
