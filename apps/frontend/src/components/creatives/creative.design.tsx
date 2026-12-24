'use client';

import React, { FC, useCallback, useEffect, useState } from 'react';
import clsx from 'clsx';
import { isEqual } from 'lodash';
import { useSWRConfig } from 'swr';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { Button } from '@gitroom/react/form/button';
import { Select } from '@gitroom/react/form/select';
import { useToaster } from '@gitroom/react/toaster/toaster';
import { useModals } from '@gitroom/frontend/components/layout/new-modal';
import { useUser } from '@gitroom/frontend/components/layout/user.context';
import Loading from '@gitroom/frontend/components/layout/loading';
import { ImagesSetup } from '@gitroom/frontend/components/settings/ai.settings.component';
import { CreativeUploader } from '@gitroom/frontend/components/creatives/creative.uploader';
import {
  EditClient,
  Field,
  textArea,
} from '@gitroom/frontend/components/creatives/creative.form';
import {
  brandLogos,
  CreativeIcon,
} from '@gitroom/frontend/components/creatives/creatives.ui';
import {
  CreativeDesign,
  CreativeMedia,
  DesignText,
  useClientBrand,
  useCreativeAction,
  useCreativeClients,
  useCreativeDesign,
  useDesignSetup,
} from '@gitroom/frontend/components/creatives/use.creatives';

type Size = 'square' | 'portrait' | 'story';
type Method = 'auto' | 'design' | 'picture';

const RECENT_KEY = 'queueup-designs';
const MAX_RECENT = 8;

// a closed window does not lose what was made
const readRecent = (): string[] => {
  try {
    const saved = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
    return Array.isArray(saved) ? saved : [];
  } catch (err) {
    return [];
  }
};

export function Choice<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: string; detail?: string; disabled?: boolean }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="grid grid-cols-3 gap-[8px]"
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={option.value === value}
          disabled={option.disabled}
          onClick={() => onChange(option.value)}
          className={clsx(
            'min-h-[44px] px-[10px] py-[7px] rounded-[10px] border text-[13px] leading-[18px] font-[600] flex flex-col items-center justify-center text-center transition-colors outline-none focus-visible:ring-2 focus-visible:ring-btnPrimary disabled:opacity-50 disabled:pointer-events-none',
            option.value === value
              ? 'border-btnPrimary dark:border-newTableTextFocused bg-boxFocused text-newTableTextFocused'
              : 'border-btnBorder bg-btnSimple text-newTextColor hover:bg-btnHover'
          )}
        >
          {option.label}
          {!!option.detail && (
            <span className="text-[12px] leading-[16px] font-[400] text-textItemBlur">
              {option.detail}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

// the logo, colours and fonts the design gets from the client
const BrandLine: FC<{ client: { id: string; name: string } }> = ({
  client,
}) => {
  const t = useT();
  const user = useUser();
  const modals = useModals();
  const { data: clients } = useCreativeClients();
  const { data: brand } = useClientBrand(client.id);

  const edit = useCallback(() => {
    const id = 'creative-brand';
    modals.openModal({
      id,
      title: client.name,
      size: 640,
      children: () => (
        <EditClient
          client={
            clients?.clients.find((p) => p.id === client.id) || {
              id: client.id,
            }
          }
          close={() => modals.closeById(id)}
        />
      ),
    });
  }, [modals, clients, client]);

  if (!brand) {
    return null;
  }

  const fonts = [brand.headingFont, brand.textFont].filter(
    (font, index, list) => font && list.indexOf(font) === index
  );
  const logos = brandLogos(brand);
  const empty = !logos.length && !brand.colors.length && !fonts.length;
  return (
    <div className="flex items-center flex-wrap gap-x-[10px] gap-y-[6px] text-[13px] leading-[18px] text-textItemBlur">
      {logos.map(({ media, background }, index) => (
        <img
          key={index}
          src={media.path}
          alt={t('logo', 'Logo')}
          className={clsx('h-[26px] max-w-[90px] object-contain', background)}
        />
      ))}
      {!!brand.colors.length && (
        <span className="flex gap-[4px]">
          {brand.colors.map((color, index) => (
            <span
              key={index}
              title={color}
              style={{ backgroundColor: color }}
              className="w-[18px] h-[18px] rounded-full border border-newSep"
            />
          ))}
        </span>
      )}
      {!!fonts.length && <span>{fonts.join(', ')}</span>}
      {empty && t('no_brand_yet', 'No logo, colours or fonts yet.')}
      {!user?.creativeOnly && (
        <button
          type="button"
          onClick={edit}
          className="font-[600] text-newTableTextFocused hover:underline"
        >
          {empty ? t('add_brand', 'Add them') : t('edit', 'Edit')}
        </button>
      )}
    </div>
  );
};

const RecentDesign: FC<{
  id: string;
  selected: boolean;
  onSelect: () => void;
}> = ({ id, selected, onSelect }) => {
  const t = useT();
  const { data } = useCreativeDesign(id);
  if (!data || data.status === 'failed') {
    return null;
  }
  return (
    <button
      type="button"
      aria-label={data.prompt.slice(0, 80)}
      aria-pressed={selected}
      title={data.prompt.slice(0, 200)}
      onClick={onSelect}
      className={clsx(
        'w-[56px] h-[56px] shrink-0 rounded-[8px] overflow-hidden border-[2px] bg-newBgLineColor flex items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-btnPrimary',
        selected
          ? 'border-btnPrimary dark:border-newTableTextFocused'
          : 'border-transparent hover:border-newSep'
      )}
    >
      {data.path ? (
        <img src={data.path} alt="" className="w-full h-full object-cover" />
      ) : (
        <span aria-label={t('design_working', 'Making your design…')}>
          <Loading width={18} height={18} color="var(--new-textItemBlur)" />
        </span>
      )}
    </button>
  );
};

// Kept for the next graphics: they only need new texts then, no AI
export const SaveLayout: FC<{ design: CreativeDesign }> = ({ design }) => {
  const t = useT();
  const toaster = useToaster();
  const { mutate } = useSWRConfig();
  const save = useCreativeAction();
  const [name, setName] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const keep = useCallback(async () => {
    setSaving(true);
    const layout = await save<CreativeDesign>(
      'POST',
      `/designs/${design.id}/layout`,
      { name: name?.trim() }
    );
    setSaving(false);
    if (!layout) {
      return;
    }
    setName(null);
    mutate(
      (key) => typeof key === 'string' && key.startsWith('/creatives/layouts')
    );
    toaster.show(
      t('layout_saved', 'Saved. Choose it for your next graphics, without AI')
    );
  }, [design.id, name, save, mutate, toaster, t]);

  if (!design.texts.length) {
    return null;
  }
  return name === null ? (
    <Button secondary={true} onClick={() => setName('')}>
      {t('save_as_layout', 'Save as layout')}
    </Button>
  ) : (
    <form
      className="flex flex-wrap items-center gap-[8px]"
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim() && !saving) keep();
      }}
    >
      <input
        autoFocus={true}
        value={name}
        maxLength={60}
        aria-label={t('layout_name', 'Name of the layout')}
        placeholder={t('layout_name_example', 'Name, for example Weekly tip')}
        onChange={(e) => setName(e.target.value)}
        className={clsx(textArea, '!h-[44px] !py-0 w-[220px] flex-1')}
      />
      <Button type="submit" loading={saving} disabled={!name.trim()}>
        {t('save', 'Save')}
      </Button>
    </form>
  );
};

// The words of a design, one field each
export const DesignTexts: FC<{
  texts: DesignText[];
  onChange: (texts: DesignText[]) => void;
}> = ({ texts, onChange }) => {
  const t = useT();
  const labels: Record<string, string> = {
    headline: t('design_text_headline', 'Headline'),
    text: t('design_text_text', 'Text'),
    label: t('design_text_label', 'Small line'),
    button: t('design_text_button', 'Button'),
    number: t('design_text_number', 'Number'),
    contact: t('design_text_contact', 'Contact'),
  };
  return (
    <div className="flex flex-col gap-[10px]">
      {texts.map(({ name, text }, index) => {
        const [, word, number] = /^(.*?)( \d+)?$/.exec(name) || [];
        const label = `${
          labels[word] || word.charAt(0).toUpperCase() + word.slice(1)
        }${number || ''}`;
        return (
          <label
            key={name}
            className="flex flex-col gap-[4px] text-[12px] leading-[16px] text-textItemBlur"
          >
            {label}
            <textarea
              value={text}
              rows={text.length > 45 || text.includes('\n') ? 3 : 1}
              maxLength={1000}
              onChange={(e) =>
                onChange(
                  texts.map((p, i) =>
                    i === index ? { ...p, text: e.target.value } : p
                  )
                )
              }
              className={clsx(textArea, '!min-h-[44px]')}
            />
          </label>
        );
      })}
    </div>
  );
};

const DesignPreview: FC<{ design?: CreativeDesign; size: Size }> = ({
  design,
  size,
}) => {
  const t = useT();
  const ratio = design
    ? `${design.width} / ${design.height}`
    : { square: '1 / 1', portrait: '4 / 5', story: '9 / 16' }[size];
  return (
    <div
      aria-live="polite"
      style={{ aspectRatio: ratio }}
      className="mx-auto max-w-full h-[420px] mobile:h-[340px] rounded-[12px] border border-newBorder bg-newBgLineColor overflow-hidden flex items-center justify-center text-center text-[13px] leading-[19px] text-textItemBlur"
    >
      {design?.path ? (
        <a
          href={design.path}
          target="_blank"
          rel="noreferrer"
          className="w-full h-full"
        >
          <img
            src={design.path}
            alt={design.prompt.slice(0, 200)}
            className="w-full h-full object-contain"
          />
        </a>
      ) : design?.status === 'working' ? (
        <div className="p-[20px] flex flex-col items-center gap-[12px]">
          <Loading width={28} height={28} color="var(--new-textItemBlur)" />
          <span className="text-[14px] font-[600] text-newTextColor">
            {t('design_working', 'Making your design…')}
          </span>
          {t(
            'design_working_hint',
            'It can take a minute or two. You can close this window, it stays in your last designs.'
          )}
        </div>
      ) : (
        <div className="p-[20px]">
          {design?.error ||
            t('design_preview_empty', 'Your design will show up here.')}
        </div>
      )}
    </div>
  );
};

// Graphics from a description: a design with the brand of the client, or a
// picture of the image service
export const DesignStudio: FC<{
  client?: string;
  // where the graphic goes when it was opened from a form
  onUse?: (media: CreativeMedia) => void;
  onReview?: (media: CreativeMedia, client?: string) => void;
  close: () => void;
}> = ({ client: initialClient, onUse, onReview, close }) => {
  const t = useT();
  const toaster = useToaster();
  const save = useCreativeAction();
  const { data: setup, mutate: reloadSetup } = useDesignSetup();
  const { data: clients } = useCreativeClients();
  const [client, setClient] = useState(initialClient || '');
  const [prompt, setPrompt] = useState('');
  const [size, setSize] = useState<Size>('square');
  const [picked, setMethod] = useState<Method>('auto');
  const [photos, setPhotos] = useState<CreativeMedia[]>([]);
  const [uploading, setUploading] = useState(false);
  const [change, setChange] = useState('');
  const [words, setWords] = useState<DesignText[] | null>(null);
  const [recent, setRecent] = useState<string[]>([]);
  const [current, setCurrent] = useState('');
  const [busy, setBusy] = useState<
    '' | 'make' | 'change' | 'words' | 'save' | 'review'
  >('');
  const { data: design } = useCreativeDesign(current);

  useEffect(() => setRecent(readRecent()), []);
  useEffect(() => setWords(null), [current]);

  const selected = clients?.clients.find((p) => p.id === client);
  const method: Method = !setup?.design
    ? 'picture'
    : picked === 'picture' && !setup.picture
    ? 'design'
    : picked;

  const make = useCallback(
    async (designId?: string, texts?: DesignText[]) => {
      const text = (designId ? change : prompt).trim();
      if (!text && !texts) {
        toaster.show(
          designId
            ? t('design_say_change', 'Say what should change first')
            : t('design_say_what', 'Say what it should show first'),
          'warning'
        );
        return;
      }
      setBusy(texts ? 'words' : designId ? 'change' : 'make');
      const made = await save<CreativeDesign>('POST', '/designs', {
        ...(texts ? { texts } : { prompt: text }),
        ...(designId
          ? { designId }
          : {
              size,
              method,
              ...(selected ? { customerId: selected.id } : {}),
              ...(method !== 'picture' && photos.length
                ? { mediaIds: photos.map((p) => p.id) }
                : {}),
            }),
      });
      setBusy('');
      if (!made) {
        return;
      }
      const list = [made.id, ...recent].slice(0, MAX_RECENT);
      setRecent(list);
      setCurrent(made.id);
      setChange('');
      try {
        localStorage.setItem(RECENT_KEY, JSON.stringify(list));
      } catch (err) {}
    },
    [change, prompt, size, method, selected, photos, recent, save, toaster, t]
  );

  const keep = useCallback(
    (review: boolean) => async () => {
      if (!design) {
        return;
      }
      setBusy(review ? 'review' : 'save');
      const media = await save<CreativeMedia>(
        'POST',
        `/designs/${design.id}/save`
      );
      setBusy('');
      if (!media) {
        return;
      }
      if (review) {
        close();
        onReview?.(media, design.customerId || undefined);
        return;
      }
      if (onUse) {
        close();
        onUse(media);
        return;
      }
      toaster.show(t('saved_to_media', 'Saved to media'));
    },
    [design, save, close, onUse, onReview, toaster, t]
  );

  if (!setup) {
    return <Loading height={24} width={24} color="var(--new-textItemBlur)" />;
  }

  if (!setup.design && !setup.picture) {
    return (
      <ImagesSetup
        configured={setup.configured}
        onSaved={() => {
          reloadSetup();
        }}
      />
    );
  }

  const working = design?.status === 'working';
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] mobile:grid-cols-1 gap-[28px] whitespace-normal">
      <div className="flex flex-col gap-[18px] min-w-0">
        {!!clients?.clients.length && (
          <Field label={t('client', 'Client')}>
            <Select
              name="client"
              label=""
              disableForm={true}
              hideErrors={true}
              aria-label={t('client', 'Client')}
              value={client}
              onChange={(e: any) => setClient(e.target.value)}
            >
              <option value="">{t('no_client', 'No client')}</option>
              {clients.clients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
            {!!selected && method !== 'picture' && (
              <BrandLine client={selected} />
            )}
          </Field>
        )}
        <Field label={t('design_what', 'What should it show?')}>
          <textarea
            aria-label={t('design_what', 'What should it show?')}
            value={prompt}
            maxLength={5000}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder={
              method === 'picture'
                ? t(
                    'design_what_picture_placeholder',
                    'For example: a sunny terrace with solar panels, a family looking at them'
                  )
                : t(
                    'design_what_placeholder',
                    'For example: Free solar check this Saturday, 9 January, 10 am to 4 pm. Call 98765 43210'
                  )
            }
            className={clsx(textArea, 'min-h-[110px]')}
          />
        </Field>
        <Field
          label={t('design_method', 'How should it be made?')}
          hint={
            !setup.design
              ? t(
                  'design_only_pictures',
                  'This server can only make AI pictures right now.'
                )
              : method === 'picture'
              ? t(
                  'design_method_picture_hint',
                  'A realistic photo or illustration. Texts in it can come out wrong.'
                )
              : method === 'design'
              ? t(
                  'design_method_design_hint',
                  'Sharp texts, shapes, the logo and your own images. No AI photo.'
                )
              : setup.picture
              ? t(
                  'design_method_auto_hint',
                  'A design, with an AI photo in it when that looks better.'
                )
              : t(
                  'design_method_no_pictures',
                  'A design. For AI photos, add an image service in Settings → AI assistant.'
                )
          }
        >
          <Choice<Method>
            label={t('design_method', 'How should it be made?')}
            value={method}
            onChange={setMethod}
            options={[
              {
                value: 'auto',
                label: t('design_method_auto', 'Automatic'),
                disabled: !setup.design,
              },
              {
                value: 'design',
                label: t('design_method_design', 'Design'),
                disabled: !setup.design,
              },
              {
                value: 'picture',
                label: t('design_method_picture', 'AI picture'),
                disabled: !setup.picture,
              },
            ]}
          />
        </Field>
        <Field label={t('size', 'Size')}>
          <Choice<Size>
            label={t('size', 'Size')}
            value={size}
            onChange={setSize}
            options={[
              {
                value: 'square',
                label: t('design_square', 'Square'),
                detail: '1:1',
              },
              {
                value: 'portrait',
                label: t('design_portrait', 'Portrait'),
                detail: '4:5',
              },
              {
                value: 'story',
                label: t('design_story', 'Story'),
                detail: '9:16',
              },
            ]}
          />
        </Field>
        {method !== 'picture' && (
          <Field label={t('design_your_images', 'Your images')} optional={true}>
            <CreativeUploader
              value={photos}
              onChange={(list) => setPhotos(list.slice(0, 5))}
              onUploading={setUploading}
              imagesOnly={true}
            />
          </Field>
        )}
        <div className="flex flex-col gap-[8px]">
          <Button
            onClick={() => make()}
            loading={busy === 'make'}
            disabled={!!busy || uploading}
          >
            {uploading
              ? t('uploading', 'Uploading...')
              : method === 'picture'
              ? t('design_make_picture', 'Make the picture')
              : t('design_make', 'Make the design')}
          </Button>
          <div className="text-[12px] leading-[17px] text-textItemBlur text-center">
            {method !== 'picture' && setup.name
              ? t('design_uses_key', 'Uses your {{name}} API key.', {
                  name: setup.name,
                })
              : t(
                  'design_uses_service',
                  'Uses the AI service in your settings.'
                )}
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-[14px] min-w-0">
        <DesignPreview design={design} size={size} />
        {design?.status === 'ready' && (
          <>
            <div className="flex flex-wrap justify-center gap-[8px]">
              <Button
                secondary={!!onReview}
                onClick={keep(false)}
                loading={busy === 'save'}
                disabled={!!busy}
              >
                {onUse
                  ? t('design_use', 'Use this')
                  : t('save_to_media', 'Save to media')}
              </Button>
              {!!onReview && (
                <Button
                  onClick={keep(true)}
                  loading={busy === 'review'}
                  disabled={!!busy}
                >
                  {t('send_for_review', 'Send for review')}
                </Button>
              )}
              <SaveLayout key={design.id} design={design} />
            </div>
            {!!design.texts.length && (
              <Field
                label={t('design_words', 'Change the words')}
                hint={
                  words &&
                  t('design_words_hint', 'This does not use AI, it is free.')
                }
                action={
                  !words && (
                    <button
                      type="button"
                      onClick={() => setWords(design.texts)}
                      className="text-[13px] font-[600] text-newTableTextFocused hover:underline"
                    >
                      {t('edit', 'Edit')}
                    </button>
                  )
                }
              >
                {!!words && (
                  <>
                    <DesignTexts texts={words} onChange={setWords} />
                    <Button
                      secondary={true}
                      onClick={() => make(design.id, words)}
                      loading={busy === 'words'}
                      disabled={!!busy || isEqual(words, design.texts)}
                    >
                      {t('design_words_update', 'Update the words')}
                    </Button>
                  </>
                )}
              </Field>
            )}
            <Field
              label={t('design_change', 'What should change in the look?')}
            >
              <textarea
                aria-label={t('design_change', 'What should change?')}
                value={change}
                maxLength={5000}
                onChange={(e) => setChange(e.target.value)}
                placeholder={t(
                  'design_change_placeholder',
                  'For example: make the date bigger'
                )}
                className={clsx(textArea, 'min-h-[66px]')}
              />
              <Button
                secondary={true}
                onClick={() => make(design.id)}
                loading={busy === 'change'}
                disabled={!!busy || !change.trim()}
              >
                {t('design_change_it', 'Change it')}
              </Button>
            </Field>
          </>
        )}
        {recent.length > (working || design ? 1 : 0) && (
          <Field label={t('design_recent', 'Your last designs')}>
            <div className="flex gap-[6px] overflow-x-auto pb-[4px]">
              {recent.map((id) => (
                <RecentDesign
                  key={id}
                  id={id}
                  selected={id === current}
                  onSelect={() => setCurrent(id)}
                />
              ))}
            </div>
          </Field>
        )}
      </div>
    </div>
  );
};

export const useDesignStudio = () => {
  const t = useT();
  const modals = useModals();
  return useCallback(
    (props: Omit<Parameters<typeof DesignStudio>[0], 'close'>) => {
      const id = 'design-studio';
      modals.openModal({
        id,
        title: t('design_with_ai', 'Design with AI'),
        size: 960,
        closeOnEscape: true,
        children: () => (
          <DesignStudio {...props} close={() => modals.closeById(id)} />
        ),
      });
    },
    [modals, t]
  );
};

// next to the upload field of a form
export const DesignLink: FC<{
  client?: string;
  onUse: (media: CreativeMedia) => void;
}> = ({ client, onUse }) => {
  const t = useT();
  const openStudio = useDesignStudio();
  return (
    <button
      type="button"
      onClick={() => openStudio({ client, onUse })}
      className="flex items-center gap-[5px] text-[13px] font-[600] text-newTableTextFocused hover:underline"
    >
      <CreativeIcon name="sparkle" size={15} />
      {t('design_with_ai', 'Design with AI')}
    </button>
  );
};
