'use client';

import React, {
  FC,
  ReactNode,
  useCallback,
  useEffect,
  useState,
} from 'react';
import dynamic from 'next/dynamic';
import clsx from 'clsx';
import copy from 'copy-to-clipboard';
import { MediaImage } from '@gitroom/react/helpers/media.image';
import { PdfFrame } from '@gitroom/react/helpers/pdf.frame';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { useMediaDirectory } from '@gitroom/react/helpers/use.media.directory';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { useToaster } from '@gitroom/react/toaster/toaster';
import { deleteDialog } from '@gitroom/react/helpers/delete.dialog';
import { Button } from '@gitroom/react/form/button';
import { Select } from '@gitroom/react/form/select';
import { useModals } from '@gitroom/frontend/components/layout/new-modal';
import { fromUtc } from '@gitroom/frontend/components/layout/set.timezone';
import {
  dangerButton,
  smallButton,
} from '@gitroom/frontend/components/settings/settings.ui';
import {
  ChannelAvatar,
  CreativeIcon,
  fullDate,
  isPdf,
  isVideo,
} from '@gitroom/frontend/components/creatives/creatives.ui';
import {
  LibraryMedia,
  useDeleteMedia,
  useMediaClients,
  useMediaDetails,
  useMoveMedia,
  useRefreshMedia,
} from '@gitroom/frontend/components/media/use.media';

// the post editor uses this file too, and is only loaded when it is needed
const MediaPost = dynamic(
  () => import('@gitroom/frontend/components/media/media.post'),
  { ssr: false }
);

const fileSize = (bytes: number) =>
  bytes >= 1024 * 1024
    ? `${(bytes / 1024 / 1024).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;

const Field: FC<{ label: string; children: ReactNode }> = ({
  label,
  children,
}) => (
  <div className="flex flex-col gap-[6px] min-w-0">
    <div className="text-[13px] leading-[18px] font-[500] text-textItemBlur">
      {label}
    </div>
    {children}
  </div>
);

const usageLink =
  'flex items-center gap-[12px] min-h-[40px] px-[8px] -mx-[8px] rounded-[10px] text-[13px] text-newTextColor hover:bg-boxHover';

const arrow =
  'absolute top-1/2 -translate-y-1/2 z-[3] w-[36px] h-[36px] rounded-full bg-black/55 hover:bg-black/75 text-white flex items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-btnPrimary';

// The details of a file, and of the ones next to it on the page
export const MediaDetails: FC<{
  media: LibraryMedia;
  list: LibraryMedia[];
  canPost: boolean;
  onDeleted: (id: string) => void;
}> = ({ media, list, ...props }) => {
  const [current, setCurrent] = useState(media);
  const index = list.findIndex((p) => p.id === current.id);
  return (
    <FileDetails
      key={current.id}
      media={current}
      previous={list[index - 1]}
      next={list[index + 1]}
      onGo={setCurrent}
      {...props}
    />
  );
};

// One file: how it looks, its client and alt text, and what uses it
const FileDetails: FC<{
  media: LibraryMedia;
  previous?: LibraryMedia;
  next?: LibraryMedia;
  onGo: (media: LibraryMedia) => void;
  canPost: boolean;
  onDeleted: (id: string) => void;
}> = ({ media, previous, next, onGo, canPost, onDeleted }) => {
  const t = useT();
  const fetch = useFetch();
  const toaster = useToaster();
  const modals = useModals();
  const mediaDirectory = useMediaDirectory();
  const refresh = useRefreshMedia();
  const moveMedia = useMoveMedia();
  const deleteMedia = useDeleteMedia();
  const { data: clients } = useMediaClients();
  const { data, error, mutate } = useMediaDetails(media.id);
  const [size, setSize] = useState('');
  const [alt, setAlt] = useState(media.alt || '');
  const [savedAlt, setSavedAlt] = useState(media.alt || '');
  const [saving, setSaving] = useState(false);
  const url = mediaDirectory.set(media.path);
  const customerId = (data ? data.customerId : media.customerId) || '';

  // the list can be older, when it was changed a moment ago
  useEffect(() => {
    if (data && alt === savedAlt) {
      setAlt(data.alt || '');
      setSavedAlt(data.alt || '');
    }
  }, [data]);

  const states = {
    QUEUE: t('scheduled', 'Scheduled'),
    PUBLISHED: t('published', 'Published'),
    ERROR: t('failed', 'Failed'),
    DRAFT: t('draft', 'Draft'),
  };

  const move = useCallback(
    async (client: string) => {
      setSaving(true);
      if (await moveMedia([media.id], client || null)) {
        await Promise.all([mutate(), refresh()]);
      }
      setSaving(false);
    },
    [moveMedia, media.id, mutate, refresh]
  );

  const saveAlt = useCallback(async () => {
    setSaving(true);
    const response = await fetch('/media/information', {
      method: 'POST',
      body: JSON.stringify({ id: media.id, alt }),
    });
    setSaving(false);
    if (!response.ok) {
      toaster.show(
        t('could_not_save_try_again', 'Could not save, please try again'),
        'warning'
      );
      return;
    }
    setSavedAlt(alt);
    mutate();
    toaster.show(t('saved', 'Saved'), 'success');
    refresh();
  }, [fetch, media.id, alt, toaster, t, refresh, mutate]);

  // the text that was typed is not lost
  const go = useCallback(
    (to?: LibraryMedia) => {
      if (!to) {
        return;
      }
      if (alt !== savedAlt) {
        saveAlt();
      }
      onGo(to);
    },
    [alt, savedAlt, saveAlt, onGo]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (
        /^(INPUT|TEXTAREA|SELECT|VIDEO)$/.test(target?.tagName) ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey
      ) {
        return;
      }
      if (e.key === 'ArrowLeft') {
        go(previous);
      }
      if (e.key === 'ArrowRight') {
        go(next);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [go, previous, next]);

  const download = useCallback(() => {
    const link = document.createElement('a');
    link.href = url;
    link.download = media.originalName || '';
    link.target = '_blank';
    link.click();
  }, [url, media.originalName]);

  const remove = useCallback(async () => {
    if (
      !(await deleteDialog(
        t(
          'delete_media_file_for_good',
          'It leaves the library now and is removed from the server after 30 days. Posts and creatives that use it keep it.'
        ),
        t('delete_file', 'Delete file'),
        t('delete_file_title', 'Delete this file?'),
        t('keep_file', 'Keep file'),
        true
      ))
    ) {
      return;
    }
    if (await deleteMedia([media.id])) {
      onDeleted(media.id);
      modals.closeCurrent();
    }
    refresh();
  }, [deleteMedia, media.id, onDeleted, modals, refresh, t]);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_320px] gap-[24px] mobile:grid-cols-1 mobile:gap-[18px] whitespace-normal">
      <div className="relative rounded-[12px] bg-newBgLineColor overflow-hidden flex items-center justify-center min-h-[240px] self-start">
        {isVideo(media) ? (
          <video
            src={url}
            controls={true}
            playsInline={true}
            preload="metadata"
            className="max-w-full max-h-[65vh] mobile:max-h-[50vh]"
            onLoadedMetadata={(e) =>
              setSize(
                `${e.currentTarget.videoWidth} × ${e.currentTarget.videoHeight}`
              )
            }
          />
        ) : isPdf(media) ? (
          <PdfFrame url={url} className="h-[65vh] mobile:h-[50vh]" />
        ) : (
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            title={t('open_full_size', 'Open in full size')}
          >
            <MediaImage
              src={url}
              width={640}
              alt={savedAlt}
              onLoad={(image) =>
                // a small version has another size than the file
                !image.srcset &&
                setSize(`${image.naturalWidth} × ${image.naturalHeight}`)
              }
              className="max-w-full max-h-[65vh] mobile:max-h-[50vh] object-contain"
            />
          </a>
        )}
        {!!previous && (
          <button
            type="button"
            onClick={() => go(previous)}
            aria-label={t('previous', 'Previous')}
            className={clsx(arrow, 'left-[10px]')}
          >
            <CreativeIcon name="left" />
          </button>
        )}
        {!!next && (
          <button
            type="button"
            onClick={() => go(next)}
            aria-label={t('next', 'Next')}
            className={clsx(arrow, 'right-[10px]')}
          >
            <CreativeIcon name="right" />
          </button>
        )}
      </div>
      <div className="flex flex-col gap-[18px] min-w-0">
        <div className="flex flex-col gap-[4px]">
          <div className="text-[15px] leading-[21px] font-[600] text-newTextColor [overflow-wrap:anywhere]">
            {media.originalName || media.name}
          </div>
          <div className="text-[13px] leading-[19px] text-textItemBlur">
            {[
              fullDate(media.createdAt),
              size ||
                (!!data?.width && `${data.width} × ${data.height}`),
              data?.fileSize && fileSize(data.fileSize),
            ]
              .filter((p) => p)
              .join(' · ')}
          </div>
        </div>
        <div className="flex flex-wrap gap-[8px]">
          {canPost && (
            <MediaPost
              media={[{ ...media, alt: savedAlt }]}
              className={smallButton}
              onOpen={() => modals.closeCurrent()}
            />
          )}
          <Button
            secondary={true}
            className={smallButton}
            onClick={() => {
              copy(new URL(url, window.location.origin).href);
              toaster.show(
                t('link_copied_to_clipboard', 'Link copied to clipboard')
              );
            }}
          >
            {t('copy_link', 'Copy link')}
          </Button>
          <Button secondary={true} className={smallButton} onClick={download}>
            {t('download', 'Download')}
          </Button>
          <Button
            secondary={true}
            className={`${smallButton} ${dangerButton}`}
            onClick={remove}
          >
            {t('delete', 'Delete')}
          </Button>
        </div>
        {!!clients?.length && (
          <Field label={t('client', 'Client')}>
            <Select
              name="customer"
              label=""
              disableForm={true}
              hideErrors={true}
              className="w-full"
              aria-label={t('client', 'Client')}
              disabled={saving}
              value={customerId}
              onChange={(e: any) => move(e.target.value)}
            >
              <option value="">{t('no_client', 'No client')}</option>
              {clients.map((client) => (
                <option key={client.id} value={client.id}>
                  {client.name}
                </option>
              ))}
            </Select>
            <div className="text-[12px] leading-[17px] text-textItemBlur">
              {t(
                'media_client_hint',
                'Clients also see every file their posts and creatives use.'
              )}
            </div>
          </Field>
        )}
        <Field label={t('alt_text', 'Alt text')}>
          <textarea
            value={alt}
            onChange={(e) => setAlt(e.target.value)}
            rows={2}
            aria-label={t('alt_text', 'Alt text')}
            placeholder={t(
              'alt_text_hint',
              'Describe it for people who can’t see it'
            )}
            className="w-full px-[12px] py-[9px] rounded-[10px] bg-newBgColorInner border border-btnBorder text-[14px] leading-[20px] text-newTextColor placeholder:text-textItemBlur outline-none resize-y focus:border-btnPrimary focus:ring-[3px] focus:ring-brand-blue/15"
          />
          {alt !== savedAlt && (
            <Button
              className={`${smallButton} self-start`}
              loading={saving}
              onClick={saveAlt}
            >
              {t('save', 'Save')}
            </Button>
          )}
        </Field>
        <Field label={t('where_it_is_used', 'Where it is used')}>
          {!data && !error && (
            <div className="h-[40px] rounded-[10px] bg-newBgLineColor animate-pulse" />
          )}
          {!!error && (
            <div className="text-[13px] text-textItemBlur">
              {t('could_not_load_try_again', 'Could not load, please try again')}
            </div>
          )}
          {!!data && !data.posts.length && !data.creatives.length && (
            <div className="text-[13px] text-textItemBlur">
              {t('media_not_used', 'No post or creative uses it yet.')}
            </div>
          )}
          {/* in a new tab: the picker can be open over a post that isn't saved */}
          {data?.posts.map((post) => {
            const day = fromUtc(post.publishDate).format('YYYY-MM-DD');
            return (
              <a
                key={post.id}
                href={`/launches?display=day&startDate=${day}&endDate=${day}`}
                target="_blank"
                rel="noopener noreferrer"
                className={usageLink}
              >
                <ChannelAvatar channel={post.channel} />
                <span className="flex-1 min-w-0 truncate">
                  {post.channel.name}
                </span>
                <span className="text-[12px] text-textItemBlur whitespace-nowrap">
                  {states[post.state]} · {fullDate(post.publishDate)}
                </span>
              </a>
            );
          })}
          {data?.creatives.map((creative) => (
            <a
              key={creative.id}
              href={`/creatives?creative=${creative.id}`}
              target="_blank"
              rel="noopener noreferrer"
              className={usageLink}
            >
              <span className="w-[28px] h-[28px] shrink-0 rounded-[8px] bg-boxFocused text-textItemFocused flex items-center justify-center">
                <CreativeIcon name="image" size={16} />
              </span>
              <span className="flex-1 min-w-0 truncate">{creative.title}</span>
              <span className="text-[12px] text-textItemBlur">
                {t('creative', 'Creative')}
              </span>
            </a>
          ))}
        </Field>
      </div>
    </div>
  );
};
