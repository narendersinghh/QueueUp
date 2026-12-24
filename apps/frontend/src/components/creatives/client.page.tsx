'use client';

import React, { FC, useCallback, useEffect, useMemo, useState } from 'react';
import clsx from 'clsx';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { useToaster } from '@gitroom/react/toaster/toaster';
import { Button } from '@gitroom/react/form/button';
import {
  ChangesIcon,
  CheckIcon,
  formatShortDate,
  Header,
  LockIcon,
  REVIEWER_NAME_KEY,
  StatusScreen,
} from '@gitroom/frontend/components/review-links/review.page';
import {
  ClientCreative,
  useClientPage,
} from '@gitroom/frontend/components/creatives/use.creatives';
import { ShowCreativePreview } from '@gitroom/frontend/components/creatives/previews/show.all.previews';
import {
  fromUtc,
  getTimezone,
} from '@gitroom/frontend/components/layout/set.timezone';
import { isUSCitizen } from '@gitroom/frontend/components/launches/helpers/isuscitizen.utils';
import { PlatformIcon } from '@gitroom/frontend/components/ui/platform.icon.component';
import {
  ModalManager,
  useModals,
} from '@gitroom/frontend/components/layout/new-modal';
import {
  CreativeIcon,
  isPdf,
  isVideo,
  MediaThumb,
} from '@gitroom/frontend/components/creatives/creatives.ui';
import {
  CreativeViewer,
  PinnedNote,
  PinPosition,
} from '@gitroom/frontend/components/creatives/creative.viewer';
import { NoteBox } from '@gitroom/frontend/components/creatives/creative.timeline';

// how it was answered, the ones that wait are under their own heading
const StatusChip: FC<{ creative: ClientCreative }> = ({ creative }) => {
  const t = useT();
  const approved = creative.status === 'approved';
  if (!approved && creative.status !== 'changes') {
    return null;
  }
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-[5px] h-[24px] px-[8px] rounded-full text-[12px] font-[600] whitespace-nowrap shrink-0',
        approved
          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
          : 'bg-amber-500/15 text-amber-700 dark:text-amber-400'
      )}
    >
      {approved ? <CheckIcon size={14} /> : <ChangesIcon size={14} />}
      {approved
        ? t('review_approved', 'Approved')
        : t('review_changes_requested', 'Changes requested')}
    </span>
  );
};

// "Wed 30 Dec, 10:00 (Central European Time)", in the time of this device
const plannedFor = (date: string) => {
  const zone = new Intl.DateTimeFormat(undefined, {
    timeZone: getTimezone(),
    timeZoneName: 'longGeneric',
  })
    .formatToParts(new Date(date))
    .find((p) => p.type === 'timeZoneName')?.value;
  return `${fromUtc(date).format(
    isUSCitizen() ? 'ddd, MMM D, h:mm A' : 'ddd D MMM, HH:mm'
  )}${zone ? ` (${zone})` : ''}`;
};

type SendAnswer = (
  answer: 'approve' | 'changes',
  version: number,
  body?: Partial<PinPosition> & { message?: string }
) => Promise<boolean>;

// The files in large, where a spot can be marked. It reads the page itself, so
// a note that was just sent shows up on the image
const LargeView: FC<{
  token: string;
  id: string;
  start: number;
  send: SendAnswer;
}> = ({ token, id, start, send }) => {
  const t = useT();
  const { data } = useClientPage(token);
  const creative = data?.creatives.find((p) => p.id === id);
  const [index, setIndex] = useState(start);
  const [draft, setDraft] = useState<PinPosition>();
  const [selected, setSelected] = useState('');

  const pinned = useMemo(
    () =>
      (creative?.notes || [])
        .filter((p) => typeof p.x === 'number' && typeof p.y === 'number')
        .map((p, i) => ({ ...p, pin: i + 1 })) as unknown as PinnedNote[],
    [creative?.notes]
  );
  if (!creative) {
    return null;
  }

  const selectedNote = pinned.find((p) => p.id === selected);
  const file = creative.media[index];
  const image = !!file && !isVideo(file) && !isPdf(file);
  return (
    <div className="flex flex-col gap-[10px]">
      {creative.canAsk && image && (
        <p className="text-[13px] leading-[19px] text-textItemBlur">
          {t(
            'client_click_spot',
            'Click a spot on the image to say what should change there.'
          )}
        </p>
      )}
      <CreativeViewer
        media={creative.media}
        index={Math.min(index, Math.max(creative.media.length - 1, 0))}
        onIndex={(next) => {
          setIndex(next);
          setDraft(undefined);
          setSelected('');
        }}
        notes={pinned}
        selected={selectedNote}
        onSelect={(note) => {
          setDraft(undefined);
          setSelected(note?.id || '');
        }}
        draft={draft}
        onDraft={
          creative.canAsk
            ? (pin) => {
                setSelected('');
                setDraft(pin);
              }
            : undefined
        }
        arrowKeys={false}
        panel={
          draft ? (
            <NoteBox
              key={`${draft.mediaIndex}-${draft.x}-${draft.y}`}
              autoFocus={true}
              draftKey={`pin-${id}`}
              placeholder={t(
                'what_should_change_here',
                'What should change here?'
              )}
              onCancel={() => setDraft(undefined)}
              actions={[
                {
                  label: t('review_send_changes', 'Send request'),
                  onSend: async (message) => {
                    const sent = await send('changes', creative.version, {
                      message,
                      ...draft,
                    });
                    if (sent) {
                      setDraft(undefined);
                    }
                    return sent;
                  },
                },
              ]}
            />
          ) : selectedNote ? (
            <div className="p-[12px] flex items-start gap-[10px] text-[14px] leading-[20px]">
              <div className="flex-1 min-w-0 whitespace-pre-wrap [overflow-wrap:anywhere] max-h-[120px] overflow-y-auto">
                {selectedNote.message}
              </div>
              <button
                type="button"
                onClick={() => setSelected('')}
                aria-label={t('close', 'Close')}
                className="w-[26px] h-[26px] shrink-0 rounded-[8px] flex items-center justify-center text-textItemBlur hover:bg-boxHover"
              >
                <CreativeIcon name="close" size={15} />
              </button>
            </div>
          ) : undefined
        }
        empty={null}
      />
    </div>
  );
};

const AskedChanges: FC<{
  title: string;
  notes: { id: string; message: string | null }[];
  className: string;
}> = ({ title, notes, className }) => (
  <div
    className={clsx('flex flex-col gap-[6px] px-[12px] py-[10px]', className)}
  >
    <h3 className="text-[13px] font-[600]">{title}</h3>
    {notes.map((note) => (
      <p
        key={note.id}
        className="text-[13px] leading-[19px] whitespace-pre-wrap [overflow-wrap:anywhere]"
      >
        {note.message}
      </p>
    ))}
  </div>
);

const CreativeCard: FC<{
  token: string;
  creative: ClientCreative;
  name: string;
  onAnswer: (creative?: ClientCreative) => void;
}> = ({ token, creative, name, onAnswer }) => {
  const t = useT();
  const fetch = useFetch();
  const toaster = useToaster();
  const modals = useModals();
  const waiting = creative.status === 'waiting';
  // the answered ones only show their title, until someone looks at them
  const [open, setOpen] = useState(waiting);
  const [tab, setTab] = useState(0);
  const [asking, setAsking] = useState(false);
  const [approving, setApproving] = useState(false);
  const channel = creative.channels[tab] || creative.channels[0];
  const previous = creative.previousNotes || [];

  useEffect(() => {
    setAsking(false);
    if (waiting) {
      setOpen(true);
    }
  }, [creative.version, waiting]);

  const send: SendAnswer = async (answer, version, body = {}) => {
    const response = await fetch(
      `/public/creatives-review/${token}/${creative.id}/${answer}`,
      {
        method: 'POST',
        body: JSON.stringify({
          version,
          ...(name.trim() ? { name: name.trim() } : {}),
          ...body,
        }),
      }
    ).catch((): undefined => undefined);
    const result =
      (await response?.json().catch((): undefined => undefined)) || {};
    if (!response?.ok) {
      toaster.show(
        (Array.isArray(result.message) ? result.message[0] : result.message) ||
          t('review_failed', 'Could not save your decision, try again'),
        'warning'
      );
      // a newer version came in, or the link was turned off
      if (response && [404, 409, 410].includes(response.status)) {
        onAnswer();
      }
      return false;
    }
    onAnswer(result);
    setAsking(false);
    // more changes can follow, an approved one makes room for the next
    setOpen(answer === 'changes');
    toaster.show(
      answer === 'approve'
        ? t('client_approved_toast', 'Approved, thank you')
        : t('review_changes_toast', 'Your comment was sent'),
      'success'
    );
    return true;
  };

  const approve = async () => {
    setApproving(true);
    await send('approve', creative.version);
    setApproving(false);
  };

  const openLarge = (index: number) =>
    modals.openModal({
      title: creative.title,
      size: 'min(960px, calc(100vw - 32px))',
      top: 24,
      children: (
        <LargeView token={token} id={creative.id} start={index} send={send} />
      ),
    });

  return (
    <article className="w-full max-w-[400px] bg-newBgColorInner border border-newBorder rounded-[14px] overflow-hidden shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="w-full px-[12px] py-[10px] flex items-center gap-[10px] text-start outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-btnPrimary"
      >
        {!open && !!creative.media[0] && (
          <span className="relative w-[40px] h-[40px] shrink-0 rounded-[8px] overflow-hidden bg-newBgLineColor">
            <MediaThumb media={creative.media[0]} />
          </span>
        )}
        <span className="flex-1 min-w-0">
          <span
            className={clsx(
              'font-heading text-[14px] leading-[19px] font-[600] [overflow-wrap:anywhere]',
              open ? 'line-clamp-2' : 'line-clamp-1'
            )}
          >
            {creative.title}
          </span>
          <span className="block text-[12px] leading-[17px] text-textItemBlur empty:hidden">
            {creative.scheduled
              ? t('step_scheduled', 'On the calendar')
              : creative.publishDate
              ? t('client_planned_for', 'Planned for {{date}}', {
                  date: plannedFor(creative.publishDate),
                  interpolation: { escapeValue: false },
                })
              : creative.answeredAt
              ? formatShortDate(creative.answeredAt)
              : ''}
          </span>
        </span>
        <StatusChip creative={creative} />
      </button>

      {open && (
        <>
          {creative.channels.length > 1 && (
            <div
              role="group"
              aria-label={t('client_show_post_on', 'Show the post on')}
              className="px-[12px] pb-[10px] flex flex-wrap gap-[6px]"
            >
              {creative.channels.map((item, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setTab(i)}
                  aria-pressed={item === channel}
                  aria-label={`${item.name} (${item.identifier})`}
                  title={item.name}
                  className={clsx(
                    'w-[38px] h-[32px] rounded-[9px] border flex items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-btnPrimary',
                    item === channel
                      ? 'border-btnPrimary dark:border-newTableTextFocused bg-boxFocused'
                      : 'border-btnBorder bg-btnSimple hover:bg-btnHover'
                  )}
                >
                  <PlatformIcon
                    identifier={item.identifier}
                    size={18}
                    iconClassName="w-[18px] h-[18px] rounded-[5px]"
                  />
                </button>
              ))}
            </div>
          )}
          <div className="border-t border-newBorder">
            <ShowCreativePreview
              key={channel?.identifier}
              creative={creative}
              channel={channel}
              onOpen={openLarge}
            />
          </div>
          {!!previous.length && (
            <AskedChanges
              title={t(
                'client_new_version_you_asked',
                'New version. You asked to change:'
              )}
              notes={previous}
              className="border-t border-newBorder"
            />
          )}
          {!!creative.notes.length && (
            <AskedChanges
              title={t('client_you_asked', 'What you asked to change')}
              notes={creative.notes}
              className="bg-amber-500/10"
            />
          )}
          {creative.canAsk && (
            <div className="border-t border-newBorder p-[12px]">
              {asking ? (
                <NoteBox
                  autoFocus={true}
                  draftKey={`changes-${creative.id}`}
                  placeholder={t(
                    'review_what_to_change',
                    'What should we change?'
                  )}
                  onCancel={() => setAsking(false)}
                  actions={[
                    {
                      label: t('review_send_changes', 'Send request'),
                      onSend: (message) =>
                        send('changes', creative.version, { message }),
                    },
                  ]}
                />
              ) : (
                <div className="flex gap-[8px] mobile:gap-[12px] [&>*]:flex-1 [&>*]:!px-[8px] mobile:[&>*]:h-[44px]">
                  <Button secondary={true} onClick={() => setAsking(true)}>
                    {creative.notes.length
                      ? t('client_add_change', 'Add another change')
                      : t('ask_for_changes', 'Ask for changes')}
                  </Button>
                  {waiting && (
                    <Button loading={approving} onClick={approve}>
                      {t('approve', 'Approve')}
                    </Button>
                  )}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </article>
  );
};

// Where a client approves creatives, opened with a link and no account
export const ClientPage: FC<{ token: string }> = ({ token }) => {
  const t = useT();
  const { data, error, isLoading, mutate } = useClientPage(token);
  const [name, setName] = useState('');
  // these keep their place until the page is opened again
  const [answeredNow, setAnsweredNow] = useState<string[]>([]);

  // read after mounting: the server has no localStorage
  useEffect(() => {
    setName(localStorage.getItem(REVIEWER_NAME_KEY) || '');
  }, []);
  const changeName = useCallback((value: string) => {
    setName(value);
    localStorage.setItem(REVIEWER_NAME_KEY, value.trim());
  }, []);

  const onAnswer = useCallback(
    (creative?: ClientCreative) => {
      if (!creative?.id) {
        mutate();
        return;
      }
      setAnsweredNow((current) => [...current, creative.id]);
      mutate(
        (current) =>
          current && {
            ...current,
            creatives: current.creatives.map((p) =>
              p.id === creative.id ? creative : p
            ),
          },
        { revalidate: false }
      );
    },
    [mutate]
  );

  if (isLoading) {
    return (
      <div className="min-h-screen flex flex-col">
        <Header />
        <div className="flex-1 flex items-center justify-center">
          <div className="w-[32px] h-[32px] border-[3px] border-btnPrimary border-t-transparent rounded-full animate-spin" />
        </div>
      </div>
    );
  }

  if (!data) {
    const missing = error?.message === '404';
    return (
      <StatusScreen
        icon={<LockIcon />}
        title={
          missing
            ? t('review_not_found', 'Review link not found')
            : t('client_page_not_loaded', 'Could not open this page')
        }
        description={
          missing
            ? t(
                'review_not_found_description',
                'Check that you opened the whole link, or ask whoever sent it for a new one.'
              )
            : t('try_again_later', 'Please try again in a moment.')
        }
      />
    );
  }

  const values = {
    organization: data.organizationName,
    interpolation: { escapeValue: false },
  };

  const agency = { name: data.organizationName, logo: data.organizationLogo };

  if (!data.active) {
    return (
      <StatusScreen
        agency={agency}
        icon={<LockIcon />}
        title={t('review_revoked', 'This review link was turned off')}
        description={t(
          'client_ask_new_link',
          'Ask {{organization}} for a new link.',
          values
        )}
      />
    );
  }

  const waiting = data.creatives.filter((p) => p.status === 'waiting');
  const inPlace = (p: ClientCreative) =>
    p.status === 'waiting' || answeredNow.includes(p.id);
  const sections = [
    {
      key: 'waiting',
      title: t('client_waiting_for_you', 'Waiting for you'),
      count: waiting.length,
      list: data.creatives.filter(inPlace),
    },
    {
      key: 'answered',
      title: t('client_earlier', 'Earlier'),
      count: data.creatives.filter((p) => !inPlace(p)).length,
      list: data.creatives.filter((p) => !inPlace(p)),
    },
  ];

  return (
    <ModalManager>
      <div className="min-h-screen flex flex-col">
        <Header
          agency={agency}
          className="max-w-[1120px] mobile:min-h-[52px]"
        />
        <main className="mx-auto w-full max-w-[1120px] p-[24px] mobile:p-[12px] flex flex-col gap-[20px] mobile:gap-[14px]">
          <section className="flex items-end gap-[24px] mobile:flex-col mobile:items-stretch mobile:gap-[10px]">
            <div className="flex-1 min-w-0 flex flex-col gap-[4px]">
              <h1 className="font-heading text-[19px] mobile:text-[17px] font-[650] leading-[1.25] [overflow-wrap:anywhere]">
                {t('client_page_title', 'Creatives for {{client}}', {
                  client: data.clientName,
                  interpolation: { escapeValue: false },
                })}
              </h1>
              <div className="text-[14px] leading-[20px] text-textItemBlur">
                {t(
                  'client_page_how',
                  'This is how your posts will look. Approve each one or ask for changes. New ones show up on this same page, so keep the link.'
                )}
              </div>
            </div>
            {!!data.creatives.length && (
              <div className="w-[300px] mobile:w-full shrink-0 flex flex-col gap-[4px]">
                <label htmlFor="client-name" className="text-[13px] font-[600]">
                  {t('review_your_name', 'Your name')}{' '}
                  <span className="font-[400] text-textItemBlur">
                    ({t('optional', 'optional')})
                  </span>
                </label>
                <input
                  id="client-name"
                  value={name}
                  maxLength={100}
                  onChange={(e) => changeName(e.target.value)}
                  placeholder={t(
                    'review_name_placeholder',
                    'So the team knows who reviewed'
                  )}
                  className="h-[40px] rounded-[10px] border border-btnBorder bg-newBgColorInner px-[12px] text-[14px] text-newTextColor placeholder:text-textItemBlur outline-none focus:border-btnPrimary focus:ring-[3px] focus:ring-boxFocused"
                />
              </div>
            )}
          </section>

          {!waiting.length && (
            <div className="bg-newBgColorInner border border-newBorder rounded-[12px] px-[16px] py-[14px] flex items-center gap-[12px]">
              <span className="w-[36px] h-[36px] shrink-0 rounded-[11px] bg-boxFocused text-textItemFocused flex items-center justify-center">
                <CheckIcon size={20} />
              </span>
              <div className="min-w-0">
                <div className="font-heading text-[16px] leading-[22px] font-[600]">
                  {answeredNow.length
                    ? t('client_all_done', 'All done, thank you')
                    : t('review_nothing', 'Nothing to review')}
                </div>
                <div className="text-[13px] leading-[19px] text-textItemBlur">
                  {t(
                    'client_nothing_hint',
                    'New creatives show up here once they are ready for you.'
                  )}
                </div>
              </div>
            </div>
          )}

          {sections
            .filter((p) => p.list.length)
            .map((section) => (
              <section key={section.key} className="flex flex-col gap-[12px]">
                {!!section.count && (
                  <h2 className="font-heading text-[16px] font-[600] flex items-center gap-[10px]">
                    {section.title}
                    <span className="h-[20px] min-w-[20px] px-[6px] rounded-full bg-newBgLineColor text-[12px] font-[600] tabular-nums text-textItemBlur flex items-center justify-center">
                      {section.count}
                    </span>
                  </h2>
                )}
                <div className="columns-[320px] gap-[16px] [&>*]:break-inside-avoid [&>*]:mb-[16px] mobile:[&>*]:mb-[12px]">
                  {section.list.map((creative) => (
                    <CreativeCard
                      key={creative.id}
                      token={token}
                      creative={creative}
                      name={name}
                      onAnswer={onAnswer}
                    />
                  ))}
                </div>
              </section>
            ))}

          <p className="text-[12px] text-textItemBlur text-center pb-[8px]">
            {t(
              'review_footer',
              'Your decisions are sent to {{organization}} right away. Nothing is published from this page.',
              values
            )}
          </p>
        </main>
      </div>
    </ModalManager>
  );
};
