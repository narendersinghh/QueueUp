'use client';

import React, {
  FC,
  ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import clsx from 'clsx';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { Button } from '@gitroom/react/form/button';
import { Input } from '@gitroom/react/form/input';
import { Select } from '@gitroom/react/form/select';
import { useToaster } from '@gitroom/react/toaster/toaster';
import {
  useModals,
  useUnsavedChanges,
} from '@gitroom/frontend/components/layout/new-modal';
import { useUser } from '@gitroom/frontend/components/layout/user.context';
import {
  fromUtc,
  newDayjs,
} from '@gitroom/frontend/components/layout/set.timezone';
import { CreativeUploader } from '@gitroom/frontend/components/creatives/creative.uploader';
import {
  BrandDraft,
  BrandFields,
} from '@gitroom/frontend/components/creatives/creative.brand';
import {
  DesignLink,
  useDesignStudio,
} from '@gitroom/frontend/components/creatives/creative.design';
import { CaptionLimits } from '@gitroom/frontend/components/creatives/creative.caption';
import {
  ChannelAvatar,
  CreativeIcon,
  PersonAvatar,
} from '@gitroom/frontend/components/creatives/creatives.ui';
import {
  CreativeChannel,
  CreativeDetail,
  CreativeMedia,
  CreativePerson,
  useClientBrand,
  useCreativeAction,
  useCreativeClients,
  useCreativePeople,
  worksForClient,
} from '@gitroom/frontend/components/creatives/use.creatives';

// the channels without a client are offered as their own entry
export const NO_CLIENT = 'none';

export const textArea =
  'px-[12px] py-[10px] bg-newBgColorInner focus-visible:!outline-none border border-btnBorder rounded-[10px] text-[14px] leading-[21px] text-newTextColor placeholder:text-textItemBlur hover:border-newSep focus:!border-btnPrimary focus:ring-[3px] focus:ring-brand-blue/15 dark:focus:ring-brand-blue/30';

const errorBorder = '!border-red-600 dark:!border-red-400';

// what a control with an error needs, `name` is the one of its Field
export const invalid = (name: string, error?: string) => ({
  'aria-invalid': !!error,
  'aria-describedby': error ? `${name}-error` : undefined,
});

// What is still wrong shows after the first try to send it, and goes away the
// moment it is right. `check` puts the cursor on the first one
export const useFormErrors = <T extends string>(
  errors: Partial<Record<T, string | false>>
) => {
  const form = useRef<HTMLDivElement>(null);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    if (tries) {
      form.current
        ?.querySelector<HTMLElement>('[aria-invalid="true"]')
        ?.focus();
    }
  }, [tries]);
  return {
    form,
    errors: (tries ? errors : {}) as Partial<Record<T, string>>,
    check: () => {
      if (!Object.values(errors).some(Boolean)) {
        return true;
      }
      setTries((current) => current + 1);
      return false;
    },
  };
};

export const Field: FC<{
  label: string;
  hint?: ReactNode;
  action?: ReactNode;
  optional?: boolean;
  // with an error, the name connects it to its control
  name?: string;
  error?: string;
  children: ReactNode;
}> = ({ label, hint, action, optional, name, error, children }) => {
  const t = useT();
  return (
    <div className="flex flex-col gap-[6px] min-w-0">
      <div className="flex items-baseline gap-[6px] text-[13px] leading-[18px] font-[600] text-newTextColor">
        {label}
        {optional && (
          <span className="font-[400] text-textItemBlur">
            {t('optional', 'optional')}
          </span>
        )}
        {!!action && <span className="ms-auto">{action}</span>}
      </div>
      {children}
      {!!error && (
        <div
          id={`${name}-error`}
          className="text-[12px] leading-[16px] text-red-600 dark:text-red-400"
        >
          {error}
        </div>
      )}
      {!!hint && <div className="text-[12px] text-textItemBlur">{hint}</div>}
    </div>
  );
};

const FormActions: FC<{
  label: string;
  onSubmit: () => void;
  close: () => void;
  loading: boolean;
  disabled?: boolean;
  children?: ReactNode;
}> = ({ label, onSubmit, close, loading, disabled, children }) => {
  const t = useT();
  return (
    <div className="flex justify-end gap-[8px] pt-[4px] mobile:flex-col-reverse">
      <Button secondary={true} onClick={close}>
        {t('cancel', 'Cancel')}
      </Button>
      {children}
      <Button onClick={onSubmit} loading={loading} disabled={disabled}>
        {label}
      </Button>
    </div>
  );
};

const ChannelPicker: FC<{
  channels: CreativeChannel[];
  value: string[];
  onChange: (ids: string[]) => void;
  error?: string;
}> = ({ channels, value, onChange, error }) => {
  const t = useT();
  const all = channels.every((channel) => value.includes(channel.id));
  return (
    <Field
      label={t('creative_channels', 'Where will it be posted?')}
      name="channels"
      error={error}
      action={
        channels.length > 1 && (
          <button
            type="button"
            onClick={() => onChange(all ? [] : channels.map((p) => p.id))}
            className="text-[13px] font-[600] text-newTableTextFocused hover:underline"
          >
            {all ? t('clear', 'Clear') : t('select_all', 'Select all')}
          </button>
        )
      }
    >
      {channels.length ? (
        <div className="flex flex-wrap gap-[8px]">
          {channels.map((channel) => {
            const selected = value.includes(channel.id);
            return (
              <button
                key={channel.id}
                type="button"
                role="checkbox"
                aria-checked={selected}
                {...invalid('channels', error)}
                onClick={() =>
                  onChange(
                    selected
                      ? value.filter((id) => id !== channel.id)
                      : [...value, channel.id]
                  )
                }
                className={clsx(
                  'h-[44px] ps-[8px] pe-[12px] max-w-full rounded-[10px] border flex items-center gap-[10px] text-[13px] font-[500] transition-colors outline-none focus-visible:ring-2 focus-visible:ring-btnPrimary',
                  selected
                    ? 'border-btnPrimary dark:border-newTableTextFocused bg-boxFocused text-newTableTextFocused'
                    : 'border-btnBorder bg-btnSimple text-newTextColor hover:bg-btnHover',
                  error && errorBorder
                )}
              >
                <ChannelAvatar channel={channel} size={26} />
                <span className="truncate ps-[2px]">{channel.name}</span>
                {selected && <CreativeIcon name="check" size={16} />}
              </button>
            );
          })}
        </div>
      ) : (
        <div className="text-[13px] text-textItemBlur">
          {t(
            'client_has_no_channels',
            'This client has no connected channels yet.'
          )}
        </div>
      )}
    </Field>
  );
};

// the clients this person works for, and the channels of the chosen one
export const useClientChannels = (
  initialClient?: string,
  initialIds?: string[]
) => {
  const { data } = useCreativeClients();
  const t = useT();
  const [chosen, setChosen] = useState(initialClient || '');
  const [channelIds, setChannelIds] = useState<string[]>(initialIds || []);

  const options = useMemo(
    () => [
      ...(data?.clients || []).map(({ id, name }) => ({ id, name })),
      ...(data?.unassigned?.length
        ? [{ id: NO_CLIENT, name: t('no_client', 'No client') }]
        : []),
    ],
    [data, t]
  );
  // nothing to choose with a single client
  const client = chosen || (options.length === 1 ? options[0].id : '');
  const channels = useMemo(
    () =>
      (client === NO_CLIENT
        ? data?.unassigned
        : data?.clients?.find((p) => p.id === client)?.channels) || [],
    [client, data]
  );

  return {
    loading: !data,
    options,
    client,
    channels,
    errors: {
      client: !client && t('choose_a_client', 'Choose a client'),
      channels:
        channels.length > 1 &&
        !channelIds.length &&
        t('choose_at_least_one_channel', 'Choose at least one channel'),
    },
    channelIds:
      // a single channel is always the one
      channels.length === 1 ? [channels[0].id] : channelIds,
    customerId: client && client !== NO_CLIENT ? client : undefined,
    setChannelIds,
    setClient: (id: string) => {
      setChosen(id);
      setChannelIds([]);
    },
  };
};

export const ClientField: FC<{
  clients: ReturnType<typeof useClientChannels>;
  errors: { client?: string; channels?: string };
}> = ({ clients, errors }) => {
  const t = useT();
  return (
    <>
      <Field label={t('client', 'Client')} name="client" error={errors.client}>
        <Select
          name="client"
          label=""
          disableForm={true}
          hideErrors={true}
          aria-label={t('client', 'Client')}
          value={clients.client}
          disabled={clients.loading}
          className={errors.client && errorBorder}
          {...invalid('client', errors.client)}
          onChange={(e: any) => clients.setClient(e.target.value)}
        >
          {!clients.client && (
            <option value="">
              {clients.loading
                ? t('loading', 'Loading')
                : t('choose_a_client', 'Choose a client')}
            </option>
          )}
          {clients.options.map((option) => (
            <option key={option.id} value={option.id}>
              {option.name}
            </option>
          ))}
        </Select>
      </Field>
      {!!clients.client && (
        <ChannelPicker
          channels={clients.channels}
          value={clients.channelIds}
          onChange={clients.setChannelIds}
          error={errors.channels}
        />
      )}
    </>
  );
};

const CaptionField: FC<{
  value: string;
  onChange: (value: string) => void;
  channels: CreativeChannel[];
}> = ({ value, onChange, channels }) => {
  const t = useT();
  return (
    <Field label={t('caption', 'Caption')} optional={true}>
      <textarea
        name="caption"
        aria-label={t('caption', 'Caption')}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={t(
          'caption_placeholder',
          'The text that goes with it, with hashtags'
        )}
        className={clsx(textArea, 'min-h-[110px]')}
      />
      <CaptionLimits text={value} channels={channels} />
    </Field>
  );
};

// a name for the board, when none was typed
const titleFrom = (content: string, client?: string) => {
  const line = content
    .split('\n')
    .map((p) => p.trim())
    .find(Boolean);
  return (line || `${client || ''} ${newDayjs().format('D MMM')}`.trim()).slice(
    0,
    80
  );
};

export const SubmitCreative: FC<{
  client?: string;
  channels?: string[];
  content?: string;
  note?: string;
  media?: CreativeMedia[];
  close: () => void;
  onCreated: (id: string) => void;
}> = ({
  client,
  channels,
  content: written,
  note: added,
  media: files,
  close,
  onCreated,
}) => {
  const t = useT();
  const save = useCreativeAction();
  const toaster = useToaster();
  const clients = useClientChannels(client, channels);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState(written || '');
  const [note, setNote] = useState(added || '');
  const [publishDate, setPublishDate] = useState('');
  const [media, setMedia] = useState<CreativeMedia[]>(files || []);
  const [uploading, setUploading] = useState(false);
  const [loading, setLoading] = useState(false);
  useUnsavedChanges([title, content, note, publishDate, media]);

  const { form, errors, check } = useFormErrors({
    ...clients.errors,
    files:
      !media.length &&
      !content.trim() &&
      t('add_file_or_write_caption', 'Add a file or write a caption'),
  });

  const submit = useCallback(async () => {
    if (!check()) {
      return;
    }
    setLoading(true);
    const created = await save<CreativeDetail>('POST', '', {
      title:
        title.trim() ||
        titleFrom(
          content,
          clients.options.find((p) => p.id === clients.client)?.name
        ),
      ...(clients.customerId ? { customerId: clients.customerId } : {}),
      channelIds: clients.channelIds,
      content,
      media,
      ...(publishDate
        ? { publishDate: newDayjs(publishDate).toDate().toISOString() }
        : {}),
      ...(note.trim() ? { note: note.trim() } : {}),
    });
    setLoading(false);
    if (!created) {
      return;
    }
    toaster.show(t('creative_submitted', 'Submitted for review'));
    close();
    onCreated(created.id);
  }, [
    clients,
    title,
    content,
    note,
    publishDate,
    media,
    check,
    save,
    toaster,
    close,
    onCreated,
    t,
  ]);

  return (
    <div ref={form} className="flex flex-col gap-[18px] whitespace-normal">
      <ClientField clients={clients} errors={errors} />
      <Field
        label={t('files_to_post', 'Images, video or PDF')}
        name="files"
        error={errors.files}
        action={
          <DesignLink
            client={clients.customerId}
            onUse={(file) => setMedia((list) => [...list, file])}
          />
        }
      >
        <CreativeUploader
          value={media}
          onChange={setMedia}
          onUploading={setUploading}
          errorId={errors.files && 'files-error'}
        />
      </Field>
      <CaptionField
        value={content}
        onChange={setContent}
        channels={clients.channels.filter((p) =>
          clients.channelIds.includes(p.id)
        )}
      />
      <div className="grid grid-cols-2 gap-[16px] mobile:grid-cols-1">
        <Field label={t('name', 'Name')} optional={true}>
          <Input
            name="title"
            label=""
            disableForm={true}
            removeError={true}
            maxLength={150}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t(
              'creative_name_placeholder',
              'e.g. Adoption camp post'
            )}
          />
        </Field>
        <Field
          label={t('note_for_reviewer', 'Note for the reviewer')}
          optional={true}
        >
          <Input
            name="note"
            label=""
            disableForm={true}
            removeError={true}
            maxLength={1000}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t(
              'note_for_reviewer_placeholder',
              'Anything they should know'
            )}
          />
        </Field>
        <Field label={t('post_on', 'Post on')} optional={true}>
          <Input
            type="datetime-local"
            name="publishDate"
            label=""
            disableForm={true}
            removeError={true}
            aria-label={t('post_on', 'Post on')}
            className="dark:[color-scheme:dark]"
            value={publishDate}
            onChange={(e) => setPublishDate(e.target.value)}
          />
        </Field>
      </div>
      <FormActions
        label={
          uploading
            ? t('uploading', 'Uploading...')
            : t('submit_for_review', 'Submit for review')
        }
        onSubmit={submit}
        close={close}
        loading={loading}
        disabled={uploading}
      />
    </div>
  );
};

// one person or more, like a designer for the image and a writer for the caption
export const PeoplePicker: FC<{
  people: CreativePerson[];
  value: string[];
  onChange: (ids: string[]) => void;
}> = ({ people, value, onChange }) => {
  const t = useT();
  if (!people.length) {
    return (
      <div className="text-[13px] text-textItemBlur">
        {t(
          'no_creative_team',
          'Invite graphic designers and content creators in Settings → Workspace & team, then assign them here.'
        )}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-[8px]">
      <div className="flex flex-wrap gap-[8px]">
        {people.map((person) => {
          const selected = value.includes(person.id);
          return (
            <button
              key={person.id}
              type="button"
              aria-pressed={selected}
              onClick={() =>
                onChange(
                  selected
                    ? value.filter((p) => p !== person.id)
                    : [...value, person.id]
                )
              }
              className={clsx(
                'flex items-center gap-[8px] ps-[8px] pe-[12px] py-[6px] rounded-[10px] border text-start transition-colors',
                selected
                  ? 'bg-boxFocused border-btnPrimary'
                  : 'border-btnBorder bg-btnSimple hover:bg-btnHover'
              )}
            >
              <PersonAvatar person={person} size={26} />
              <span className="flex flex-col">
                <span className="text-[13px] leading-[17px] font-[600] text-newTextColor">
                  {person.name}
                </span>
                <span className="text-[12px] leading-[15px] text-textItemBlur">
                  {person.teamRoles
                    .map((role) =>
                      role === 'DESIGNER'
                        ? t('graphic_designer', 'Graphic designer')
                        : t('content_creator', 'Content creator')
                    )
                    .join(', ') ||
                    t('social_media_manager', 'Social media manager')}
                </span>
              </span>
            </button>
          );
        })}
      </div>
      {!value.length && (
        <div className="text-[12px] text-textItemBlur">
          {t(
            'nobody_assigned_hint',
            'Choose one or more people. With nobody chosen, anyone can make it.'
          )}
        </div>
      )}
    </div>
  );
};

// A brief for a designer, or the details of an existing creative
export const RequestCreative: FC<{
  creative?: CreativeDetail;
  client?: string;
  close: () => void;
  onCreated?: (id: string) => void;
}> = ({ creative, client, close, onCreated }) => {
  const t = useT();
  const save = useCreativeAction();
  const toaster = useToaster();
  const clients = useClientChannels(
    creative ? creative.client?.id || NO_CLIENT : client,
    creative?.channels?.map((p) => p.id)
  );
  const user = useUser();
  const { data: team } = useCreativePeople();
  const [title, setTitle] = useState(creative?.title || '');
  const [brief, setBrief] = useState(creative?.brief || '');
  const [assignees, setAssignees] = useState<string[]>(
    creative?.assignees.map((p) => p.id) || []
  );
  // the ones who can't make it for this client aren't offered. Whoever is on it
  // already stays, unless it goes to another client
  const people = (team?.people || []).filter((p) =>
    creative?.assignees.some((a) => a.id === p.id) &&
    (creative.client?.id || NO_CLIENT) === clients.client
      ? true
      : (!p.manager || assignees.includes(p.id)) &&
        worksForClient(p, clients.customerId)
  );
  const assigneeIds = assignees.filter(
    (id) =>
      people.some((p) => p.id === id) || !team?.people.some((p) => p.id === id)
  );
  const [dueDate, setDueDate] = useState(
    creative?.dueDate ? fromUtc(creative.dueDate).format('YYYY-MM-DD') : ''
  );
  const [publishDate, setPublishDate] = useState(
    creative?.publishDate
      ? fromUtc(creative.publishDate).format('YYYY-MM-DDTHH:mm')
      : ''
  );
  const [loading, setLoading] = useState(false);
  useUnsavedChanges([title, brief, assignees, dueDate, publishDate]);
  const titleLabel = creative
    ? t('name', 'Name')
    : t('what_do_you_need', 'What do you need?');

  const { form, errors, check } = useFormErrors({
    ...clients.errors,
    title:
      !title.trim() &&
      (creative
        ? t('creative_name_needed', 'Give it a name')
        : t(
            'write_what_you_need',
            'Write what you need, for example: Adoption camp post'
          )),
  });

  const submit = useCallback(async () => {
    if (!check()) {
      return;
    }
    const due = dueDate
      ? newDayjs(`${dueDate}T23:59:00`).toDate().toISOString()
      : undefined;
    setLoading(true);
    const saved = await save<CreativeDetail>(
      creative ? 'PUT' : 'POST',
      creative ? `/${creative.id}` : '',
      {
        title: title.trim(),
        channelIds: clients.channelIds,
        // designers and content creators only change these two
        ...(user?.creativeOnly
          ? {}
          : {
              brief: brief.trim(),
              // an existing one can also lose its client, date and person
              ...(clients.customerId || creative
                ? { customerId: clients.customerId || null }
                : {}),
              ...(due || creative ? { dueDate: due || null } : {}),
              ...(publishDate || creative
                ? {
                    publishDate: publishDate
                      ? newDayjs(publishDate).toDate().toISOString()
                      : null,
                  }
                : {}),
              assigneeIds,
            }),
      }
    );
    setLoading(false);
    if (!saved) {
      return;
    }
    toaster.show(
      creative ? t('saved', 'Saved') : t('creative_requested', 'Request sent')
    );
    close();
    onCreated?.(saved.id);
  }, [
    clients,
    title,
    brief,
    dueDate,
    publishDate,
    assigneeIds,
    creative,
    user,
    check,
    save,
    toaster,
    close,
    onCreated,
    t,
  ]);

  return (
    <div ref={form} className="flex flex-col gap-[18px] whitespace-normal">
      {user?.creativeOnly ? (
        <ChannelPicker
          channels={clients.channels}
          value={clients.channelIds}
          onChange={clients.setChannelIds}
          error={errors.channels}
        />
      ) : (
        <ClientField clients={clients} errors={errors} />
      )}
      <Field label={titleLabel} name="title" error={errors.title}>
        <Input
          name="title"
          label=""
          disableForm={true}
          removeError={true}
          maxLength={150}
          aria-label={titleLabel}
          className={errors.title && errorBorder}
          {...invalid('title', errors.title)}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={t(
            'creative_name_placeholder',
            'e.g. Adoption camp post'
          )}
        />
      </Field>
      {!user?.creativeOnly && (
        <>
          <Field label={t('brief', 'Brief')} optional={true}>
            <textarea
              name="brief"
              aria-label={t('brief', 'Brief')}
              value={brief}
              onChange={(e) => setBrief(e.target.value)}
              placeholder={t(
                'brief_placeholder',
                'What it should show, the text on it, sizes, links to examples'
              )}
              className={clsx(textArea, 'min-h-[110px]')}
            />
          </Field>
          <Field label={t('who_makes_it', 'Who makes it?')}>
            <PeoplePicker
              people={people}
              value={assigneeIds}
              onChange={setAssignees}
            />
          </Field>
          <div className="grid grid-cols-2 gap-[16px] mobile:grid-cols-1">
            <Field label={t('due_date', 'Due date')} optional={true}>
              <Input
                type="date"
                name="dueDate"
                label=""
                disableForm={true}
                removeError={true}
                aria-label={t('due_date', 'Due date')}
                className="dark:[color-scheme:dark]"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </Field>
            <Field label={t('post_on', 'Post on')} optional={true}>
              <Input
                type="datetime-local"
                name="publishDate"
                label=""
                disableForm={true}
                removeError={true}
                aria-label={t('post_on', 'Post on')}
                className="dark:[color-scheme:dark]"
                value={publishDate}
                onChange={(e) => setPublishDate(e.target.value)}
              />
            </Field>
          </div>
        </>
      )}
      <FormActions
        label={creative ? t('save', 'Save') : t('send_request', 'Send request')}
        onSubmit={submit}
        close={close}
        loading={loading}
      />
    </div>
  );
};

const choiceButton = '!h-[36px] mobile:!h-[44px] !px-[14px] !text-[13px]';

const mediaIds = (media: CreativeMedia[]) => media.map((p) => p.id).join();

export const NewVersion: FC<{
  creative: CreativeDetail;
  close: () => void;
  onSaved: () => void;
}> = ({ creative, close, onSaved }) => {
  const t = useT();
  const save = useCreativeAction();
  const toaster = useToaster();
  const user = useUser();
  const [started] = useState({
    content: creative.content || '',
    media: creative.media || [],
  });
  const [content, setContent] = useState(started.content);
  const [media, setMedia] = useState<CreativeMedia[]>(started.media);
  const [note, setNote] = useState('');
  // the change notes this version fixes, they are ticked off with it
  const notes = useMemo(
    () =>
      creative.events.filter(
        (p) => p.type === 'CHANGES_REQUESTED' && !p.resolvedAt
      ),
    []
  );
  const [fixed, setFixed] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [loading, setLoading] = useState(false);
  useUnsavedChanges([content, media, note, fixed]);

  // what happens with the old files next to a new one: both would go out
  const [oldFiles, setOldFiles] = useState<'replaced' | 'kept'>();
  const old = started.media;
  const isOld = (file: CreativeMedia) => old.some((p) => p.id === file.id);
  const askAboutOld =
    !oldFiles &&
    !!old.length &&
    media.some((p) => !isOld(p)) &&
    old.every((p) => media.some((file) => file.id === p.id));
  const replaceOld = () => {
    setOldFiles('replaced');
    setMedia((list) => list.filter((p) => !isOld(p)));
  };
  const keepOld = () => {
    setOldFiles('kept');
    setMedia((list) => [...old, ...list.filter((p) => !isOld(p))]);
  };
  // a single file is nearly always the one that is replaced
  useEffect(() => {
    if (askAboutOld && old.length === 1) {
      replaceOld();
    } else if (oldFiles === 'replaced' && !media.length) {
      // the new one was taken out again
      setOldFiles(undefined);
      setMedia(old);
    }
  }, [askAboutOld, oldFiles, media]);

  const newContent = content !== started.content;
  const newMedia = mediaIds(media) !== mediaIds(started.media);
  const { form, errors, check } = useFormErrors({
    files:
      !media.length && !content.trim()
        ? t('add_file_or_write_caption', 'Add a file or write a caption')
        : !newContent &&
          !newMedia &&
          t(
            'version_change_something',
            'Nothing is new yet. Change a file or the caption'
          ),
    oldFiles:
      askAboutOld &&
      t('choose_replace_or_keep', 'Choose what happens with the old files'),
  });

  // a manager who fixes a typo doesn't have to review it again
  const submit = useCallback(
    async (approve?: boolean) => {
      if (!check()) {
        return;
      }
      setLoading(true);
      const saved = await save<CreativeDetail>(
        'POST',
        `/${creative.id}/versions`,
        {
          // the server keeps the rest of the current version: a designer and a
          // writer who work at the same time don't undo each other
          ...(newContent ? { content } : {}),
          ...(newMedia ? { media } : {}),
          ...(note.trim() ? { note: note.trim() } : {}),
        }
      );
      if (saved) {
        for (const id of fixed) {
          await save('POST', `/${creative.id}/comments/${id}/resolve`);
        }
      }
      const approved =
        saved &&
        approve &&
        // someone else sent a version in the meantime, that needs a look first
        saved.version === creative.version + 1 &&
        (await save('POST', `/${creative.id}/approve`, {
          version: saved.version,
        }));
      setLoading(false);
      if (!saved) {
        return;
      }
      toaster.show(
        approved
          ? t('creative_approved', 'Approved. You can schedule it now')
          : saved.version > creative.version + 1
          ? t(
              'creative_changed_meanwhile',
              'Saved, but someone else changed it too. Look at it before you approve'
            )
          : t('creative_submitted', 'Submitted for review')
      );
      close();
      onSaved();
    },
    [
      creative,
      content,
      media,
      newContent,
      newMedia,
      note,
      fixed,
      check,
      save,
      toaster,
      close,
      onSaved,
      t,
    ]
  );

  return (
    <div ref={form} className="flex flex-col gap-[18px] whitespace-normal">
      {!!notes.length && (
        <div className="rounded-[12px] bg-amber-500/10 border border-amber-500/30 p-[14px] flex flex-col gap-[10px]">
          <div className="text-[13px] font-[600] text-newTextColor">
            {t('tick_what_you_fixed', 'Tick what you fixed')}
          </div>
          {notes.map((p) => (
            <label
              key={p.id}
              className="flex items-start gap-[10px] text-[14px] leading-[20px] text-newTextColor cursor-pointer"
            >
              <input
                type="checkbox"
                checked={fixed.includes(p.id)}
                onChange={() =>
                  setFixed((current) =>
                    current.includes(p.id)
                      ? current.filter((id) => id !== p.id)
                      : [...current, p.id]
                  )
                }
                className="mt-[2px] w-[16px] h-[16px] accent-btnPrimary shrink-0"
              />
              <span className="[overflow-wrap:anywhere]">{p.message}</span>
            </label>
          ))}
        </div>
      )}
      <Field
        action={
          <DesignLink
            client={creative.client?.id}
            onUse={(file) => setMedia((list) => [...list, file])}
          />
        }
        label={t('files_to_post', 'Images, video or PDF')}
        name="files"
        error={errors.files}
      >
        <CreativeUploader
          value={media}
          onChange={setMedia}
          onUploading={setUploading}
          errorId={errors.files && 'files-error'}
          labelOf={(file) =>
            isOld(file)
              ? t('from_version', 'From version {{number}}', {
                  number: creative.version,
                })
              : undefined
          }
        />
        {askAboutOld && old.length > 1 && (
          <div
            role="group"
            aria-label={t(
              'new_file_replaces_old_ones',
              'Does the new file replace the old ones?'
            )}
            className="rounded-[12px] bg-boxFocused px-[14px] py-[12px] flex flex-col gap-[10px]"
          >
            <div className="text-[13px] font-[600] text-newTextColor">
              {t(
                'new_file_replaces_old_ones',
                'Does the new file replace the old ones?'
              )}
            </div>
            <div className="flex flex-wrap gap-[8px]">
              <Button
                secondary={true}
                className={choiceButton}
                onClick={replaceOld}
                {...invalid('old-files', errors.oldFiles)}
              >
                {t('replace_the_old_files', 'Replace the old files')}
              </Button>
              <Button
                secondary={true}
                className={choiceButton}
                onClick={keepOld}
                {...invalid('old-files', errors.oldFiles)}
              >
                {t('keep_all_files', 'Keep all')}
              </Button>
            </div>
            {!!errors.oldFiles && (
              <div
                id="old-files-error"
                className="text-[12px] leading-[16px] text-red-600 dark:text-red-400"
              >
                {errors.oldFiles}
              </div>
            )}
          </div>
        )}
        {oldFiles === 'replaced' && (
          <div
            role="status"
            className="text-[13px] leading-[19px] text-newTextColor"
          >
            {old.length === 1
              ? t('old_file_replaced', 'The old file is replaced.')
              : t('old_files_replaced', 'The old files are replaced.')}{' '}
            <button
              type="button"
              onClick={keepOld}
              className="font-[600] text-newTableTextFocused hover:underline mobile:min-h-[44px]"
            >
              {old.length === 1
                ? t('keep_both_files', 'Keep both')
                : t('keep_all_files', 'Keep all')}
            </button>
          </div>
        )}
      </Field>
      <CaptionField
        value={content}
        onChange={setContent}
        channels={creative.channels}
      />
      <Field
        label={
          creative.version
            ? t('what_did_you_change', 'What did you change?')
            : t('note_for_reviewer', 'Note for the reviewer')
        }
        optional={true}
      >
        <Input
          name="note"
          label=""
          disableForm={true}
          removeError={true}
          maxLength={1000}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder={
            creative.version
              ? t(
                  'what_did_you_change_placeholder',
                  'e.g. Bigger date, new photo'
                )
              : t('note_for_reviewer_placeholder', 'Anything they should know')
          }
        />
      </Field>
      <FormActions
        label={
          uploading
            ? t('uploading', 'Uploading...')
            : t('submit_for_review', 'Submit for review')
        }
        onSubmit={() => submit()}
        close={close}
        loading={loading}
        disabled={uploading}
      >
        {!user?.creativeOnly && (
          <Button
            secondary={true}
            onClick={() => submit(true)}
            disabled={uploading || loading}
          >
            {t('save_and_approve', 'Save and approve')}
          </Button>
        )}
      </FormActions>
    </div>
  );
};

export const EditClient: FC<{
  client: {
    id: string;
    website?: string | null;
    about?: string | null;
    brandNotes?: string | null;
  };
  close: () => void;
}> = ({ client, close }) => {
  const t = useT();
  const save = useCreativeAction();
  const [website, setWebsite] = useState(client.website || '');
  const [about, setAbout] = useState(client.about || '');
  const [brandNotes, setBrandNotes] = useState(client.brandNotes || '');
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const { data: brand } = useClientBrand(client.id);
  // only what was changed here, a removed font also changes the saved ones
  const [draft, setDraft] = useState<Partial<BrandDraft>>({});
  useUnsavedChanges([website, about, brandNotes, draft]);

  const submit = useCallback(async () => {
    setLoading(true);
    const saved = await save('PUT', `/clients/${client.id}`, {
      website: website.trim(),
      about: about.trim(),
      brandNotes: brandNotes.trim(),
    });
    const { logo, logoDark, colors, headingFont, textFont } = {
      ...brand,
      ...draft,
    };
    const branded =
      saved &&
      (!Object.keys(draft).length ||
        (await save('PUT', `/clients/${client.id}/brand`, {
          logoId: logo?.id || null,
          logoDarkId: logoDark?.id || null,
          colors: colors || [],
          headingFont: headingFont || null,
          textFont: textFont || null,
        })));
    setLoading(false);
    if (branded) {
      close();
    }
  }, [client, website, about, brandNotes, brand, draft, save, close]);

  return (
    <div className="flex flex-col gap-[18px] whitespace-normal">
      <Field label={t('website', 'Website')}>
        <Input
          name="website"
          label=""
          disableForm={true}
          removeError={true}
          value={website}
          onChange={(e) => setWebsite(e.target.value)}
          placeholder="https://"
        />
      </Field>
      <Field label={t('about_the_client', 'About the client')}>
        <textarea
          aria-label={t('about_the_client', 'About the client')}
          value={about}
          onChange={(e) => setAbout(e.target.value)}
          placeholder={t(
            'about_the_client_placeholder',
            'What they do and who they talk to'
          )}
          className={clsx(textArea, 'min-h-[90px]')}
        />
      </Field>
      <Field label={t('brand_notes', 'Brand notes')}>
        <textarea
          aria-label={t('brand_notes', 'Brand notes')}
          value={brandNotes}
          onChange={(e) => setBrandNotes(e.target.value)}
          placeholder={t(
            'brand_notes_hint',
            'The style, the tone, what to avoid, links to files'
          )}
          className={clsx(textArea, 'min-h-[130px]')}
        />
      </Field>
      {!!brand && (
        <BrandFields
          client={client.id}
          brand={brand}
          value={{ ...brand, ...draft }}
          onChange={(change) => setDraft((old) => ({ ...old, ...change }))}
          onUploading={setUploading}
        />
      )}
      <FormActions
        label={t('save', 'Save')}
        onSubmit={submit}
        close={close}
        loading={loading}
        disabled={uploading || !brand}
      />
    </div>
  );
};

// the forms of the creatives, as modals
export const useCreativeForms = () => {
  const modals = useModals();
  const t = useT();
  const openStudio = useDesignStudio();

  const open = useCallback(
    (title: string, children: (close: () => void) => ReactNode) => {
      const id = 'creative-form';
      modals.openModal({
        id,
        title,
        size: 640,
        children: () => children(() => modals.closeById(id)),
      });
    },
    [modals]
  );

  const submitCreative = (
    onCreated: (id: string) => void,
    client?: string,
    media?: CreativeMedia[],
    made?: { content: string; note: string; channels: string[] }
  ) =>
    open(t('submit_creative', 'Submit creative'), (close) => (
      <SubmitCreative
        close={close}
        onCreated={onCreated}
        client={client}
        media={media}
        {...made}
      />
    ));

  return {
    submitCreative,
    designCreative: (onCreated: (id: string) => void, client?: string) =>
      openStudio({
        client,
        onReview: (media, of) => submitCreative(onCreated, of, [media]),
      }),
    requestCreative: (onCreated: (id: string) => void, client?: string) =>
      open(t('request_creative', 'Request a creative'), (close) => (
        <RequestCreative close={close} onCreated={onCreated} client={client} />
      )),
    editCreative: (creative: CreativeDetail) =>
      open(t('edit_details', 'Edit details'), (close) => (
        <RequestCreative close={close} creative={creative} />
      )),
    newVersion: (creative: CreativeDetail, onSaved: () => void) =>
      open(
        creative.version
          ? t('upload_new_version', 'Upload new version')
          : t('upload_creative', 'Upload your creative'),
        (close) => (
          <NewVersion creative={creative} close={close} onSaved={onSaved} />
        )
      ),
    editClient: (
      client: Parameters<typeof EditClient>[0]['client'] & { name: string }
    ) =>
      open(client.name, (close) => (
        <EditClient client={client} close={close} />
      )),
  };
};
