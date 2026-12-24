'use client';

import React, { FC, ReactNode, useCallback, useState } from 'react';
import clsx from 'clsx';
import useSWR, { useSWRConfig } from 'swr';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { Button } from '@gitroom/react/form/button';
import { Input } from '@gitroom/react/form/input';
import { useToaster } from '@gitroom/react/toaster/toaster';
import { useModals } from '@gitroom/frontend/components/layout/new-modal';
import { useUpdaterAccess } from '@gitroom/frontend/components/settings/updater.component';
import { deleteDialog } from '@gitroom/react/helpers/delete.dialog';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import {
  dangerButton,
  SettingsBadge,
  SettingsHeader,
  SettingsRow,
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
  design: AiService | null;
  ownDesign: boolean;
  image: AiService | null;
  ownImage: boolean;
  providers: {
    id: string;
    label: string;
    keyUrl?: string;
    billingUrl?: string;
    note?: string;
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

export const Step: FC<{ number: number; title: string; children: ReactNode }> = ({
  number,
  title,
  children,
}) => (
  <div className="flex gap-[12px]">
    <div
      aria-hidden="true"
      className="shrink-0 w-[24px] h-[24px] rounded-full bg-boxFocused text-textItemFocused text-[13px] font-[600] flex items-center justify-center"
    >
      {number}
    </div>
    <div className="flex-1 min-w-0 flex flex-col gap-[12px]">
      <div className="text-[14px] leading-[24px] font-[600] text-newTextColor">
        {title}
      </div>
      {children}
    </div>
  </div>
);

// Service and key, step by step, also shown in the Agent page
export const AiServiceForm: FC<{
  images?: boolean;
  designs?: boolean;
  onSaved?: () => void;
}> = ({
  images = false,
  designs = false,
  onSaved,
}) => {
  const { data } = useAiSettings();
  return data ? (
    <ServiceForm
      data={data}
      images={images}
      designs={designs}
      onSaved={onSaved}
    />
  ) : null;
};

const ServiceForm: FC<{
  data: AiSettings;
  images: boolean;
  designs: boolean;
  onSaved?: () => void;
}> = ({ data, images, designs, onSaved }) => {
  const t = useT();
  const fetch = useFetch();
  const toaster = useToaster();
  const { mutate } = useSWRConfig();
  // the ones that do everything with one key first
  const providers = [
    ...data.providers.filter((p) => p.images && !p.needsAddress),
    ...data.providers.filter((p) => !p.images && !images),
    ...data.providers.filter((p) => p.needsAddress),
  ];
  const current = images ? data.image : designs ? data.design : data.text;
  const suggested = (id: string) => {
    const found = providers.find((p) => p.id === id);
    return (images ? found?.imageModel : found?.model) || '';
  };
  const [provider, setProvider] = useState(
    current?.provider ||
      // the pictures with the key that is there already, when it can
      providers.find(
        (p) => images && p.imageModel && p.id === data.text?.provider
      )?.id ||
      providers[0].id
  );
  const [baseUrl, setBaseUrl] = useState(
    current?.provider === 'custom' ? current.baseUrl : ''
  );
  const [key, setKey] = useState('');
  const [model, setModel] = useState(current?.model || suggested(provider));
  // the key and address when the field was left, not every letter of them
  const [entered, setEntered] = useState({ key: '', baseUrl });
  const [saving, setSaving] = useState(false);
  // another model is what this one is for
  const [otherModel, setOtherModel] = useState(designs);
  const [problem, setProblem] = useState('');

  const chosen = providers.find((p) => p.id === provider)!;
  // a key that is saved already is used again for the same service
  const known = [current, data.text, data.design, data.image].find(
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
      setOtherModel(designs);
      setProblem('');
    },
    [current, baseUrl, providers, designs]
  );

  const enter = useCallback(() => {
    setEntered({ key: key.trim(), baseUrl: baseUrl.trim() });
  }, [key, baseUrl]);

  const save = useCallback(async () => {
    setSaving(true);
    setProblem('');
    try {
      const response = await fetch(
        images
          ? '/ai-settings/images'
          : designs
          ? '/ai-settings/designs'
          : '/ai-settings',
        {
          method: 'PUT',
          body: JSON.stringify({ provider, baseUrl, key, model }),
        }
      );
      const answer = await response.json().catch(() => ({}));
      if (!response.ok) {
        // the model can be what is wrong
        setOtherModel(true);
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
          : designs
          ? t('ai_designs_saved', 'Saved. New designs are made with this model')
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
  }, [provider, baseUrl, key, model, images, designs, mutate, onSaved, t]);

  const onEnter = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (ready && !saving) save();
      }
    },
    [ready, saving, save]
  );

  const showModel = otherModel || !suggested(provider);
  const hint = 'text-[13px] leading-[19px] text-textItemBlur';

  return (
    <div className="flex flex-col gap-[24px]">
      <Step number={1} title={t('ai_step_service', 'Choose an AI service')}>
        <div className={hint}>
          {images
            ? t(
                'ai_step_service_images',
                'It is only used for images. Your texts stay with the service you have.'
              )
            : designs
            ? t(
                'ai_step_service_designs',
                'It only writes the designs. Take the best model here and a cheaper one for chat and texts.'
              )
            : t(
                'ai_step_service_hint',
                'Not sure? Take OpenAI. With one key it writes your texts and makes your images.'
              )}
        </div>
        <div
          role="radiogroup"
          aria-label={t('ai_service', 'AI service')}
          className="grid grid-cols-[repeat(auto-fill,minmax(170px,1fr))] gap-[8px]"
        >
          {providers.map((p) => (
            <button
              key={p.id}
              type="button"
              role="radio"
              aria-checked={p.id === provider}
              onClick={() => choose(p.id)}
              className={clsx(
                'flex flex-col gap-[2px] text-start px-[12px] py-[10px] rounded-[10px] border transition-colors outline-none focus-visible:ring-2 focus-visible:ring-btnPrimary',
                p.id === provider
                  ? 'border-btnPrimary bg-boxFocused'
                  : 'border-newBorder hover:bg-boxHover'
              )}
            >
              <span className="text-[14px] leading-[20px] font-[500] text-newTextColor">
                {p.needsAddress
                  ? t('ai_service_another', 'Another service')
                  : p.label}
              </span>
              {!images && !designs && (
                <span className="text-[12px] leading-[16px] text-textItemBlur">
                  {p.needsAddress
                    ? t('ai_makes_custom', 'Enter its address')
                    : p.images
                    ? t('ai_makes_both', 'Texts and images')
                    : t('ai_makes_texts', 'Only texts')}
                </span>
              )}
            </button>
          ))}
        </div>
        {!images && !designs && !chosen.images && (
          <div className={hint}>
            {t(
              'ai_only_texts_hint',
              '{{service}} makes no images here. You can add another service just for images afterwards.',
              { service: chosen.label }
            )}
          </div>
        )}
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
            <div className={hint}>
              {t(
                'ai_service_address_hint',
                'Most AI services have an "OpenAI-compatible" address in their documentation. It also works with your own server, such as Ollama or LiteLLM.'
              )}
            </div>
          </div>
        )}
      </Step>
      <Step
        number={2}
        title={
          known?.ending
            ? t('ai_step_key_saved', 'Your key is saved')
            : t('ai_step_key', 'Get a key and paste it here')
        }
      >
        {!known?.ending && !!chosen.keyUrl && (
          <ol className={clsx(hint, 'list-decimal ps-[18px] flex flex-col gap-[4px]')}>
            <li>
              {t('ai_guide_open', 'Open')}{' '}
              <a
                href={chosen.keyUrl}
                target="_blank"
                rel="noreferrer"
                className={link}
              >
                {chosen.keyUrl.replace('https://', '')}
              </a>{' '}
              {t('ai_guide_sign_in', 'and sign in, or create an account.')}
            </li>
            <li>
              {chosen.billingUrl ? (
                <>
                  {t('ai_guide_credit', 'Add some credit under')}{' '}
                  <a
                    href={chosen.billingUrl}
                    target="_blank"
                    rel="noreferrer"
                    className={link}
                  >
                    {t('ai_guide_billing', 'Billing')}
                  </a>
                  {'. '}
                </>
              ) : (
                <>
                  {t(
                    'ai_guide_credit_there',
                    'Check that the account has credit or billing turned on.'
                  )}{' '}
                </>
              )}
              {t(
                'ai_guide_subscription',
                'A chat subscription, such as ChatGPT Plus or Claude Pro, does not count: this is paid separately.'
              )}
            </li>
            <li>
              {t(
                'ai_guide_create',
                'Create a new key, copy it and paste it below.'
              )}
            </li>
          </ol>
        )}
        {!!chosen.note && (images || !known?.ending) && (
          <div className={hint}>{chosen.note}</div>
        )}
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
              ? t(
                  'ai_service_key_keep',
                  'Ends in {{ending}}. Leave empty to keep it',
                  { ending: known.ending }
                )
              : t('ai_service_key_paste', 'Paste the key')
          }
          onChange={(e) => setKey(e.target.value)}
          onBlur={enter}
          onKeyDown={onEnter}
        />
      </Step>
      <Step number={3} title={t('ai_step_save', 'Check and save')}>
        {showModel ? (
          <div className="flex flex-col gap-[6px]">
            <Input
              label={t('ai_model', 'Model')}
              name="aiModel"
              list={`ai-models-${images}-${designs}`}
              autoComplete="off"
              disableForm={true}
              removeError={true}
              value={model}
              placeholder={t('ai_model_choose', 'Choose or type a model')}
              onChange={(e) => setModel(e.target.value)}
              onKeyDown={onEnter}
            />
            <datalist id={`ai-models-${images}-${designs}`}>
              {(list?.models || []).map((p) => (
                <option key={p} value={p} />
              ))}
            </datalist>
            <div className={hint}>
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
        ) : (
          <div className={clsx(hint, '[overflow-wrap:anywhere]')}>
            {t('ai_model', 'Model')}: {model}{' '}
            <button
              type="button"
              className={link}
              onClick={() => setOtherModel(true)}
            >
              {t('ai_model_other', 'Use another model')}
            </button>
          </div>
        )}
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
        <div className={hint}>
          {t(
            'ai_service_privacy_short',
            'The key is stored encrypted and never shown again. Everyone on this server shares it, and the AI service bills your account.'
          )}
        </div>
      </Step>
    </div>
  );
};

// Where an image is asked for and no service makes them
export const ImagesSetup: FC<{ configured?: boolean; onSaved?: () => void }> = ({
  configured,
  onSaved,
}) => {
  const t = useT();
  const { data: access, isLoading } = useUpdaterAccess();

  if (isLoading) {
    return <div className="text-textItemBlur">{t('loading', 'Loading')}</div>;
  }

  return (
    <div className="flex flex-col gap-[20px] max-w-[620px]">
      <div className="text-[14px] leading-[21px] text-textItemBlur">
        {!access?.allowed
          ? t(
              'ai_images_ask_admin',
              'Images are not set up yet. Ask the person who manages this server to set them up in Settings → AI assistant.'
            )
          : configured
          ? t(
              'ai_images_setup_text',
              'The AI service you use only writes. Add one that makes images, you only do this once.'
            )
          : t(
              'agent_needs_service',
              'It needs an AI service to answer: OpenAI, Claude, Gemini, OpenRouter or another one. You only do this once.'
            )}
      </div>
      {!!access?.allowed && (
        <AiServiceForm
          key={String(configured)}
          images={configured}
          onSaved={onSaved}
        />
      )}
    </div>
  );
};

export const useImagesSetup = () => {
  const t = useT();
  const modals = useModals();
  return useCallback(() => {
    modals.openModal({
      title: t('ai_set_up_images', 'Set up images'),
      children: (close) => <ImagesSetup configured={true} onSaved={close} />,
    });
  }, [t]);
};

// A real picture: only that shows that the account may make them
const TestImage: FC = () => {
  const t = useT();
  const fetch = useFetch();
  const [loading, setLoading] = useState(false);
  const [image, setImage] = useState('');
  const [problem, setProblem] = useState('');
  const test = useCallback(async () => {
    const failed = t('image_not_made', 'The image could not be made, try again');
    setLoading(true);
    setImage('');
    setProblem('');
    try {
      const response = await fetch('/ai-settings/images/test', {
        method: 'POST',
      });
      const answer = await response.json().catch(() => ({}));
      if (response.ok && answer.image) {
        setImage(answer.image);
      } else {
        setProblem(answer.message || failed);
      }
    } catch {
      setProblem(failed);
    }
    setLoading(false);
  }, [t]);

  return (
    <div className="flex flex-col items-start gap-[10px] py-[16px]">
      <Button
        type="button"
        secondary={true}
        className={smallButton}
        loading={loading}
        onClick={test}
      >
        {t('ai_test_image', 'Make a test image')}
      </Button>
      <div className="text-[13px] leading-[19px] text-textItemBlur">
        {loading
          ? t('ai_test_image_wait', 'This can take up to a minute.')
          : t(
              'ai_test_image_hint',
              'Shows that images really work. It costs a few cents at your AI service.'
            )}
      </div>
      {!!problem && (
        <div
          role="alert"
          className="text-[13px] leading-[19px] text-red-600 dark:text-red-400"
        >
          {problem}
        </div>
      )}
      {!!image && (
        <div role="status" className="flex flex-col gap-[8px]">
          <div className="text-[13px] font-[500] text-emerald-700 dark:text-emerald-400">
            {t('ai_test_image_done', 'It works. This image was just made:')}
          </div>
          <img
            src={`data:image/png;base64,${image}`}
            alt={t('ai_test_image_alt', 'Test image')}
            className="w-[200px] h-[200px] object-cover rounded-[10px] border border-newBorder"
          />
        </div>
      )}
    </div>
  );
};

export const AiSettingsComponent: FC = () => {
  const t = useT();
  const fetch = useFetch();
  const toaster = useToaster();
  const { mutate: mutateAll } = useSWRConfig();
  const { data, error, mutate } = useAiSettings();
  const [edit, setEdit] = useState<'' | 'text' | 'design' | 'image'>('');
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
        help={{ guide: 'settings', topic: 'ai-service' }}
        description={t(
          'ai_assistant_once',
          'Set up once, for the Agent page and the AI buttons in your posts.'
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
      ) : !data.text ? (
        <SettingsSection
          title={t('ai_set_up', 'Set up the AI assistant')}
          description={t(
            'ai_set_up_hint',
            'Three steps, about five minutes. You need an account at an AI service.'
          )}
          bodyClassName="py-[20px]"
        >
          <AiServiceForm />
        </SettingsSection>
      ) : (
        <SettingsSection>
          <SettingsRow
            label={
              <span className="flex flex-wrap items-center gap-[8px]">
                {t('ai_texts', 'Chat and texts')}
                <SettingsBadge tone="success">
                  {t('ai_ready', 'Ready')}
                </SettingsBadge>
              </span>
            }
            description={
              <span className="[overflow-wrap:anywhere]">
                {describe(data.text)}
                {data.source === 'server' && (
                  <>
                    <br />
                    {t(
                      'ai_key_of_server',
                      'The key from the server file (OPENAI_API_KEY) ending in {{ending}} is used. A key saved here replaces it.',
                      { ending: data.text.ending }
                    )}
                  </>
                )}
              </span>
            }
          >
            <Button
              type="button"
              secondary={true}
              className={smallButton}
              onClick={() => setEdit(edit === 'text' ? '' : 'text')}
            >
              {edit === 'text' ? t('close', 'Close') : t('change', 'Change')}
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
          </SettingsRow>
          {edit === 'text' && (
            <div className="py-[20px] border-b border-newTableBorder">
              <AiServiceForm onSaved={close} />
            </div>
          )}
          <SettingsRow
            label={t('ai_designs_label', 'Designs')}
            description={
              <span className="[overflow-wrap:anywhere]">
                {data.ownDesign && data.design
                  ? describe(data.design)
                  : t(
                      'ai_designs_same',
                      'Made with the same model as the texts. A strong model makes better designs, while a cheaper one is good enough for chat and texts.'
                    )}
              </span>
            }
          >
            <Button
              type="button"
              secondary={true}
              className={smallButton}
              onClick={() => setEdit(edit === 'design' ? '' : 'design')}
            >
              {edit === 'design'
                ? t('close', 'Close')
                : data.ownDesign
                ? t('change', 'Change')
                : t('ai_designs_other', 'Use another model')}
            </Button>
            {data.ownDesign && (
              <Button
                type="button"
                secondary={true}
                className={`${smallButton} ${dangerButton}`}
                onClick={() => removeFrom('/ai-settings/designs')}
              >
                {t('remove', 'Remove')}
              </Button>
            )}
          </SettingsRow>
          {edit === 'design' && (
            <div className="py-[20px] border-b border-newTableBorder">
              <AiServiceForm designs={true} onSaved={close} />
            </div>
          )}
          <SettingsRow
            label={
              <span className="flex flex-wrap items-center gap-[8px]">
                {t('ai_images_label', 'Images')}
                <SettingsBadge tone={data.image ? 'success' : 'warning'}>
                  {data.image
                    ? t('ai_ready', 'Ready')
                    : t('ai_not_set_up', 'Not set up')}
                </SettingsBadge>
              </span>
            }
            description={
              <span className="[overflow-wrap:anywhere]">
                {data.image ? (
                  <>
                    {describe(data.image)}
                    {!data.ownImage &&
                      data.image.provider === data.text.provider && (
                        <>
                          <br />
                          {t(
                            'ai_images_same_key',
                            'Made with the same key, there is nothing else to set up.'
                          )}
                        </>
                      )}
                  </>
                ) : (
                  t(
                    'ai_images_missing',
                    'The service above only writes. To make images too, add a second one that is used just for them. Without it everything else keeps working.'
                  )
                )}
              </span>
            }
          >
            <Button
              type="button"
              secondary={!!data.image}
              className={smallButton}
              onClick={() => setEdit(edit === 'image' ? '' : 'image')}
            >
              {edit === 'image'
                ? t('close', 'Close')
                : data.image
                ? t('change', 'Change')
                : t('ai_set_up_images', 'Set up images')}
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
          </SettingsRow>
          {edit === 'image' ? (
            <div className="py-[20px]">
              <AiServiceForm images={true} onSaved={close} />
            </div>
          ) : (
            !!data.image && (
              <TestImage key={`${data.image.provider}-${data.image.model}`} />
            )
          )}
        </SettingsSection>
      )}
    </div>
  );
};
