'use client';

import React, { FC, useCallback, useEffect, useMemo, useState } from 'react';
import clsx from 'clsx';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { useToaster } from '@gitroom/react/toaster/toaster';
import { Button } from '@gitroom/react/form/button';
import {
  ChangesIcon,
  ChannelAvatar,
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
import {
  CreativeEmpty,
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

const StatusChip: FC<{ creative: ClientCreative }> = ({ creative }) => {
  const t = useT();
  const waiting = creative.status === 'waiting';
  const approved = creative.status === 'approved';
  if (creative.status === 'scheduled') {
    return null;
  }
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-[6px] h-[26px] px-[10px] rounded-full text-[12px] font-[600] whitespace-nowrap shrink-0',
        waiting
          ? 'bg-boxFocused text-textItemFocused'
          : approved
          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
          : 'bg-amber-500/15 text-amber-700 dark:text-amber-400'
      )}
    >
      {!waiting &&
        (approved ? <CheckIcon size={14} /> : <ChangesIcon size={14} />)}
      {waiting
        ? t('client_waiting_for_you', 'Waiting for you')
        : approved
        ? t('review_approved', 'Approved')
        : t('review_changes_requested', 'Changes requested')}
    </span>
  );
};

const CreativeCard: FC<{
  token: string;
  creative: ClientCreative;
  name: string;
  onAnswer: (creative?: ClientCreative) => void;
}> = ({ token, creative, name, onAnswer }) => {
  const t = useT();
  const fetch = useFetch();
  const toaster = useToaster();
  const waiting = creative.status === 'waiting';
  // the answered ones only show their title, until someone looks at them
  const [open, setOpen] = useState(waiting);
  const [index, setIndex] = useState(0);
  const [draft, setDraft] = useState<PinPosition>();
  const [selected, setSelected] = useState('');
  const [asking, setAsking] = useState(false);
  const [approving, setApproving] = useState(false);

  useEffect(() => {
    setIndex(0);
    setDraft(undefined);
    setSelected('');
    setAsking(false);
    if (waiting) {
      setOpen(true);
    }
  }, [creative.version, waiting]);

  const pinned = useMemo(
    () =>
      creative.notes
        .filter((p) => typeof p.x === 'number' && typeof p.y === 'number')
        .map((p, i) => ({ ...p, pin: i + 1 })) as unknown as PinnedNote[],
    [creative.notes]
  );
  const selectedNote = pinned.find((p) => p.id === selected);

  const send = async (
    answer: 'approve' | 'changes',
    body: Partial<PinPosition> & { message?: string } = {}
  ) => {
    const response = await fetch(
      `/public/creatives-review/${token}/${creative.id}/${answer}`,
      {
        method: 'POST',
        body: JSON.stringify({
          version: creative.version,
          ...(name.trim() ? { name: name.trim() } : {}),
          ...body,
        }),
      }
    );
    const result = await response.json().catch(() => ({} as any));
    if (!response.ok) {
      toaster.show(
        (Array.isArray(result.message) ? result.message[0] : result.message) ||
          t('review_failed', 'Could not save your decision, try again'),
        'warning'
      );
      // a newer version came in, or the link was turned off
      if ([404, 409, 410].includes(response.status)) {
        onAnswer();
      }
      return false;
    }
    onAnswer(result);
    setDraft(undefined);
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
    await send('approve');
    setApproving(false);
  };

  const sendLabel = t('review_send_changes', 'Send request');
  const file = creative.media[index];
  const image = !!file && !isVideo(file) && !isPdf(file);
  const viewer = open && (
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
            placeholder={t(
              'what_should_change_here',
              'What should change here?'
            )}
            onCancel={() => setDraft(undefined)}
            actions={[
              {
                label: sendLabel,
                onSend: (message) => send('changes', { message, ...draft }),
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
      empty={
        <CreativeEmpty
          icon="text"
          title={t('caption_only', 'Text only')}
          description={t(
            'caption_only_hint',
            'This version has a caption and no image or video.'
          )}
        />
      }
    />
  );

  return (
    <article className="bg-newBgColorInner border border-newBorder rounded-[12px] shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="w-full p-[20px] mobile:p-[16px] flex items-center gap-[12px] text-start"
      >
        {!open && !!creative.media[0] && (
          <span className="relative w-[48px] h-[48px] shrink-0 rounded-[8px] overflow-hidden bg-newBgLineColor">
            <MediaThumb media={creative.media[0]} />
          </span>
        )}
        <span className="flex-1 min-w-0 flex flex-col gap-[2px]">
          <span className="font-heading text-[16px] leading-[22px] font-[600] [overflow-wrap:anywhere]">
            {creative.title}
          </span>
          <span className="text-[13px] leading-[19px] text-textItemBlur">
            {creative.scheduled
              ? t('step_scheduled', 'On the calendar')
              : creative.publishDate
              ? t('client_planned_for', 'Planned for {{date}}', {
                  date: formatShortDate(creative.publishDate),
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
        <div className="px-[20px] pb-[20px] mobile:px-[16px] mobile:pb-[16px] flex flex-col gap-[16px]">
          {viewer}
          {creative.canAsk && image && !draft && (
            <p className="text-[13px] text-textItemBlur -mt-[6px]">
              {t(
                'client_click_spot',
                'Click a spot on the image to say what should change there.'
              )}
            </p>
          )}
          {!!creative.content && (
            <div className="flex flex-col gap-[6px]">
              <h3 className="text-[13px] font-[600] text-textItemBlur">
                {t('caption', 'Caption')}
              </h3>
              <div className="text-[15px] leading-[1.6] whitespace-pre-wrap [overflow-wrap:anywhere]">
                {creative.content}
              </div>
            </div>
          )}
          {!!creative.channels.length && (
            <div className="flex flex-wrap gap-x-[18px] gap-y-[10px]">
              {creative.channels.map((channel, i) => (
                <span
                  key={i}
                  className="flex items-center gap-[10px] text-[13px] min-w-0"
                >
                  <ChannelAvatar
                    channel={{ ...channel, profile: null }}
                    size={26}
                  />
                  <span className="truncate">{channel.name}</span>
                </span>
              ))}
            </div>
          )}
          {!!creative.notes.length && (
            <div className="flex flex-col gap-[8px] rounded-[10px] bg-amber-500/10 px-[14px] py-[12px]">
              <h3 className="text-[13px] font-[600]">
                {t('client_you_asked', 'What you asked to change')}
              </h3>
              {creative.notes.map((note) => (
                <p
                  key={note.id}
                  className="text-[14px] leading-[20px] whitespace-pre-wrap [overflow-wrap:anywhere]"
                >
                  {note.message}
                </p>
              ))}
            </div>
          )}
          {asking ? (
            <NoteBox
              autoFocus={true}
              placeholder={t('review_what_to_change', 'What should we change?')}
              onCancel={() => setAsking(false)}
              actions={[
                {
                  label: sendLabel,
                  onSend: (message) => send('changes', { message }),
                },
              ]}
            />
          ) : (
            creative.canAsk && (
              <div className="flex gap-[8px] justify-end mobile:[&>*]:flex-1">
                <Button secondary={true} onClick={() => setAsking(true)}>
                  {creative.notes.length
                    ? t('client_add_change', 'Add another change')
                    : t('review_request_changes', 'Request changes')}
                </Button>
                {waiting && (
                  <Button loading={approving} onClick={approve}>
                    {t('approve', 'Approve')}
                  </Button>
                )}
              </div>
            )
          )}
        </div>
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

  if (!data.active) {
    return (
      <StatusScreen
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
    <div className="min-h-screen flex flex-col">
      <Header />
      <main className="mx-auto w-full max-w-[880px] p-[24px] mobile:p-[16px] flex flex-col gap-[24px] mobile:gap-[16px]">
        <section className="flex flex-col gap-[16px]">
          <div className="flex flex-col gap-[4px]">
            <div className="text-[13px] font-[600] text-textItemBlur">
              {data.organizationName}
            </div>
            <h1 className="font-heading text-[19px] mobile:text-[17px] font-[650] leading-[1.25]">
              {t('client_page_title', 'Creatives for {{client}}', {
                client: data.clientName,
                interpolation: { escapeValue: false },
              })}
            </h1>
            <div className="text-[14px] text-textItemBlur">
              {t(
                'client_page_hint',
                'Approve each one, or say what should change.'
              )}
            </div>
          </div>
          {!!data.creatives.length && (
            <div className="flex flex-col gap-[6px] bg-newBgColorInner border border-newBorder rounded-[12px] p-[16px]">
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
                className="h-[40px] rounded-[10px] border border-newBorder bg-newBgColorInner px-[12px] text-[14px] text-newTextColor placeholder:text-textItemBlur outline-none focus:border-btnPrimary focus:ring-[3px] focus:ring-boxFocused"
              />
            </div>
          )}
        </section>

        {!waiting.length && (
          <div className="bg-newBgColorInner border border-newBorder rounded-[12px]">
            <CreativeEmpty
              icon="check"
              title={
                answeredNow.length
                  ? t('client_all_done', 'All done, thank you')
                  : t('review_nothing', 'Nothing to review')
              }
              description={t(
                'client_nothing_hint',
                'New creatives show up here once they are ready for you.'
              )}
            />
          </div>
        )}

        {sections
          .filter((p) => p.list.length)
          .map((section) => (
            <section key={section.key} className="flex flex-col gap-[12px]">
              {!!section.count && (
                <h2 className="font-heading text-[16px] font-[600] flex items-center gap-[10px]">
                  {section.title}
                  <span className="h-[20px] min-w-[20px] px-[6px] rounded-full bg-newBgLineColor text-[11px] font-[600] tabular-nums text-textItemBlur flex items-center justify-center">
                    {section.count}
                  </span>
                </h2>
              )}
              {section.list.map((creative) => (
                <CreativeCard
                  key={creative.id}
                  token={token}
                  creative={creative}
                  name={name}
                  onAnswer={onAnswer}
                />
              ))}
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
  );
};
