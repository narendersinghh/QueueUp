'use client';

import React, { FC, useCallback, useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { escape } from 'lodash';
import { useSWRConfig } from 'swr';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { Button } from '@gitroom/react/form/button';
import { useToaster } from '@gitroom/react/toaster/toaster';
import { Select } from '@gitroom/react/form/select';
import { deleteDialog } from '@gitroom/react/helpers/delete.dialog';
import { useModals } from '@gitroom/frontend/components/layout/new-modal';
import { useUser } from '@gitroom/frontend/components/layout/user.context';
import {
  fromUtc,
  newDayjs,
} from '@gitroom/frontend/components/layout/set.timezone';
import Loading from '@gitroom/frontend/components/layout/loading';
import { useIntegrationList } from '@gitroom/frontend/components/launches/helpers/use.integration.list';
import { AddEditModal } from '@gitroom/frontend/components/new-launch/add.edit.modal.client';
import { ImagesSetup } from '@gitroom/frontend/components/settings/ai.settings.component';
import { CaptionLimits } from '@gitroom/frontend/components/creatives/creative.caption';
import { CreativeUploader } from '@gitroom/frontend/components/creatives/creative.uploader';
import {
  Choice,
  DesignTexts,
  SaveLayout,
} from '@gitroom/frontend/components/creatives/creative.design';
import {
  ClientField,
  Field,
  invalid,
  textArea,
  useClientChannels,
  useCreativeForms,
  useFormErrors,
} from '@gitroom/frontend/components/creatives/creative.form';
import { CreativeIcon } from '@gitroom/frontend/components/creatives/creatives.ui';
import {
  CreativeChannel,
  CreativeDesign,
  CreativeMedia,
  DesignText,
  useCreativeAction,
  useCreativeDesign,
  useDesignLayouts,
  useDesignSetup,
} from '@gitroom/frontend/components/creatives/use.creatives';

type ContentType = 'single' | 'carousel' | 'text';
type Size = 'square' | 'portrait' | 'story';

interface Caption {
  channels: string[];
  max: number;
  text: string;
}

const DRAFT_KEY = 'queueup-new-content';
const EMPTY = {
  step: 1,
  client: '',
  channels: [] as string[],
  type: 'single' as ContentType,
  slides: 5,
  size: 'portrait' as Size,
  topic: '',
  photos: [] as CreativeMedia[],
  // a saved layout, or the design that was made for this content
  layout: '',
  look: '',
  // the texts and photos the look was made with
  lookOf: '',
  // the one before, until the changed look is ready
  before: null as null | {
    look: string;
    lookOf: string;
    made: { id: string; of: string }[];
    change: string;
  },
  // the client and channels the texts are for
  written: '',
  captions: [] as Caption[],
  texts: [] as DesignText[][],
  made: [] as { id: string; of: string }[],
};
type Draft = typeof EMPTY;

// a closed window does not lose what was written, every client has one
const readDrafts = (key: string): { last?: string } & Record<string, any> => {
  try {
    return JSON.parse(localStorage.getItem(key) || '{}') || {};
  } catch (err) {
    return {};
  }
};
const writeDrafts = (key: string, drafts: Record<string, any>) => {
  try {
    localStorage.setItem(key, JSON.stringify(drafts));
  } catch (err) {}
};

const Steps: FC<{
  step: number;
  reached: number;
  disabled: boolean;
  labels: string[];
  onStep: (step: number) => void;
}> = ({ step, reached, disabled, labels, onStep }) => (
  <ol className="flex gap-[8px]">
    {labels.map((label, index) => (
      <li key={index} className="flex-1 min-w-0">
        <button
          type="button"
          disabled={disabled || index + 1 > reached}
          aria-current={index + 1 === step ? 'step' : undefined}
          onClick={() => onStep(index + 1)}
          className={clsx(
            'w-full min-h-[44px] border-t-[3px] pt-[8px] text-start text-[13px] leading-[18px] font-[600] truncate outline-none focus-visible:ring-2 focus-visible:ring-btnPrimary disabled:cursor-default',
            index + 1 <= step
              ? 'border-btnPrimary dark:border-newTableTextFocused'
              : 'border-newSep',
            index + 1 <= reached ? 'text-newTextColor' : 'text-textItemBlur'
          )}
        >
          {index + 1}. {label}
        </button>
      </li>
    ))}
  </ol>
);

// The looks a graphic can have: a new one of the AI, or one that was kept
const LayoutPicker: FC<{
  customerId?: string;
  value: string;
  onChange: (id: string) => void;
}> = ({ customerId, value, onChange }) => {
  const t = useT();
  const save = useCreativeAction();
  const { data: layouts, mutate } = useDesignLayouts(customerId);

  // one of another client, or one that was deleted
  useEffect(() => {
    if (layouts && value && !layouts.some((p) => p.id === value)) {
      onChange('');
    }
  }, [layouts, value, onChange]);

  const remove = useCallback(
    (id: string, name: string) => async () => {
      if (
        await deleteDialog(
          t(
            'delete_layout_question',
            'Delete the layout "{{name}}"? Graphics made with it stay.',
            { name, interpolation: { escapeValue: false } }
          ),
          t('delete', 'Delete')
        )
      ) {
        await save('DELETE', `/layouts/${id}`);
        mutate();
      }
    },
    [save, mutate, t]
  );

  const card = (selected: boolean) =>
    clsx(
      'w-full h-[132px] rounded-[10px] border-[2px] overflow-hidden flex flex-col items-center justify-center gap-[8px] text-center text-[13px] leading-[17px] font-[600] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-btnPrimary',
      selected
        ? 'border-btnPrimary dark:border-newTableTextFocused bg-boxFocused text-textItemFocused'
        : 'border-btnBorder bg-btnSimple text-newTextColor hover:bg-btnHover'
    );
  return (
    <Field
      label={t('content_look', 'What should it look like?')}
      hint={
        value
          ? t(
              'content_look_layout_hint',
              'QueueUp writes the new words into this layout. That needs no AI design.'
            )
          : layouts?.length
          ? t(
              'content_look_new_hint',
              'The AI makes one new design. A saved layout costs nothing.'
            )
          : t(
              'content_look_first_hint',
              'The AI makes one new design. Save it as a layout afterwards, then the next graphics need no AI design.'
            )
      }
    >
      <div
        role="radiogroup"
        aria-label={t('content_look', 'What should it look like?')}
        className="grid grid-cols-[repeat(auto-fill,minmax(112px,1fr))] gap-[10px]"
      >
        <button
          type="button"
          role="radio"
          aria-checked={!value}
          onClick={() => onChange('')}
          className={card(!value)}
        >
          <CreativeIcon name="sparkle" size={22} />
          {t('content_new_look', 'New look')}
        </button>
        {layouts?.map((layout) => (
          <div key={layout.id} className="relative min-w-0">
            <button
              type="button"
              role="radio"
              aria-checked={value === layout.id}
              title={layout.name}
              onClick={() => onChange(layout.id)}
              className={card(value === layout.id)}
            >
              <img
                src={layout.path}
                alt=""
                className="w-full flex-1 min-h-0 object-cover object-top"
              />
              <span className="w-full px-[8px] pb-[8px] truncate">
                {layout.name}
              </span>
            </button>
            {layout.canDelete && (
              <button
                type="button"
                aria-label={t('delete_layout', 'Delete the layout {{name}}', {
                  name: layout.name,
                  interpolation: { escapeValue: false },
                })}
                onClick={remove(layout.id, layout.name)}
                className="absolute top-[6px] end-[6px] w-[28px] h-[28px] rounded-[8px] bg-black/60 text-white flex items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <CreativeIcon name="close" size={14} />
              </button>
            )}
          </div>
        ))}
      </div>
    </Field>
  );
};

const Slide: FC<{
  id?: string;
  label: string;
  ratio: string;
  busy: boolean;
  onReady: (id: string) => void;
  onRetry: () => void;
}> = ({ id, label, ratio, busy, onReady, onRetry }) => {
  const t = useT();
  const { data, error } = useCreativeDesign(id || '');
  // it failed, was deleted, or was never started
  const failed = data ? data.status === 'failed' : !!error || (!id && !busy);
  useEffect(() => {
    if (id && data?.status === 'ready') {
      onReady(id);
    }
  }, [id, data?.status, onReady]);
  return (
    <figure className="flex flex-col gap-[6px] min-w-0">
      <div
        aria-live="polite"
        style={{
          aspectRatio: data ? `${data.width} / ${data.height}` : ratio,
        }}
        className="w-full rounded-[10px] border border-newBorder bg-newBgLineColor overflow-hidden flex items-center justify-center text-center text-[13px] leading-[18px] text-textItemBlur"
      >
        {data?.path ? (
          <a
            href={data.path}
            target="_blank"
            rel="noreferrer"
            className="w-full h-full"
          >
            <img
              src={data.path}
              alt={data.prompt.slice(0, 200)}
              className="w-full h-full object-contain"
            />
          </a>
        ) : failed ? (
          <div className="p-[12px] flex flex-col items-center gap-[10px]">
            {data?.error ||
              t('content_slide_missing', 'This graphic was not made')}
            <Button secondary={true} onClick={onRetry} disabled={busy}>
              {t('try_again', 'Try again')}
            </Button>
          </div>
        ) : (
          <span aria-label={t('design_working', 'Making your design…')}>
            <Loading width={24} height={24} color="var(--new-textItemBlur)" />
          </span>
        )}
      </div>
      <figcaption className="text-[12px] text-textItemBlur">{label}</figcaption>
    </figure>
  );
};

// Client and topic, then the texts, then the graphics. The AI writes once and
// designs once, everything else is done without it
const NewContent: FC<{
  client?: string;
  draftKey: string;
  onClient: (client: string) => void;
  close: () => void;
}> = ({ client: initialClient, draftKey, onClient, close }) => {
  const t = useT();
  const user = useUser();
  const fetch = useFetch();
  const modals = useModals();
  const toaster = useToaster();
  const save = useCreativeAction();
  const forms = useCreativeForms();
  const { mutate } = useSWRConfig();
  const { data: setup, mutate: reloadSetup } = useDesignSetup();
  const { data: integrations } = useIntegrationList();
  const [draft, setDraft] = useState<Draft>(() => {
    const drafts = readDrafts(draftKey);
    const client = initialClient || drafts.last || '';
    return { ...EMPTY, ...drafts[client], client };
  });
  const [busy, setBusy] = useState<
    '' | 'write' | 'make' | 'look' | 'schedule' | 'review'
  >('');
  const [uploading, setUploading] = useState(false);
  const [change, setChange] = useState('');
  const [ready, setReady] = useState<string[]>([]);
  const clients = useClientChannels(draft.client, draft.channels);
  const { data: look, error: lookLost } = useCreativeDesign(
    draft.look || draft.layout
  );
  const openClient = useRef(draft.client);

  const { step, type, topic, layout, captions, texts, made, photos } = draft;
  const count = type === 'text' ? 0 : type === 'single' ? 1 : draft.slides;
  const set = useCallback(
    (data: Partial<Draft>) => setDraft((current) => ({ ...current, ...data })),
    []
  );
  // what was written does not fit anymore
  const choose = useCallback(
    (data: Partial<Draft>) =>
      set({
        ...data,
        captions: [],
        texts: [],
        made: [],
        look: '',
        before: null,
      }),
    [set]
  );

  const chosen = `${clients.client}:${clients.channelIds.join()}`;
  useEffect(() => {
    if (clients.loading) {
      return;
    }
    const drafts = readDrafts(draftKey);
    const { client } = clients;
    // what is there for this client goes on, it is not replaced
    if (client !== openClient.current) {
      openClient.current = client;
      if (drafts[client]?.written?.startsWith(`${client}:`)) {
        onClient(client);
        return;
      }
    }
    writeDrafts(draftKey, {
      ...drafts,
      last: client,
      [client]: { ...draft, channels: clients.channelIds },
    });
  }, [draft, chosen, clients.loading, draftKey, onClient]);

  const { form, errors, check } = useFormErrors({
    ...clients.errors,
    topic: !topic.trim() && t('content_topic_missing', 'Say what it is about'),
  });

  // every step starts at its top
  useEffect(() => {
    form.current?.scrollIntoView({ block: 'end' });
    form.current?.firstElementChild?.scrollIntoView({ block: 'center' });
  }, [step]);

  const onReady = useCallback(
    (id: string) =>
      setReady((current) =>
        current.includes(id) ? current : [...current, id]
      ),
    []
  );

  const start = useCallback(
    (withAi: boolean) => async () => {
      if (!check()) {
        return;
      }
      if (!withAi) {
        const fields = (
          layout
            ? (look?.texts || []).filter((p) => p.name !== 'number')
            : [
                { name: 'headline', text: '' },
                { name: 'text', text: '' },
              ]
        ).map(({ name, text }) => ({
          name,
          text: /^contact/.test(name) ? text : '',
        }));
        set({
          step: 2,
          written: chosen,
          before: null,
          look: '',
          made: [],
          captions: [{ channels: clients.channelIds, max: 0, text: '' }],
          texts: Array.from({ length: count }, () => fields),
        });
        return;
      }
      setBusy('write');
      const content = await save<{
        captions: Caption[];
        slides: DesignText[][];
      }>('POST', '/content', {
        topic: topic.trim(),
        type,
        ...(type === 'carousel' ? { slides: count } : {}),
        ...(clients.customerId ? { customerId: clients.customerId } : {}),
        ...(layout && type !== 'text' ? { layoutId: layout } : {}),
        channels: clients.channelIds,
      });
      setBusy('');
      if (content) {
        set({
          step: 2,
          written: chosen,
          before: null,
          look: '',
          made: [],
          captions: content.captions,
          texts: content.slides,
        });
      }
    },
    [check, chosen, layout, look, clients, count, type, topic, save, set]
  );

  // the photos of a slide, a carousel shows one on each
  const photosOf = useCallback(
    (index: number) =>
      type === 'carousel' && photos.length
        ? [photos[index % photos.length].id]
        : photos.map((p) => p.id),
    [photos, type]
  );

  // every slide in this design, without AI. What did not change is kept
  const fill = useCallback(
    async (base: CreativeDesign, keep = made) => {
      setBusy('make');
      const number = base.texts.find((p) => p.name === 'number');
      const list = [...keep];
      for (let index = 0; index < count; index++) {
        const photo = photosOf(index);
        const slide = [
          ...texts[index],
          ...(number
            ? [
                {
                  name: 'number',
                  text:
                    count > 1
                      ? number.text
                          .replace(/\d+(?=\D+\d+)|\d+$/, String(index + 1))
                          .replace(/(\d+\D+)\d+/, `$1${count}`)
                      : '',
                },
              ]
            : []),
        ];
        const of = JSON.stringify([base.id, slide, photo]);
        if (list[index]?.of === of) {
          continue;
        }
        // the look is the first slide already
        if (
          !index &&
          base.id === draft.look &&
          draft.lookOf === JSON.stringify([texts[0], photo])
        ) {
          list[0] = { id: base.id, of };
        } else {
          const design = await save<CreativeDesign>('POST', '/designs', {
            designId: base.id,
            texts: slide,
            ...(photo.length ? { mediaIds: photo } : {}),
          });
          if (!design) {
            break;
          }
          list[index] = { id: design.id, of };
        }
        set({ made: [...list] });
      }
      setBusy('');
    },
    [made, texts, photosOf, count, draft.look, draft.lookOf, save, set]
  );

  // the look was just made: now the other slides
  const [waiting, setWaiting] = useState(step === 3 && made.length < count);
  useEffect(() => {
    if (!waiting || busy) {
      return;
    }
    if (look?.status === 'ready') {
      setWaiting(false);
      set({ before: null });
      fill(look);
    }
    if (lookLost && !look) {
      setWaiting(false);
    }
    if (look?.status === 'failed') {
      setWaiting(false);
      if (draft.before) {
        const { change: instruction, ...before } = draft.before;
        setChange(instruction);
        set({ ...before, before: null });
        toaster.show(
          look.error ||
            t('content_change_failed', 'The look could not be changed'),
          'warning'
        );
      }
    }
  }, [waiting, look, lookLost, busy, fill, draft.before, set, toaster, t]);

  const design = useCallback(
    async (instruction?: string) => {
      setBusy(instruction ? 'look' : 'make');
      // a text only the other slides have needs its place in the look too
      const sent = texts[0].map((p) =>
        p.text.trim()
          ? p
          : {
              ...p,
              text:
                texts
                  .map((slide) => slide.find(({ name }) => name === p.name))
                  .find((other) => other?.text.trim())?.text || '',
            }
      );
      const photo = instruction
        ? draft.look
          ? JSON.parse(draft.lookOf)[1]
          : []
        : photosOf(0);
      const result = await save<CreativeDesign>('POST', '/designs', {
        prompt:
          instruction ||
          [
            topic.trim(),
            ...(count > 1
              ? [
                  `This is slide 1 of a carousel of ${count}. The other slides get their own texts in this same design, so it has to work for all of them. Show the number of the slide small, as 1/${count}.`,
                ]
              : []),
          ].join('\n\n'),
        texts: sent,
        ...(instruction
          ? { designId: draft.look || layout }
          : {
              size: draft.size,
              ...(clients.customerId ? { customerId: clients.customerId } : {}),
              ...(photo.length ? { mediaIds: photo } : {}),
            }),
      });
      setBusy('');
      if (!result) {
        return;
      }
      setChange('');
      set({
        step: 3,
        look: result.id,
        lookOf: JSON.stringify([sent, photo]),
        made: [],
        before: instruction
          ? {
              look: draft.look,
              lookOf: draft.lookOf,
              made,
              change: instruction,
            }
          : null,
      });
      setWaiting(true);
    },
    [
      topic,
      count,
      texts,
      made,
      photosOf,
      layout,
      draft.look,
      draft.lookOf,
      draft.size,
      clients,
      save,
      set,
    ]
  );

  const makeGraphics = useCallback(async () => {
    // a look without a place for a photo can not get one, and the other way
    const sameKind =
      !draft.look || !!JSON.parse(draft.lookOf)[1].length === !!photos.length;
    if ((!draft.look && !layout) || look?.status === 'failed' || !sameKind) {
      await design();
      return;
    }
    set({ step: 3 });
    if (look?.status === 'ready') {
      await fill(look);
      return;
    }
    setWaiting(true);
  }, [look, layout, photos, draft.look, draft.lookOf, fill, design, set]);

  const finished = useCallback(() => {
    const { [clients.client]: done, last, ...others } = readDrafts(draftKey);
    writeDrafts(draftKey, others);
    close();
  }, [close, clients.client, draftKey]);

  const allReady =
    made.length >= count &&
    made.slice(0, count).every((p) => p && ready.includes(p.id));

  const channelsOf = useCallback(
    (ids: string[]) =>
      clients.channels.filter((p: CreativeChannel) => ids.includes(p.id)),
    [clients.channels]
  );
  const captionLabel = useCallback(
    (ids: string[]) =>
      t('content_caption_for', 'Caption for {{channels}}', {
        channels: channelsOf(ids)
          .map((p) => p.name)
          .join(', '),
        interpolation: { escapeValue: false },
      }),
    [channelsOf, t]
  );

  const finish = useCallback(
    (review: boolean) => async () => {
      setBusy(review ? 'review' : 'schedule');
      const media: CreativeMedia[] = [];
      for (const { id } of made.slice(0, count)) {
        const saved = await save<CreativeMedia>('POST', `/designs/${id}/save`);
        if (!saved) {
          setBusy('');
          return;
        }
        media.push(saved);
      }
      const main = captions[0]?.text || '';
      if (review) {
        setBusy('');
        forms.submitCreative(finished, clients.client || undefined, media, {
          content: main,
          // a creative has one caption, the reviewer finds the others here
          note: captions
            .slice(1)
            .filter((p) => p.text.trim())
            .map(
              ({ channels, text }) =>
                `${captionLabel(channels)}:\n${text.trim()}`
            )
            .join('\n\n'),
          channels: clients.channelIds,
        });
        return;
      }
      const html = (text: string) =>
        text
          .split('\n')
          .map((line) => `<p>${escape(line)}</p>`)
          .join('');
      const connected = clients.channelIds.filter((id) =>
        integrations?.some((p: any) => p.id === id && !p.disabled)
      );
      const date = await fetch(
        connected.length
          ? `/posts/find-slot/${connected[0]}`
          : '/posts/find-slot'
      )
        .then(async (response) => fromUtc((await response.json()).date))
        // the editor opens without a free slot too, the date can be changed
        .catch(() => newDayjs().add(1, 'hour'));
      setBusy('');
      const open = () =>
        modals.openModal({
          id: 'add-edit-modal',
          closeOnClickOutside: false,
          removeLayout: true,
          closeOnEscape: false,
          withCloseButton: false,
          fullScreen: true,
          classNames: {
            modal: 'w-[100%] max-w-[1400px] text-textColor',
          },
          children: (
            <AddEditModal
              allIntegrations={(integrations || []).map((p: any) => ({ ...p }))}
              integrations={integrations || []}
              selectedChannels={connected}
              customer={clients.customerId}
              onlyValues={[
                {
                  content: html(main),
                  image: media.map(({ id, path }) => ({ id, path })),
                },
              ]}
              channelTexts={captions
                .slice(1)
                .flatMap(({ channels, text }) =>
                  channels.map((channel) => ({ channel, content: html(text) }))
                )}
              reopenModal={open}
              mutate={() =>
                mutate(
                  (key) => typeof key === 'string' && key.startsWith('/posts')
                )
              }
              onSaved={finished}
              date={date}
            />
          ),
          size: '80%',
          title: ``,
        });
      open();
    },
    [
      made,
      count,
      captions,
      captionLabel,
      clients,
      integrations,
      save,
      forms,
      finished,
      modals,
    ]
  );

  if (!setup || clients.loading) {
    return <Loading height={24} width={24} color="var(--new-textItemBlur)" />;
  }
  if (!setup.configured) {
    return <ImagesSetup configured={false} onSaved={() => reloadSetup()} />;
  }

  // the channels were changed after the texts were written for them
  const reached =
    draft.written !== chosen || !captions.length
      ? 1
      : type === 'text' || !(draft.look || made.length)
      ? 2
      : 3;
  const slideLabel = (index: number) =>
    count > 1
      ? t('content_slide_number', 'Slide {{number}}', { number: index + 1 })
      : t('content_graphic', 'Graphic');
  const actions = (
    <>
      <Button
        secondary={!user?.creativeOnly}
        onClick={finish(true)}
        loading={busy === 'review'}
        disabled={!!busy || !allReady}
      >
        {t('send_for_review', 'Send for review')}
      </Button>
      {!user?.creativeOnly && (
        <Button
          onClick={finish(false)}
          loading={busy === 'schedule'}
          disabled={!!busy || !allReady || !integrations}
        >
          {t('content_open_editor', 'Check and schedule')}
        </Button>
      )}
    </>
  );
  const footer =
    'flex flex-wrap justify-end gap-[8px] pt-[4px] mobile:flex-col-reverse';

  return (
    <div ref={form} className="flex flex-col gap-[22px] whitespace-normal">
      <Steps
        step={step}
        reached={reached}
        disabled={!!busy}
        // the texts can be other ones than the ones in the graphics
        onStep={(to) =>
          to === 3 && step !== 3 && look?.status !== 'failed'
            ? makeGraphics()
            : set({ step: to })
        }
        labels={[
          t('content_step_choose', 'Choose'),
          t('content_step_texts', 'Texts'),
          ...(type === 'text' ? [] : [t('content_step_graphics', 'Graphics')]),
        ]}
      />
      {step === 1 || reached === 1 ? (
        <fieldset disabled={busy === 'write'} className="contents">
          <ClientField clients={clients} errors={errors} />
          <Field label={t('content_type', 'What do you want to make?')}>
            <Choice<ContentType>
              label={t('content_type', 'What do you want to make?')}
              value={type}
              onChange={(value) => choose({ type: value })}
              options={[
                {
                  value: 'single',
                  label: t('content_single', 'One graphic'),
                  detail: t('content_with_caption', 'with a caption'),
                  disabled: !setup.design,
                },
                {
                  value: 'carousel',
                  label: t('content_carousel', 'Carousel'),
                  detail: t('content_carousel_detail', 'several slides'),
                  disabled: !setup.design,
                },
                {
                  value: 'text',
                  label: t('content_text', 'Only text'),
                  detail: t('content_text_detail', 'just the caption'),
                },
              ]}
            />
          </Field>
          <Field
            label={t('content_topic', 'What is it about?')}
            name="topic"
            error={errors.topic}
            hint={t(
              'content_topic_hint',
              'The brand and the channels of the client are added by QueueUp. Give dates, prices and offers, the AI does not invent them.'
            )}
          >
            <textarea
              aria-label={t('content_topic', 'What is it about?')}
              value={topic}
              maxLength={3000}
              {...invalid('topic', errors.topic)}
              onChange={(e) => set({ topic: e.target.value })}
              placeholder={t(
                'content_topic_example',
                'For example: 5 ways to lower the electricity bill in winter'
              )}
              className={clsx(textArea, 'min-h-[84px]')}
            />
          </Field>
          {type === 'carousel' && (
            <Field label={t('content_slides', 'How many slides?')}>
              <Select
                name="slides"
                label=""
                disableForm={true}
                hideErrors={true}
                aria-label={t('content_slides', 'How many slides?')}
                value={String(draft.slides)}
                onChange={(e: any) =>
                  choose({ slides: Number(e.target.value) })
                }
              >
                {[2, 3, 4, 5, 6, 7, 8, 9, 10].map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          {type !== 'text' && (
            <>
              <LayoutPicker
                customerId={clients.customerId}
                value={layout}
                onChange={(id) => choose({ layout: id })}
              />
              {!layout && (
                <Field label={t('size', 'Size')}>
                  <Choice<Size>
                    label={t('size', 'Size')}
                    value={draft.size}
                    onChange={(size) => choose({ size })}
                    options={[
                      {
                        value: 'portrait',
                        label: t('design_portrait', 'Portrait'),
                        detail: '4:5',
                      },
                      {
                        value: 'square',
                        label: t('design_square', 'Square'),
                        detail: '1:1',
                      },
                      {
                        value: 'story',
                        label: t('design_story', 'Story'),
                        detail: '9:16',
                      },
                    ]}
                  />
                </Field>
              )}
              <Field
                label={t('design_your_images', 'Your images')}
                optional={true}
                hint={
                  layout
                    ? t(
                        'content_photos_layout',
                        'They take the place of the photo in the layout.'
                      )
                    : undefined
                }
              >
                <CreativeUploader
                  value={photos}
                  onChange={(list) => set({ photos: list.slice(0, 5) })}
                  onUploading={setUploading}
                  imagesOnly={true}
                />
              </Field>
            </>
          )}
          <div className={footer}>
            <Button
              secondary={true}
              onClick={start(false)}
              disabled={!!busy || uploading || (!!layout && !look)}
            >
              {t('content_write_myself', 'Write it myself')}
            </Button>
            <Button
              onClick={start(true)}
              loading={busy === 'write'}
              disabled={!!busy || uploading}
            >
              {uploading
                ? t('uploading', 'Uploading...')
                : t('content_write', 'Write the texts')}
            </Button>
          </div>
        </fieldset>
      ) : step === 2 ? (
        <fieldset disabled={busy === 'write'} className="contents">
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] mobile:grid-cols-1 gap-[28px]">
            <div
              className={clsx(
                'flex flex-col gap-[18px]',
                !count && 'col-span-2 mobile:col-span-1'
              )}
            >
              {captions.map((caption, index) => (
                <Field
                  key={index}
                  label={
                    captions.length > 1
                      ? captionLabel(caption.channels)
                      : t('caption', 'Caption')
                  }
                >
                  <textarea
                    aria-label={t('caption', 'Caption')}
                    value={caption.text}
                    onChange={(e) =>
                      set({
                        captions: captions.map((p, i) =>
                          i === index ? { ...p, text: e.target.value } : p
                        ),
                      })
                    }
                    className={clsx(
                      textArea,
                      index ? 'min-h-[130px]' : 'min-h-[260px]'
                    )}
                  />
                  <CaptionLimits
                    text={caption.text}
                    channels={channelsOf(caption.channels)}
                  />
                </Field>
              ))}
            </div>
            {!!count && (
              <div className="flex flex-col gap-[18px]">
                {texts.map((slide, index) => (
                  <Field
                    key={index}
                    label={
                      count > 1
                        ? slideLabel(index)
                        : t('content_on_graphic', 'On the graphic')
                    }
                    hint={
                      index === texts.length - 1
                        ? t(
                            'content_mark_hint',
                            'Put *stars* around a word to make it stand out. Empty fields are left out.'
                          )
                        : undefined
                    }
                  >
                    <DesignTexts
                      texts={slide}
                      onChange={(value) =>
                        set({
                          texts: texts.map((p, i) => (i === index ? value : p)),
                        })
                      }
                    />
                  </Field>
                ))}
              </div>
            )}
          </div>
          <div className={footer}>
            <Button
              secondary={true}
              onClick={start(true)}
              loading={busy === 'write'}
              disabled={!!busy || !topic.trim()}
            >
              {t('content_write_again', 'Write again with AI')}
            </Button>
            {count ? (
              <Button
                onClick={makeGraphics}
                loading={busy === 'make'}
                disabled={
                  !!busy ||
                  !texts[0]?.some((p) => p.text.trim()) ||
                  (!!layout && !look)
                }
              >
                {count > 1
                  ? t('content_make_graphics', 'Make the graphics')
                  : t('content_make_graphic', 'Make the graphic')}
              </Button>
            ) : (
              actions
            )}
          </div>
        </fieldset>
      ) : (
        <>
          <div className="text-[13px] leading-[19px] text-textItemBlur">
            {draft.look && look?.status === 'working'
              ? t(
                  'content_making_look',
                  'The AI makes the look now. It can take a minute or two, you can close this window meanwhile.'
                )
              : t(
                  'content_words_free',
                  'Wrong word? Go back to the texts and correct it. That makes only the changed graphics new, without AI.'
                )}
          </div>
          <div
            className={clsx(
              'grid gap-[14px]',
              count > 1
                ? 'grid-cols-[repeat(auto-fill,minmax(140px,1fr))]'
                : 'grid-cols-[minmax(0,360px)] justify-center'
            )}
          >
            {Array.from({ length: count }, (_, index) => (
              <Slide
                key={index}
                id={made[index]?.id || (index ? undefined : draft.look)}
                label={slideLabel(index)}
                ratio={
                  look
                    ? `${look.width} / ${look.height}`
                    : { square: '1 / 1', portrait: '4 / 5', story: '9 / 16' }[
                        draft.size
                      ]
                }
                busy={!!busy || waiting}
                onReady={onReady}
                onRetry={() => {
                  if (look?.status === 'ready') {
                    fill(
                      look,
                      made.map((p, i) => (i === index ? { id: '', of: '' } : p))
                    );
                    return;
                  }
                  design();
                }}
              />
            ))}
          </div>
          {look?.status === 'ready' && !waiting && (
            <Field
              label={t('design_change', 'What should change in the look?')}
              optional={true}
              hint={t(
                'content_change_look_hint',
                'The AI changes one graphic, the others follow it.'
              )}
            >
              <textarea
                aria-label={t(
                  'design_change',
                  'What should change in the look?'
                )}
                value={change}
                maxLength={5000}
                onChange={(e) => setChange(e.target.value)}
                placeholder={t(
                  'content_change_look_example',
                  'For example: a darker background and a bigger headline'
                )}
                className={clsx(textArea, 'min-h-[66px]')}
              />
              {!!change.trim() && (
                <Button
                  secondary={true}
                  className="self-start"
                  onClick={() => design(change.trim())}
                  loading={busy === 'look'}
                  disabled={!!busy}
                >
                  {t('content_change_look', 'Change the look')}
                </Button>
              )}
            </Field>
          )}
          <div className={footer}>
            {allReady && !!draft.look && look && (
              <div className="me-auto mobile:me-0">
                <SaveLayout key={look.id} design={look} />
              </div>
            )}
            {actions}
          </div>
        </>
      )}
    </div>
  );
};

// another client with something started opens that
const ClientContent: FC<{
  client?: string;
  draftKey: string;
  close: () => void;
}> = ({ client: initialClient, draftKey, close }) => {
  const [{ client, opened }, setOpened] = useState({
    client: initialClient,
    opened: 0,
  });
  const onClient = useCallback(
    (id: string) => setOpened((p) => ({ client: id, opened: p.opened + 1 })),
    []
  );
  return (
    <NewContent
      key={opened}
      client={client}
      draftKey={draftKey}
      onClient={onClient}
      close={close}
    />
  );
};

export const useNewContent = () => {
  const t = useT();
  const user = useUser();
  const modals = useModals();
  return useCallback(
    (client?: string) => {
      const id = 'new-content';
      modals.openModal({
        id,
        title: t('new_content', 'New content'),
        size: 900,
        closeOnEscape: true,
        children: () => (
          <ClientContent
            client={client}
            draftKey={`${DRAFT_KEY}-${user?.orgId}-${user?.id}`}
            close={() => modals.closeById(id)}
          />
        ),
      });
    },
    [modals, user?.orgId, user?.id, t]
  );
};
