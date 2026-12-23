'use client';

import React, { FC, useCallback, useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import dynamic from 'next/dynamic';
import { useClickOutside } from '@mantine/hooks';
import { InputProps } from '@copilotkit/react-ui';
import AutoResizingTextarea from '@gitroom/frontend/components/agents/agent.textarea';
import {
  ChannelPicture,
  ChannelsPopover,
} from '@gitroom/frontend/components/agents/agent.channels';
import {
  AgentMedia,
  useAgentContext,
} from '@gitroom/frontend/components/agents/agent';
import {
  MediaBox,
  mediaLibrarySize,
} from '@gitroom/frontend/components/media/media.component';
import { useUppyUploader } from '@gitroom/frontend/components/media/new.uploader';
import { useModals } from '@gitroom/frontend/components/layout/new-modal';
import { useUser } from '@gitroom/frontend/components/layout/user.context';
import { getTimezone } from '@gitroom/frontend/components/layout/set.timezone';
import Spinner from '@gitroom/frontend/components/layout/loading';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { VideoFrame } from '@gitroom/react/helpers/video.frame';
import { hasExtension } from '@gitroom/helpers/utils/has.extension';
import {
  CloseIconSmall,
  DesignMediaIcon,
  InsertMediaIcon,
} from '@gitroom/frontend/components/ui/icons';

const Polonto = dynamic(
  () => import('@gitroom/frontend/components/launches/polonto')
);

const MAX_ROWS = 5;
const MAX_CHIPS = 3;

const toolButton =
  'h-[34px] min-w-[34px] rounded-[9px] flex items-center justify-center text-textItemBlur hover:text-newTextColor hover:bg-boxHover transition-colors disabled:opacity-50 disabled:pointer-events-none';

// The message box: channels and attachments on top, the text, the tools
export const Input: FC<
  Pick<InputProps, 'inProgress' | 'onSend' | 'onStop'> & {
    disabled?: boolean;
  }
> = ({ inProgress, onSend, onStop, disabled }) => {
  const t = useT();
  const user = useUser();
  const modals = useModals();
  const { properties, setChannels, composer } = useAgentContext();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState('');
  const [media, setMedia] = useState<AgentMedia[]>([]);
  const [uploading, setUploading] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [isComposing, setIsComposing] = useState(false);
  const [channels, setChannelsOpen] = useState(false);
  const closeChannels = useCallback(() => setChannelsOpen(false), []);
  const ref = useClickOutside(closeChannels);

  const addMedia = useCallback(
    (list: AgentMedia[]) =>
      setMedia((current) => [
        ...current,
        ...list
          .filter((p) => p?.path && !current.some((c) => c.path === p.path))
          .map(({ id, path }) => ({ id, path })),
      ]),
    []
  );

  const uppy = useUppyUploader({
    allowedFileTypes: 'image/*,video/mp4',
    onUploadSuccess: addMedia,
    onStart: () => setUploading(true),
    onEnd: () => setUploading(false),
  });

  // files dropped on the message box or pasted into it
  const upload = useCallback(
    (files: FileList) => {
      if (disabled || !files.length) {
        return false;
      }
      for (const file of Array.from(files)) {
        try {
          // @ts-ignore
          uppy.addFile(file);
        } catch (err) {
          // the same file twice
        }
      }
      return true;
    },
    [uppy, disabled]
  );

  const send = useCallback(
    (message: string, attachments: AgentMedia[]) => {
      if (inProgress || disabled || !(message.trim() || attachments.length)) {
        return;
      }
      setChannelsOpen(false);
      onSend(
        message +
          (attachments.length
            ? '\n[--Media--]' +
              attachments
                .map(
                  (m) =>
                    `${hasExtension(m.path, 'mp4') ? 'Video' : 'Image'}: ${
                      m.path
                    } (id: ${m.id})`
                )
                .join('\n') +
              '\n[--Media--]'
            : '') +
          `
[--integrations--]
${
  properties.length
    ? `Use the following social media platforms: ${JSON.stringify(
        properties.map((p) => ({
          id: p.id,
          platform: p.identifier,
          profilePicture: p.picture,
          additionalSettings: p.additionalSettings,
        }))
      )}
`
    : ''
}The user's timezone is ${getTimezone()}: read and show dates in it, the tools use UTC
[--integrations--]`
      );
    },
    [inProgress, disabled, onSend, properties]
  );

  const sendDraft = useCallback(() => {
    if (inProgress || uploading) {
      return;
    }
    send(text, media);
    setText('');
    setMedia([]);
    textareaRef.current?.focus();
  }, [send, text, media, inProgress, uploading]);

  useEffect(() => {
    composer.current = {
      send: (message) => send(message, []),
      fill: (message) => {
        setText(message);
        textareaRef.current?.focus();
      },
      attach: (item) => {
        addMedia([item]);
        textareaRef.current?.focus();
      },
    };
    return () => {
      composer.current = null;
    };
  }, [send, addMedia]);

  // a tool that is busy only stops when it is done
  useEffect(() => {
    if (!inProgress) {
      setStopping(false);
    }
  }, [inProgress]);

  const openLibrary = useCallback(() => {
    modals.openModal({
      title: t('media_library', 'Media Library'),
      askClose: false,
      closeOnEscape: true,
      fullScreen: true,
      size: mediaLibrarySize(),
      height: mediaLibrarySize(),
      children: (close) => <MediaBox setMedia={addMedia} closeModal={close} />,
    });
  }, [addMedia, t]);

  const openDesign = useCallback(() => {
    modals.openModal({
      askClose: false,
      title: t('design_media', 'Design Media'),
      size: '80%',
      children: (close) => (
        <Polonto
          setMedia={(m: AgentMedia | AgentMedia[]) =>
            addMedia(Array.isArray(m) ? m : [m])
          }
          closeModal={close}
        />
      ),
    });
  }, [addMedia, t]);

  const canSend =
    !inProgress && !uploading && !disabled && !!(text.trim() || media.length);

  return (
    <div className="w-full max-w-[760px] mx-auto px-[20px] mobile:px-[12px] pb-[16px] mobile:pb-[12px]">
      <div
        ref={ref}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          upload(e.dataTransfer.files);
        }}
        className={clsx(
          'relative flex flex-col rounded-[16px] bg-newBgColorInner border border-newBorder shadow-[0_2px_8px_rgba(16,24,40,0.06)] transition-[border-color,box-shadow]',
          disabled
            ? 'opacity-60'
            : 'focus-within:border-btnPrimary focus-within:ring-[3px] focus-within:ring-brand-blue/15'
        )}
      >
        {channels && <ChannelsPopover onClose={closeChannels} />}
        {!!(media.length || uploading) && (
          <div className="flex flex-wrap gap-[8px] px-[14px] pt-[14px]">
            {media.map((item) => (
              <div key={item.path} className="relative w-[56px] h-[56px]">
                {hasExtension(item.path, 'mp4') ? (
                  <VideoFrame url={item.path} />
                ) : (
                  <img
                    src={item.path}
                    alt=""
                    className="w-full h-full object-cover rounded-[8px] border border-newBorder"
                  />
                )}
                <button
                  type="button"
                  aria-label={t('remove', 'Remove')}
                  onClick={() =>
                    setMedia(media.filter((p) => p.path !== item.path))
                  }
                  className="absolute -top-[6px] -end-[6px] w-[20px] h-[20px] rounded-full bg-newBgColorInner border border-newBorder flex items-center justify-center text-newTextColor hover:bg-boxHover"
                >
                  <CloseIconSmall className="w-[9px] h-[9px]" />
                </button>
              </div>
            ))}
            {uploading && (
              <div
                aria-label={t('uploading', 'Uploading...')}
                className="w-[56px] h-[56px] rounded-[8px] bg-newBgLineColor flex items-center justify-center"
              >
                <Spinner width={20} height={20} />
              </div>
            )}
          </div>
        )}
        <AutoResizingTextarea
          ref={textareaRef}
          disabled={disabled}
          placeholder={
            user?.creativeOnly
              ? t(
                  'agent_placeholder_creative',
                  'Ask something or describe a creative...'
                )
              : t('agent_placeholder', 'Ask something or describe a post...')
          }
          maxRows={MAX_ROWS}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onCompositionStart={() => setIsComposing(true)}
          onCompositionEnd={() => setIsComposing(false)}
          onPaste={(event) => {
            if (upload(event.clipboardData.files)) {
              event.preventDefault();
            }
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey && !isComposing) {
              event.preventDefault();
              if (canSend) {
                sendDraft();
              }
            }
          }}
        />
        <div className="flex items-center gap-[4px] px-[8px] pb-[8px]">
          <input
            ref={fileRef}
            type="file"
            multiple={true}
            accept="image/*,video/mp4"
            className="hidden"
            onChange={(event) => {
              if (event.target.files) {
                upload(event.target.files);
              }
              event.target.value = '';
            }}
          />
          <button
            type="button"
            disabled={disabled}
            onClick={
              // designers and content creators only have their own files
              user?.creativeOnly
                ? () => fileRef.current?.click()
                : openLibrary
            }
            aria-label={t('agent_add_media', 'Add an image or video')}
            data-tooltip-id="tooltip"
            data-tooltip-content={t('agent_add_media', 'Add an image or video')}
            className={toolButton}
          >
            <InsertMediaIcon className="w-[18px] h-[18px]" />
          </button>
          {!!user?.tier?.ai && !user.creativeOnly && (
            <button
              type="button"
              disabled={disabled}
              onClick={openDesign}
              aria-label={t('design_media', 'Design Media')}
              data-tooltip-id="tooltip"
              data-tooltip-content={t('design_media', 'Design Media')}
              className={clsx(toolButton, 'mobile:hidden')}
            >
              <DesignMediaIcon className="w-[18px] h-[18px]" />
            </button>
          )}
          <div className="flex-1 min-w-0 flex items-center gap-[6px]">
            {!user?.creativeOnly && (
              <button
                type="button"
                disabled={disabled}
                aria-haspopup="dialog"
                aria-expanded={channels}
                onClick={() => setChannelsOpen(!channels)}
                className={clsx(
                  toolButton,
                  'gap-[6px] px-[10px] shrink-0 text-[13px] font-[500]',
                  channels && 'bg-boxHover text-newTextColor'
                )}
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M12 5v14M5 12h14" />
                </svg>
                {t('channels', 'Channels')}
              </button>
            )}
            {properties.slice(0, MAX_CHIPS).map((p, index) => (
              <span
                key={p.id}
                className={clsx(
                  'h-[28px] ps-[4px] pe-[4px] max-w-[150px] min-w-0 rounded-full bg-newBgLineColor flex items-center gap-[7px] text-[12px] font-[500] text-newTextColor',
                  index > 0 && 'mobile:hidden'
                )}
              >
                <ChannelPicture
                  picture={p.picture}
                  identifier={p.identifier}
                  size={20}
                />
                <span
                  className={clsx(
                    'truncate',
                    p.refreshNeeded && 'text-red-600 dark:text-red-400'
                  )}
                  {...(p.refreshNeeded && {
                    'data-tooltip-id': 'tooltip',
                    'data-tooltip-content': t(
                      'reconnect_hint',
                      'Its login ended, posts can’t go out'
                    ),
                  })}
                >
                  {p.name}
                </span>
                <button
                  type="button"
                  aria-label={`${t('remove', 'Remove')} ${p.name}`}
                  disabled={disabled}
                  onClick={() => setChannels([p.id], false)}
                  className="w-[18px] h-[18px] shrink-0 rounded-full flex items-center justify-center text-textItemBlur hover:text-newTextColor"
                >
                  <CloseIconSmall className="w-[8px] h-[8px]" />
                </button>
              </span>
            ))}
            {properties.length > 1 && (
              <button
                type="button"
                disabled={disabled}
                onClick={() => setChannelsOpen(true)}
                className={clsx(
                  'h-[28px] px-[9px] shrink-0 rounded-full bg-newBgLineColor text-[12px] font-[600] tabular-nums text-newTextColor',
                  properties.length <= MAX_CHIPS && 'hidden mobile:block'
                )}
              >
                <span className="mobile:hidden">
                  +{properties.length - MAX_CHIPS}
                </span>
                <span className="hidden mobile:inline">
                  +{properties.length - 1}
                </span>
              </button>
            )}
          </div>
          {inProgress ? (
            <button
              type="button"
              disabled={stopping}
              onClick={() => {
                setStopping(true);
                onStop?.();
              }}
              aria-label={t('stop', 'Stop')}
              className="w-[36px] h-[36px] shrink-0 rounded-[10px] bg-newTextColor text-newBgColorInner flex items-center justify-center hover:opacity-85 disabled:opacity-40"
            >
              <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">
                <rect width="12" height="12" rx="2" />
              </svg>
            </button>
          ) : (
            <button
              type="button"
              disabled={!canSend}
              onClick={sendDraft}
              aria-label={t('send', 'Send')}
              className="w-[36px] h-[36px] shrink-0 rounded-[10px] bg-btnPrimary text-white flex items-center justify-center hover:brightness-[1.15] transition-[filter,background-color] disabled:bg-newBgLineColor disabled:text-textItemBlur disabled:pointer-events-none"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M12 19V5M5 12l7-7 7 7" />
              </svg>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
