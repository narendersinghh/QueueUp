'use client';

import React, { FC, useCallback, useState } from 'react';
import useSWR, { useSWRConfig } from 'swr';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { Button } from '@gitroom/react/form/button';
import { Input } from '@gitroom/react/form/input';
import { Select } from '@gitroom/react/form/select';
import { useToaster } from '@gitroom/react/toaster/toaster';
import { deleteDialog } from '@gitroom/react/helpers/delete.dialog';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import {
  dangerButton,
  SettingsHeader,
  SettingsSection,
  smallButton,
} from '@gitroom/frontend/components/settings/settings.ui';

interface AiService {
  provider: string;
  baseUrl: string;
  model: string;
  ending: string;
}

interface AiSettings {
  configured: boolean;
  source: 'settings' | 'server' | null;
  text: AiService | null;
  image: AiService | null;
  ownImage: boolean;
  providers: {
    id: string;
    label: string;
    keyUrl?: string;
    model?: string;
    needsAddress: boolean;
    images: boolean;
    imageModel?: string;
  }[];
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

// the models the entered key may use, asked once the key is filled in
const useAiModels = (
  service: { provider: string; baseUrl: string; key: string } | null,
  images: boolean
) => {
  const fetch = useFetch();
  const load = useCallback(async () => {
    const response = await fetch('/ai-settings/models', {
      method: 'POST',
      body: JSON.stringify({ ...service, images }),
    });
    return response.ok ? response.json() : { models: [] };
  }, [service, images]);
  return useSWR<{ models: string[]; problem?: string }>(
    service &&
      `/ai-settings/models-${images}-${service.provider}-${service.baseUrl}-${service.key}`,
    load,
    { revalidateOnFocus: false, revalidateIfStale: false }
  );
};

const link =
  'text-newTableTextFocused underline underline-offset-2 hover:no-underline';

// Service, key and model, also shown in the Agent page
export const AiServiceForm: FC<{ images?: boolean; onSaved?: () => void }> = ({
  images = false,
  onSaved,
}) => {
  const { data } = useAiSettings();
  return data ? (
    <ServiceForm data={data} images={images} onSaved={onSaved} />
  ) : null;
};

const ServiceForm: FC<{
  data: AiSettings;
  images: boolean;
  onSaved?: () => void;
}> = ({ data, images, onSaved }) => {
  const t = useT();
  const fetch = useFetch();
  const toaster = useToaster();
  const { mutate } = useSWRConfig();
  const providers = data.providers.filter((p) => !images || p.images);
  const current = images ? data.image : data.text;
  const suggested = (id: string) => {
    const found = providers.find((p) => p.id === id);
    return (images ? found?.imageModel : found?.model) || '';
  };
  const [provider, setProvider] = useState(
    current?.provider || providers[0].id
  );
  const [baseUrl, setBaseUrl] = useState(
    current?.provider === 'custom' ? current.baseUrl : ''
  );
  const [key, setKey] = useState('');
  const [model, setModel] = useState(current?.model || suggested(provider));
  // the key and address when the field was left, not every letter of them
  const [entered, setEntered] = useState({ key: '', baseUrl });
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState('');

  const chosen = providers.find((p) => p.id === provider)!;
  // a key that is saved already is used again for the same service
  const known = [current, data.text, data.image].find(
    (p) =>
      p?.provider === provider &&
      (!chosen.needsAddress || p.baseUrl === baseUrl.trim())
  );
  const hasKey = !!key.trim() || !!known?.ending || chosen.needsAddress;
  const ready =
    hasKey && !!model.trim() && (!chosen.needsAddress || !!baseUrl.trim());

  const { data: list, isLoading } = useAiModels(
    (chosen.needsAddress ? entered.baseUrl : entered.key || known?.ending)
      ? { provider, ...entered }
      : null,
    images
  );

  const choose = useCallback(
    (id: string) => {
      setProvider(id);
      setModel(current?.provider === id ? current.model : suggested(id));
      setKey('');
      setEntered({ key: '', baseUrl: baseUrl.trim() });
      setProblem('');
    },
    [current, baseUrl, providers]
  );

  const enter = useCallback(() => {
    setEntered({ key: key.trim(), baseUrl: baseUrl.trim() });
  }, [key, baseUrl]);

  const save = useCallback(async () => {
    setSaving(true);
    setProblem('');
    try {
      const response = await fetch(
        images ? '/ai-settings/images' : '/ai-settings',
        {
          method: 'PUT',
          body: JSON.stringify({ provider, baseUrl, key, model }),
        }
      );
      const answer = await response.json().catch(() => ({}));
      if (!response.ok) {
        setProblem(
          [answer.message].flat()[0] ||
            t('ai_service_not_saved', 'It could not be saved, try again')
        );
        return;
      }
      setKey('');
      toaster.show(
        images
          ? t('ai_images_saved', 'Saved. New images are made with this service')
          : t('ai_service_saved', 'It works. The assistant is ready')
      );
      await Promise.all([
        mutate('/ai-settings', answer, false),
        mutate('/copilot/list'),
      ]);
      onSaved?.();
    } catch {
      setProblem(t('ai_service_not_saved', 'It could not be saved, try again'));
    } finally {
      setSaving(false);
    }
  }, [provider, baseUrl, key, model, images, mutate, onSaved, t]);

  const onEnter = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (ready && !saving) save();
      }
    },
    [ready, saving, save]
  );

  return (
    <div className="flex flex-col gap-[16px]">
      <Select
        label={t('ai_service', 'AI service')}
        name="aiProvider"
        disableForm={true}
        hideErrors={true}
        value={provider}
        onChange={(e) => choose(e.target.value)}
      >
        {providers.map((p) => (
          <option key={p.id} value={p.id}>
            {p.needsAddress
              ? t('ai_service_other', 'Another service (enter its address)')
              : p.label}
          </option>
        ))}
      </Select>
      {chosen.needsAddress && (
        <div className="flex flex-col gap-[6px]">
          <Input
            label={t('ai_service_address', 'Address of the service')}
            name="aiAddress"
            disableForm={true}
            removeError={true}
            value={baseUrl}
            placeholder="https://ai.example.com/v1"
            onChange={(e) => setBaseUrl(e.target.value)}
            onBlur={enter}
            onKeyDown={onEnter}
          />
          <div className="text-[13px] leading-[19px] text-textItemBlur">
            {t(
              'ai_service_address_hint',
              'Most AI services have an "OpenAI-compatible" address in their documentation. It also works with your own server, such as Ollama or LiteLLM.'
            )}
          </div>
        </div>
      )}
      <div className="flex flex-col gap-[6px]">
        <Input
          label={
            chosen.needsAddress
              ? t('ai_service_key_optional', 'API key (if it needs one)')
              : t('ai_service_key', 'API key')
          }
          name="aiKey"
          type="password"
          autoComplete="off"
          disableForm={true}
          removeError={true}
          value={key}
          placeholder={
            known?.ending
              ? t('ai_service_key_kept', 'Saved, ending in {{ending}}', {
                  ending: known.ending,
                })
              : ''
          }
          onChange={(e) => setKey(e.target.value)}
          onBlur={enter}
          onKeyDown={onEnter}
        />
        {!!chosen.keyUrl && (
          <div className="text-[13px] leading-[19px] text-textItemBlur">
            {t('ai_service_get_key', 'Create a key at')}{' '}
            <a
              href={chosen.keyUrl}
              target="_blank"
              rel="noreferrer"
              className={link}
            >
              {chosen.keyUrl.replace('https://', '')}
            </a>
            {'. '}
            {t(
              'ai_service_not_subscription',
              'A chat subscription (such as ChatGPT Plus or Claude Pro) has no API key; the API is paid separately.'
            )}
          </div>
        )}
      </div>
      <div className="flex flex-col gap-[6px]">
        <Input
          label={t('ai_model', 'Model')}
          name="aiModel"
          list={`ai-models-${images}`}
          autoComplete="off"
          disableForm={true}
          removeError={true}
          value={model}
          placeholder={t('ai_model_choose', 'Choose or type a model')}
          onChange={(e) => setModel(e.target.value)}
          onKeyDown={onEnter}
        />
        <datalist id={`ai-models-${images}`}>
          {(list?.models || []).map((p) => (
            <option key={p} value={p} />
          ))}
        </datalist>
        <div className="text-[13px] leading-[19px] text-textItemBlur">
          {isLoading
            ? t('ai_models_loading', 'Loading the models of this key...')
            : list?.problem
            ? list.problem
            : list?.models?.length
            ? t(
                'ai_models_found',
                'Models found: {{count}}. Empty the field to see them all, or type a part of the name.',
                { count: list.models.length }
              )
            : t(
                'ai_models_after_key',
                'The models to choose from are listed once the key is filled in.'
              )}
        </div>
      </div>
      {!!problem && (
        <div
          role="alert"
          className="text-[13px] leading-[19px] text-red-600 dark:text-red-400"
        >
          {problem}
        </div>
      )}
      <Button
        type="button"
        className="self-start mobile:self-stretch"
        loading={saving}
        disabled={!ready}
        onClick={save}
      >
        {t('ai_key_check_save', 'Check and save')}
      </Button>
      <div className="text-[13px] leading-[19px] text-textItemBlur">
        {t(
          'ai_service_privacy',
          'The key is stored encrypted on your server and never shown again. Everyone who uses this server shares it, and the AI service bills your account for the use.'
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
  const [edit, setEdit] = useState<'' | 'text' | 'image'>('');
  const close = useCallback(() => setEdit(''), []);

  const removeFrom = useCallback(
    async (path: string) => {
      const response = await fetch(path, { method: 'DELETE' });
      if (!response.ok) {
        toaster.show(
          t('ai_service_not_removed', 'It could not be removed, try again'),
          'warning'
        );
        return;
      }
      await mutate(await response.json(), false);
      mutateAll('/copilot/list');
    },
    [mutate, mutateAll, t]
  );

  const remove = useCallback(async () => {
    if (
      await deleteDialog(
        t(
          'ai_key_remove_confirm',
          'Remove the key? The AI features stop working, unless the server file has a key too.'
        ),
        t('remove', 'Remove')
      )
    ) {
      await removeFrom('/ai-settings');
    }
  }, [removeFrom, t]);

  const describe = (service: AiService) => {
    const found = data?.providers.find((p) => p.id === service.provider);
    return `${found?.needsAddress ? service.baseUrl : found?.label} · ${
      service.model
    }`;
  };

  return (
    <div className="flex flex-col gap-[16px]">
      <SettingsHeader
        title={t('ai_assistant', 'AI assistant')}
        description={t(
          'ai_assistant_services',
          'The Agent page and the AI text and image buttons use the AI service you choose here: OpenAI, Claude, Gemini, OpenRouter or any other with an API key.'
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
        <>
          <SettingsSection
            title={
              data.configured
                ? t('ai_on', 'The assistant is on')
                : t('ai_off', 'The assistant is off')
            }
            description={
              data.text ? (
                <span className="[overflow-wrap:anywhere]">
                  {describe(data.text)}
                  <br />
                  {data.source === 'server'
                    ? t(
                        'ai_key_of_server',
                        'The key from the server file (OPENAI_API_KEY) ending in {{ending}} is used. A key saved here replaces it.',
                        { ending: data.text.ending }
                      )
                    : !!data.text.ending &&
                      t(
                        'ai_key_in_use',
                        'Your key ending in {{ending}} is used.',
                        { ending: data.text.ending }
                      )}
                </span>
              ) : (
                t(
                  'ai_no_key',
                  'Add a key to turn it on. It takes about five minutes.'
                )
              )
            }
            action={
              data.configured && (
                <>
                  <Button
                    type="button"
                    secondary={true}
                    className={smallButton}
                    onClick={() => setEdit(edit === 'text' ? '' : 'text')}
                  >
                    {t('change', 'Change')}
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
            {(!data.configured || edit === 'text') && (
              <AiServiceForm onSaved={close} />
            )}
          </SettingsSection>
          {data.configured && (
            <SettingsSection
              title={t('ai_images', 'AI images')}
              description={
                data.image ? (
                  <span className="[overflow-wrap:anywhere]">
                    {describe(data.image)}
                  </span>
                ) : (
                  t(
                    'ai_images_none',
                    'The service above does not make images here. Add one that does, for example OpenAI, Gemini or OpenRouter.'
                  )
                )
              }
              action={
                <>
                  <Button
                    type="button"
                    secondary={true}
                    className={smallButton}
                    onClick={() => setEdit(edit === 'image' ? '' : 'image')}
                  >
                    {data.image ? t('change', 'Change') : t('add', 'Add')}
                  </Button>
                  {data.ownImage && (
                    <Button
                      type="button"
                      secondary={true}
                      className={`${smallButton} ${dangerButton}`}
                      onClick={() => removeFrom('/ai-settings/images')}
                    >
                      {t('remove', 'Remove')}
                    </Button>
                  )}
                </>
              }
              bodyClassName="py-[20px]"
            >
              {edit === 'image' && (
                <AiServiceForm images={true} onSaved={close} />
              )}
            </SettingsSection>
          )}
        </>
      )}
    </div>
  );
};
