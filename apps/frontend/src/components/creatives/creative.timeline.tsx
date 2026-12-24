'use client';

import React, {
  FC,
  ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import clsx from 'clsx';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { Button } from '@gitroom/react/form/button';
import { smallButton } from '@gitroom/frontend/components/settings/settings.ui';
import { fromUtc } from '@gitroom/frontend/components/layout/set.timezone';
import {
  CreativeDetail,
  CreativeEvent,
  useCreativeAction,
} from '@gitroom/frontend/components/creatives/use.creatives';
import {
  CreativeIcon,
  fullDate,
  PersonAvatar,
} from '@gitroom/frontend/components/creatives/creatives.ui';

const SHOWN = 10;

// what was typed and not sent, until the page is left
const drafts = new Map<string, string>();

// 44px on phones, for a thumb
const noteButton = 'mobile:!h-[44px] mobile:!px-[14px]';

// A message with the buttons that send it. `stamp` gives the time the video in
// view is at, to point at a moment of it
export const NoteBox: FC<{
  placeholder: string;
  actions: {
    label: string;
    secondary?: boolean;
    onSend: (message: string) => Promise<boolean>;
  }[];
  autoFocus?: boolean;
  onCancel?: () => void;
  stamp?: () => string | undefined;
  // keeps the text when the box is closed, for the next time it opens
  draftKey?: string;
}> = ({ placeholder, actions, autoFocus, onCancel, stamp, draftKey }) => {
  const t = useT();
  const [message, setMessage] = useState(
    () => (draftKey && drafts.get(draftKey)) || ''
  );
  const [sending, setSending] = useState('');

  // goes on at the end of a kept text
  const input = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    input.current?.setSelectionRange(message.length, message.length);
  }, []);
  useEffect(() => {
    if (draftKey) {
      drafts.set(draftKey, message);
    }
  }, [draftKey, message]);

  const send = useCallback(
    (action: (typeof actions)[number]) => async () => {
      if (!message.trim() || sending) {
        return;
      }
      setSending(action.label);
      const sent = await action.onSend(message.trim());
      setSending('');
      if (sent) {
        // the box can be gone already
        if (draftKey) {
          drafts.delete(draftKey);
        }
        setMessage('');
      }
    },
    [message, sending, draftKey]
  );
  const main = actions[actions.length - 1];

  return (
    <div className="rounded-[12px] border border-newBorder bg-newBgColorInner focus-within:border-btnPrimary dark:focus-within:border-newTableTextFocused">
      <textarea
        ref={input}
        aria-label={placeholder}
        autoFocus={autoFocus}
        value={message}
        maxLength={5000}
        onChange={(e) => setMessage(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
            send(main)();
          }
          if (e.key === 'Escape' && onCancel) {
            e.stopPropagation();
            onCancel();
          }
        }}
        placeholder={placeholder}
        rows={2}
        className="w-full block bg-transparent focus-visible:!outline-none resize-none px-[12px] pt-[10px] pb-[4px] text-[14px] leading-[20px] text-newTextColor placeholder:text-textItemBlur [field-sizing:content] min-h-[54px] max-h-[200px]"
      />
      <div className="flex flex-wrap items-center justify-end gap-[6px] mobile:gap-[12px] px-[8px] pb-[8px]">
        {!!stamp && (
          <button
            type="button"
            onClick={() => {
              const time = stamp();
              if (time) {
                setMessage(
                  (current) => `${current}${current ? ' ' : ''}${time} `
                );
              }
            }}
            className="me-auto h-[30px] mobile:h-[44px] px-[8px] rounded-[8px] flex items-center gap-[5px] text-[12px] font-[500] text-textItemBlur hover:text-newTextColor hover:bg-boxHover"
          >
            <CreativeIcon name="clock" size={14} />
            {t('add_video_time', 'Add video time')}
          </button>
        )}
        {!!onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="h-[30px] mobile:h-[44px] px-[10px] mobile:px-[14px] rounded-[8px] text-[13px] font-[500] text-textItemBlur hover:text-newTextColor hover:bg-boxHover"
          >
            {t('cancel', 'Cancel')}
          </button>
        )}
        {actions.map((action) => (
          <Button
            key={action.label}
            secondary={action.secondary}
            className={clsx(smallButton, noteButton)}
            disabled={!message.trim()}
            loading={sending === action.label}
            onClick={send(action)}
          >
            {action.label}
          </Button>
        ))}
      </div>
    </div>
  );
};

const PinNumber: FC<{
  pin: number;
  resolved?: boolean;
  onClick: () => void;
}> = ({ pin, resolved, onClick }) => {
  const t = useT();
  return (
    <button
      type="button"
      onClick={onClick}
      title={t('show_on_the_image', 'Show on the image')}
      className={clsx(
        'inline-flex align-middle items-center justify-center w-[20px] h-[20px] me-[6px] rounded-full text-white text-[12px] font-[700] hover:brightness-[1.2]',
        resolved ? 'bg-emerald-600' : 'bg-btnPrimary'
      )}
    >
      {pin}
    </button>
  );
};

// what still has to be changed, to tick off one by one
export const ChangeList: FC<{
  creative: CreativeDetail;
  pinOf: (event: CreativeEvent) => number | undefined;
  onShow: (event: CreativeEvent) => void;
}> = ({ creative, pinOf, onShow }) => {
  const t = useT();
  const save = useCreativeAction();
  const [saving, setSaving] = useState('');
  const changes = creative.events.filter((p) => p.type === 'CHANGES_REQUESTED');
  const open = changes.filter((p) => !p.resolvedAt);

  // approved means the notes that are left don't matter anymore
  if (!open.length || ['APPROVED', 'SCHEDULED'].includes(creative.status)) {
    return null;
  }

  // the ones just done stay in view, next to what is left
  const lastRound = changes.filter(
    (p) => !p.resolvedAt || p.version === open[open.length - 1].version
  );

  return (
    <section className="rounded-[14px] border border-amber-500/40 bg-newBgColorInner overflow-hidden">
      <h3 className="px-[16px] py-[12px] bg-amber-500/10 text-[14px] font-[600] text-newTextColor">
        {open.length === 1
          ? t('one_change_to_make', '1 change to make')
          : t('changes_to_make', '{{count}} changes to make', {
              count: open.length,
            })}
      </h3>
      <div className="flex flex-col px-[16px]">
        {lastRound.map((event) => {
          const pin = pinOf(event);
          return (
            <div
              key={event.id}
              className="flex items-start gap-[10px] py-[12px] border-t border-newTableBorder first:border-t-0"
            >
              <button
                type="button"
                role="checkbox"
                aria-checked={!!event.resolvedAt}
                aria-label={t('mark_as_done', 'Mark as done')}
                title={t('mark_as_done', 'Mark as done')}
                disabled={saving === event.id}
                onClick={async () => {
                  setSaving(event.id);
                  await save(
                    'POST',
                    `/${creative.id}/comments/${event.id}/resolve`
                  );
                  setSaving('');
                }}
                className={clsx(
                  'w-[20px] h-[20px] shrink-0 rounded-[6px] border flex items-center justify-center transition-colors disabled:opacity-50',
                  event.resolvedAt
                    ? 'bg-emerald-600 border-emerald-600 text-white'
                    : 'border-newSep hover:border-textItemBlur'
                )}
              >
                {!!event.resolvedAt && <CreativeIcon name="check" size={14} />}
              </button>
              <div
                className={clsx(
                  'flex-1 min-w-0 text-[14px] leading-[20px] whitespace-pre-wrap [overflow-wrap:anywhere]',
                  event.resolvedAt
                    ? 'text-textItemBlur line-through'
                    : 'text-newTextColor'
                )}
              >
                {!!pin && (
                  <PinNumber
                    pin={pin}
                    resolved={!!event.resolvedAt}
                    onClick={() => onShow(event)}
                  />
                )}
                {event.message}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};

// everything that happened, and the box to answer
export const CreativeTimeline: FC<{
  creative: CreativeDetail;
  pinOf: (event: CreativeEvent) => number | undefined;
  onShow: (event: CreativeEvent) => void;
  stamp?: () => string | undefined;
}> = ({ creative, pinOf, onShow, stamp }) => {
  const t = useT();
  const save = useCreativeAction();
  const [showAll, setShowAll] = useState(false);
  const { events } = creative;
  const list = showAll ? events : events.slice(-SHOWN);

  const what = (event: CreativeEvent): ReactNode => {
    switch (event.type) {
      case 'SUBMITTED':
        return t('timeline_submitted', 'sent version {{number}}', {
          number: event.version,
        });
      case 'RESTORED': {
        const from = creative.versions.find(
          (p) => p.number === event.version
        )?.restoredFrom;
        return from
          ? t(
              'timeline_restored_from',
              'brought back version {{from}} as version {{number}}',
              { from, number: event.version }
            )
          : t('timeline_restored', 'brought back an older version');
      }
      case 'CHANGES_REQUESTED':
        return t('timeline_changes', 'asked for a change');
      case 'APPROVED':
        return t('timeline_approved', 'approved version {{number}}', {
          number: event.version,
        });
      case 'CLIENT_APPROVED':
        return t(
          'timeline_client_approved',
          'approved version {{number}} for the client',
          { number: event.version }
        );
      case 'SENT_TO_CLIENT':
        return t(
          'timeline_sent_to_client',
          'sent version {{number}} to the client',
          { number: event.version }
        );
      case 'SCHEDULED':
        return t('timeline_scheduled', 'put it on the calendar');
      case 'REOPENED':
        return t('timeline_reopened', 'opened it again for review');
      default:
        return event.mediaIndex !== null && event.mediaIndex !== undefined
          ? t('timeline_pinned', 'left a note on the image')
          : '';
    }
  };

  return (
    <section className="rounded-[14px] border border-newBorder bg-newBgColorInner p-[16px] flex flex-col gap-[14px]">
      <h3 className="text-[14px] font-[600] text-newTextColor">
        {t('activity', 'Activity')}
      </h3>
      {events.length > list.length && (
        <button
          type="button"
          onClick={() => setShowAll(true)}
          className="self-start text-[13px] font-[600] text-newTableTextFocused hover:underline"
        >
          {t('show_earlier', 'Show earlier')} ({events.length - list.length})
        </button>
      )}
      {!events.length && (
        <div className="text-[13px] text-textItemBlur">
          {t(
            'no_activity',
            'Questions and answers about this creative go here.'
          )}
        </div>
      )}
      {list.map((event) => {
        const pin = pinOf(event);
        return (
          <div key={event.id} className="flex gap-[10px]">
            <PersonAvatar person={event.createdBy} size={28} />
            <div className="flex-1 min-w-0 flex flex-col gap-[4px] pt-[4px]">
              <div className="text-[13px] leading-[19px] text-textItemBlur">
                <span className="font-[600] text-newTextColor">
                  {event.createdBy.name}
                </span>{' '}
                {what(event)}{' '}
                <span
                  className="whitespace-nowrap"
                  title={fullDate(event.createdAt)}
                >
                  · {fromUtc(event.createdAt).fromNow()}
                </span>
              </div>
              {!!event.message && (
                <div
                  className={clsx(
                    'self-start max-w-full rounded-[10px] px-[12px] py-[8px] text-[14px] leading-[20px] text-newTextColor whitespace-pre-wrap [overflow-wrap:anywhere]',
                    event.type === 'CHANGES_REQUESTED'
                      ? 'bg-amber-500/15'
                      : 'bg-newBgLineColor'
                  )}
                >
                  {!!pin && (
                    <PinNumber
                      pin={pin}
                      resolved={!!event.resolvedAt}
                      onClick={() => onShow(event)}
                    />
                  )}
                  {event.message}
                  {event.type === 'CHANGES_REQUESTED' && !!event.resolvedAt && (
                    <span className="flex items-center gap-[4px] pt-[4px] text-[12px] font-[600] text-emerald-700 dark:text-emerald-400">
                      <CreativeIcon name="check" size={13} />
                      {t('done', 'Done')}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
        );
      })}
      <NoteBox
        draftKey={`comment-${creative.id}`}
        placeholder={t('write_a_comment', 'Write a comment')}
        stamp={stamp}
        actions={[
          {
            label: t('send', 'Send'),
            onSend: async (message) =>
              !!(await save('POST', `/${creative.id}/comments`, { message })),
          },
        ]}
      />
    </section>
  );
};
