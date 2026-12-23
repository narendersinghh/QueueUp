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
import { useElementSize } from '@mantine/hooks';
import { PdfFrame } from '@gitroom/react/helpers/pdf.frame';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { useMediaDirectory } from '@gitroom/react/helpers/use.media.directory';
import { isModalOpen } from '@gitroom/frontend/components/layout/new-modal';
import {
  CreativeEvent,
  CreativeMedia,
} from '@gitroom/frontend/components/creatives/use.creatives';
import {
  CreativeIcon,
  isPdf,
  isVideo,
  MediaThumb,
  PlayBadge,
} from '@gitroom/frontend/components/creatives/creatives.ui';

export interface PinPosition {
  mediaIndex: number;
  x: number;
  y: number;
}

// a note on a spot of the media, with its number
export type PinnedNote = CreativeEvent & PinPosition & { pin: number };

const ZOOMS = [1, 1.5, 2, 3];

const Pin: FC<{
  x: number;
  y: number;
  children: ReactNode;
  resolved?: boolean;
  selected?: boolean;
  label?: string;
  onClick?: () => void;
}> = ({ x, y, children, resolved, selected, label, onClick }) => (
  <button
    type="button"
    aria-label={label}
    aria-pressed={selected}
    onClick={(e) => {
      e.stopPropagation();
      onClick?.();
    }}
    style={{ left: `${x * 100}%`, top: `${y * 100}%` }}
    className={clsx(
      'absolute -translate-x-1/2 -translate-y-1/2 w-[28px] h-[28px] rounded-full border-[2px] border-white text-white text-[12px] font-[700] flex items-center justify-center shadow-[0_2px_8px_rgba(0,0,0,0.45)] transition-transform outline-none focus-visible:ring-[3px] focus-visible:ring-btnPrimary',
      resolved ? 'bg-emerald-600' : 'bg-btnPrimary',
      selected && 'scale-[1.25] z-[2]'
    )}
  >
    {children}
  </button>
);

// One image or video at a time, with zoom and the notes pinned on it. The
// panel (a new note, or the picked one) covers the half without the pin
export const CreativeViewer: FC<{
  media: CreativeMedia[];
  index: number;
  onIndex: (index: number) => void;
  notes: PinnedNote[];
  selected?: PinnedNote;
  onSelect: (note?: PinnedNote) => void;
  draft?: PinPosition;
  // no new pins on an older version
  onDraft?: (pin?: PinPosition) => void;
  videoRef?: React.RefObject<HTMLVideoElement>;
  panel?: ReactNode;
  empty: ReactNode;
  // off where more than one is on the page
  arrowKeys?: boolean;
}> = ({
  media,
  index,
  onIndex,
  notes,
  selected,
  onSelect,
  draft,
  onDraft,
  videoRef,
  panel,
  empty,
  arrowKeys = true,
}) => {
  const t = useT();
  const mediaDirectory = useMediaDirectory();
  const { ref, width, height } = useElementSize<HTMLDivElement>();
  const [natural, setNatural] = useState<{
    id: string;
    w: number;
    h: number;
  }>();
  const [zoom, setZoom] = useState(0);
  const image = useRef<HTMLImageElement>(null);
  const current = media[index];
  const video = isVideo(current);
  const pdf = isPdf(current);

  useEffect(() => {
    setZoom(0);
    // a cached image is loaded before React listens to it
    if (image.current?.complete && image.current.naturalWidth) {
      setNatural({
        id: current.id,
        w: image.current.naturalWidth,
        h: image.current.naturalHeight,
      });
    }
  }, [current?.id]);

  const go = useCallback(
    (step: number) => {
      if (media.length > 1) {
        onIndex((index + step + media.length) % media.length);
      }
    },
    [index, media.length, onIndex]
  );

  useEffect(() => {
    if (!arrowKeys) {
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (
        isModalOpen() ||
        /^(INPUT|TEXTAREA|SELECT|VIDEO)$/.test(target?.tagName) ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey
      ) {
        return;
      }
      if (e.key === 'ArrowLeft') {
        go(-1);
      }
      if (e.key === 'ArrowRight') {
        go(1);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [go, arrowKeys]);

  if (!current) {
    return (
      <div className="rounded-[14px] border border-newBorder bg-newBgColorInner">
        {empty}
      </div>
    );
  }

  const size = natural?.id === current.id ? natural : undefined;
  const pad = 24;
  // the whole image in the box, and not bigger than twice its size
  const fit = size
    ? Math.max(0, Math.min((width - pad) / size.w, (height - pad) / size.h, 2))
    : 0;
  const scale = fit * ZOOMS[zoom];
  const pins = notes.filter((p) => p.mediaIndex === index);
  const panelPin = draft || selected;
  const arrow =
    'absolute top-1/2 -translate-y-1/2 z-[3] w-[40px] h-[40px] rounded-full bg-black/55 hover:bg-black/75 text-white flex items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-btnPrimary';

  return (
    <div className="flex flex-col gap-[10px] min-w-0">
      <div className="relative rounded-[14px] border border-newBorder bg-newBgLineColor overflow-hidden h-[clamp(320px,62vh,720px)] mobile:h-[min(56vh,440px)]">
        <div
          ref={ref}
          className="absolute inset-0 overflow-auto flex scrollbar scrollbar-thumb-newSep scrollbar-track-transparent"
        >
          {video ? (
            <video
              key={current.id}
              ref={videoRef}
              src={mediaDirectory.set(current.path)}
              poster={
                current.thumbnail
                  ? mediaDirectory.set(current.thumbnail)
                  : undefined
              }
              controls={true}
              playsInline={true}
              preload="metadata"
              className="w-full h-full object-contain"
            />
          ) : pdf ? (
            <PdfFrame url={mediaDirectory.set(current.path)} />
          ) : (
            <div
              className={clsx(
                'relative m-auto shrink-0',
                onDraft && 'cursor-crosshair',
                !scale && 'opacity-0'
              )}
              style={
                size
                  ? { width: size.w * scale, height: size.h * scale }
                  : undefined
              }
              onClick={(e) => {
                if (!onDraft) {
                  onSelect(undefined);
                  return;
                }
                const box = e.currentTarget.getBoundingClientRect();
                onDraft({
                  mediaIndex: index,
                  x: +((e.clientX - box.left) / box.width).toFixed(4),
                  y: +((e.clientY - box.top) / box.height).toFixed(4),
                });
              }}
            >
              <img
                key={current.id}
                ref={image}
                src={mediaDirectory.set(current.path)}
                alt={current.alt || ''}
                draggable={false}
                onLoad={(e) =>
                  setNatural({
                    id: current.id,
                    w: e.currentTarget.naturalWidth,
                    h: e.currentTarget.naturalHeight,
                  })
                }
                className="w-full h-full rounded-[6px] select-none"
              />
              {pins.map((note) => (
                <Pin
                  key={note.id}
                  x={note.x}
                  y={note.y}
                  resolved={!!note.resolvedAt}
                  selected={selected?.id === note.id}
                  label={`${note.pin}. ${note.message || ''}`}
                  onClick={() =>
                    onSelect(selected?.id === note.id ? undefined : note)
                  }
                >
                  {note.pin}
                </Pin>
              ))}
              {draft?.mediaIndex === index && (
                <Pin x={draft.x} y={draft.y} selected={true}>
                  <CreativeIcon name="plus" size={14} />
                </Pin>
              )}
            </div>
          )}
        </div>
        {media.length > 1 && (
          <>
            <button
              type="button"
              onClick={() => go(-1)}
              aria-label={t('previous', 'Previous')}
              className={clsx(arrow, 'left-[10px]')}
            >
              <CreativeIcon name="left" />
            </button>
            <button
              type="button"
              onClick={() => go(1)}
              aria-label={t('next', 'Next')}
              className={clsx(arrow, 'right-[10px]')}
            >
              <CreativeIcon name="right" />
            </button>
          </>
        )}
        {!video && !pdf && (
          <div className="absolute top-[10px] end-[10px] z-[3] flex items-center rounded-[10px] bg-black/55 text-white text-[12px] font-[600] tabular-nums">
            <button
              type="button"
              disabled={!zoom}
              onClick={() => setZoom(zoom - 1)}
              aria-label={t('zoom_out', 'Zoom out')}
              className="w-[34px] h-[34px] flex items-center justify-center disabled:opacity-40"
            >
              <CreativeIcon name="minus" size={16} />
            </button>
            <button
              type="button"
              onClick={() => setZoom(0)}
              aria-label={t('fit_to_screen', 'Fit to screen')}
              className="min-w-[38px] h-[34px]"
            >
              {ZOOMS[zoom] * 100}%
            </button>
            <button
              type="button"
              disabled={zoom === ZOOMS.length - 1}
              onClick={() => setZoom(zoom + 1)}
              aria-label={t('zoom_in', 'Zoom in')}
              className="w-[34px] h-[34px] flex items-center justify-center disabled:opacity-40"
            >
              <CreativeIcon name="plus" size={16} />
            </button>
          </div>
        )}
        {!!panel && (
          <div
            className={clsx(
              'absolute inset-x-[12px] z-[4] flex justify-center pointer-events-none',
              panelPin && panelPin.y > 0.5 ? 'top-[12px]' : 'bottom-[12px]'
            )}
          >
            <div className="pointer-events-auto w-full max-w-[440px] rounded-[12px] border border-newBorder bg-newBgColorInner text-newTextColor shadow-[0_12px_32px_rgba(5,7,15,0.35)]">
              {panel}
            </div>
          </div>
        )}
      </div>
      {media.length > 1 && (
        <div className="flex gap-[8px] overflow-x-auto p-[2px] scrollbar-none">
          {media.map((item, i) => {
            const open = notes.filter(
              (p) => p.mediaIndex === i && !p.resolvedAt
            ).length;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onIndex(i)}
                aria-label={`${i + 1} / ${media.length}`}
                aria-current={i === index}
                className={clsx(
                  'relative w-[60px] h-[60px] shrink-0 rounded-[9px] overflow-hidden outline-none',
                  i === index
                    ? 'ring-2 ring-btnPrimary dark:ring-newTableTextFocused'
                    : 'opacity-70 hover:opacity-100 focus-visible:ring-2 focus-visible:ring-btnPrimary'
                )}
              >
                <MediaThumb media={item} />
                {isVideo(item) && <PlayBadge size={22} />}
                {!!open && (
                  <span className="absolute top-[3px] end-[3px] min-w-[16px] h-[16px] px-[3px] rounded-full bg-btnPrimary border border-white text-white text-[10px] font-[700] flex items-center justify-center">
                    {open}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
