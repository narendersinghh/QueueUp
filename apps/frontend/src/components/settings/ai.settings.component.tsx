'use client';

import React, { FC, useCallback, useState } from 'react';
import useSWR, { useSWRConfig } from 'swr';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { Button } from '@gitroom/react/form/button';
import { Input } from '@gitroom/react/form/input';
import { useToaster } from '@gitroom/react/toaster/toaster';
import { deleteDialog } from '@gitroom/react/helpers/delete.dialog';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import {
  dangerButton,
  SettingsHeader,
  SettingsSection,
  smallButton,
} from '@gitroom/frontend/components/settings/settings.ui';

interface AiSettings {
  configured: boolean;
  source: 'settings' | 'server' | null;
  ending: string;
}

const useAiSettings = () => {
  const fetch = useFetch();
  const load = useCallback(async (path: string) => {
    const response = await fetch(path);
    if (!response.ok) {
      throw new Error(String(response.status));
    }
    return response.json();
  }, []);
  return useSWR<AiSettings>('/ai-settings', load, {
    revalidateOnFocus: false,
  });
};

const link =
  'text-newTableTextFocused underline underline-offset-2 hover:no-underline';

// Steps to get a key and the field for it, also shown in the Agent page
export const AiKeyForm: FC = () => {
  const t = useT();
  const fetch = useFetch();
  const toaster = useToaster();
  const { mutate } = useSWRConfig();
  const [key, setKey] = useState('');
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState('');

  const save = useCallback(async () => {
    setSaving(true);
    setProblem('');
    try {
      const response = await fetch('/ai-settings', {
        method: 'PUT',
        body: JSON.stringify({ key }),
      });
      const answer = await response.json().catch(() => ({}));
      if (!response.ok) {
        setProblem(
          [answer.message].flat()[0] ||
            t('ai_key_not_saved', 'The key could not be saved, try again')
        );
        return;
      }
      setKey('');
      toaster.show(t('ai_key_saved', 'The key works. The assistant is ready'));
      await Promise.all([
        mutate('/ai-settings', answer, false),
        mutate('/copilot/list'),
      ]);
    } catch {
      setProblem(
        t('ai_key_not_saved', 'The key could not be saved, try again')
      );
    } finally {
      setSaving(false);
    }
  }, [key, mutate, t]);

  return (
    <div className="flex flex-col gap-[16px]">
      <ol className="flex flex-col gap-[8px] list-decimal ps-[20px] text-[14px] leading-[21px]">
        <li>
          {t('ai_key_step_account', 'Sign in or create an account at')}{' '}
          <a
            href="https://platform.openai.com/settings/organization/billing/overview"
            target="_blank"
            rel="noreferrer"
            className={link}
          >
            platform.openai.com
          </a>{' '}
          {t(
            'ai_key_step_credit',
            'and add a little credit under Billing. A ChatGPT subscription does not include this.'
          )}
        </li>
        <li>
          {t('ai_key_step_create', 'Create a key on the page')}{' '}
          <a
            href="https://platform.openai.com/api-keys"
            target="_blank"
            rel="noreferrer"
            className={link}
          >
            API keys
          </a>{' '}
          {t('ai_key_step_copy', 'and copy it. OpenAI shows it only once.')}
        </li>
        <li>{t('ai_key_step_paste', 'Paste it here:')}</li>
      </ol>
      <div className="flex items-start gap-[8px] mobile:flex-col mobile:items-stretch">
        <div className="flex-1 min-w-0">
          <Input
            label={t('ai_key', 'OpenAI key')}
            name="aiKey"
            type="password"
            autoComplete="off"
            disableForm={true}
            removeError={true}
            value={key}
            placeholder="sk-..."
            onChange={(e) => setKey(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                if (key.trim() && !saving) save();
              }
            }}
          />
        </div>
        <Button
          type="button"
          className="mt-[24px] mobile:mt-0"
          loading={saving}
          disabled={!key.trim()}
          onClick={save}
        >
          {t('ai_key_check_save', 'Check and save')}
        </Button>
      </div>
      {!!problem && (
        <div
          role="alert"
          className="text-[13px] leading-[19px] text-red-600 dark:text-red-400"
        >
          {problem}
        </div>
      )}
      <div className="text-[13px] leading-[19px] text-textItemBlur">
        {t(
          'ai_key_privacy',
          'The key is stored encrypted on your server and never shown again. Everyone who uses this server shares it, and OpenAI bills its account for the use.'
        )}
      </div>
    </div>
  );
};

export const AiSettingsComponent: FC = () => {
  const t = useT();
  const fetch = useFetch();
  const toaster = useToaster();
  const { mutate: mutateAll } = useSWRConfig();
  const { data, error, mutate } = useAiSettings();
  const [replace, setReplace] = useState(false);

  const remove = useCallback(async () => {
    if (
      !(await deleteDialog(
        t(
          'ai_key_remove_confirm',
          'Remove the key? The AI features stop working, unless the server file has a key too.'
        ),
        t('remove', 'Remove')
      ))
    ) {
      return;
    }
    const response = await fetch('/ai-settings', { method: 'DELETE' });
    if (!response.ok) {
      toaster.show(
        t('ai_key_not_removed', 'The key could not be removed'),
        'warning'
      );
      return;
    }
    await mutate(await response.json(), false);
    mutateAll('/copilot/list');
  }, [mutate, mutateAll, t]);

  return (
    <div className="flex flex-col gap-[16px]">
      <SettingsHeader
        title={t('ai_assistant', 'AI assistant')}
        description={t(
          'ai_assistant_description',
          'The Agent page and the AI text and image buttons use OpenAI. They need a key: a password that lets QueueUp use your OpenAI account.'
        )}
      />
      {error ? (
        <div className="text-[14px] text-textItemBlur">
          {t(
            'ai_settings_error',
            'The settings could not be loaded, try again later.'
          )}
        </div>
      ) : !data ? (
        <div className="text-textItemBlur">{t('loading', 'Loading')}</div>
      ) : (
        <SettingsSection
          title={
            data.configured
              ? t('ai_on', 'The assistant is on')
              : t('ai_off', 'The assistant is off')
          }
          description={
            data.source === 'settings'
              ? t('ai_key_in_use', 'Your key ending in {{ending}} is used.', {
                  ending: data.ending,
                })
              : data.source === 'server'
              ? t(
                  'ai_key_of_server',
                  'The key from the server file (OPENAI_API_KEY) ending in {{ending}} is used. A key saved here replaces it.',
                  { ending: data.ending }
                )
              : t(
                  'ai_no_key',
                  'Add a key to turn it on. It takes about five minutes.'
                )
          }
          action={
            data.configured && (
              <>
                <Button
                  type="button"
                  secondary={true}
                  className={smallButton}
                  onClick={() => setReplace(!replace)}
                >
                  {t('ai_key_change', 'Change key')}
                </Button>
                {data.source === 'settings' && (
                  <Button
                    type="button"
                    secondary={true}
                    className={`${smallButton} ${dangerButton}`}
                    onClick={remove}
                  >
                    {t('remove', 'Remove')}
                  </Button>
                )}
              </>
            )
          }
          bodyClassName="py-[20px]"
        >
          {(!data.configured || replace) && <AiKeyForm />}
        </SettingsSection>
      )}
    </div>
  );
};
