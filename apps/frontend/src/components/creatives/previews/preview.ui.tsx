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
import { PdfFrame } from '@gitroom/react/helpers/pdf.frame';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { useMediaDirectory } from '@gitroom/react/helpers/use.media.directory';
import {
  ChannelAvatar,
  formatShortDate,
} from '@gitroom/frontend/components/review-links/review.page';
import {
  ClientCreative,
  CreativeMedia,
} from '@gitroom/frontend/components/creatives/use.creatives';
import {
  CreativeIcon,
  isPdf,
  isVideo,
  MediaThumb,
  PlayBadge,
} from '@gitroom/frontend/components/creatives/creatives.ui';

export interface PreviewProps {
  creative: ClientCreative;
  // none = the creative is not for a channel yet
  channel?: ClientCreative['channels'][number];
  // opens a file in the large viewer
  onOpen: (index: number) => void;
}

// width / height, the narrowest and the widest shape the network shows
type Shape = [number, number];

export const PreviewBox: FC<{ children: ReactNode; className?: string }> = ({
  children,
  className,
}) => (
  <div
    className={clsx(
      'flex flex-col gap-[10px] py-[12px] text-newTextColor',
      className
    )}
  >
    {children}
  </div>
);

export const PreviewHead: FC<PreviewProps & { size?: number }> = ({
  creative,
  channel,
  size = 34,
}) => {
  const t = useT();
  if (!channel) {
    return null;
  }
  return (
    <div className="flex items-center gap-[10px] px-[12px]">
      <ChannelAvatar channel={{ ...channel, profile: null }} size={size} />
      <div className="flex-1 min-w-0">
        <div className="text-[14px] leading-[18px] font-[600] truncate">
          {channel.name}
        </div>
        <div className="text-[12px] leading-[16px] text-textItemBlur">
          {creative.publishDate
            ? formatShortDate(creative.publishDate)
            : t('just_now', 'Just now')}
        </div>
      </div>
      <CreativeIcon name="dots" size={18} className="text-textItemBlur" />
    </div>
  );
};

// the caption, cut off as in a feed until someone wants all of it
export const PreviewText: FC<{
  text?: string | null;
  // in front of the text, on the same line
  name?: string;
  className?: string;
}> = ({ text, name, className }) => {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [long, setLong] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setOpen(false);
  }, [text]);
  useEffect(() => {
    const box = ref.current;
    if (!box || open) {
      return;
    }
    const measure = () => setLong(box.scrollHeight > box.clientHeight + 2);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, [text, open]);

  if (!text) {
    return null;
  }
  return (
    <div className={clsx('px-[12px] text-[14px] leading-[20px]', className)}>
      <div
        ref={ref}
        dir="auto"
        className={clsx(
          'whitespace-pre-wrap [overflow-wrap:anywhere]',
          !open && 'line-clamp-3'
        )}
      >
        {!!name && <span className="font-[600]">{name} </span>}
        {text}
      </div>
      {long && (
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          className="text-[13px] font-[500] text-textItemBlur hover:underline"
        >
          {open ? t('caption_less', 'less') : t('caption_more', 'more')}
        </button>
      )}
    </div>
  );
};

const actionIcons = {
  heart: (
    <path d="M12 20s-7.5-4.6-7.5-10.2A4.2 4.2 0 0 1 12 7.4a4.2 4.2 0 0 1 7.5 2.4C19.5 15.4 12 20 12 20Z" />
  ),
  like: (
    <path d="M7.5 11v8.5M4.5 11h3l3.6-6.6a1.8 1.8 0 0 1 3.3 1.2L13.8 9.5h4a2 2 0 0 1 2 2.4l-1.2 6a2 2 0 0 1-2 1.6H4.5V11Z" />
  ),
  comment: (
    <path d="M12 4.5a7.5 7.5 0 1 1-3.6 14.1L4.5 19.5l.9-3.9A7.5 7.5 0 0 1 12 4.5Z" />
  ),
  repost: (
    <path d="m4.5 9 3-3 3 3M7.5 6v9a3 3 0 0 0 3 3h2m7-3-3 3-3-3m3 3V9a3 3 0 0 0-3-3h-2" />
  ),
  send: <path d="M20 4 10.5 13.5M20 4l-5.8 16-3.7-6.5L4 9.8 20 4Z" />,
  share: (
    <path d="M13.5 5.5 20 11.5l-6.5 6v-3.8C8.8 13.7 6 15 4 18c.6-5 3.6-8.4 9.5-8.9V5.5Z" />
  ),
  save: <path d="M6.5 4.5h11v15L12 15.2l-5.5 4.3v-15Z" />,
};

export const ActionIcon: FC<{
  name: keyof typeof actionIcons;
  size?: number;
}> = ({ name, size = 20 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.7"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {actionIcons[name]}
  </svg>
);

// only a hint of how it looks there, nothing to click
export const PreviewActions: FC<{
  actions: { icon: keyof typeof actionIcons; label?: string }[];
  // after a free space
  end?: keyof typeof actionIcons;
  className?: string;
}> = ({ actions, end, className }) => (
  <div
    aria-hidden="true"
    className={clsx(
      'flex items-center px-[12px] text-textItemBlur select-none',
      className
    )}
  >
    {actions.map(({ icon, label }) => (
      <span
        key={icon}
        className="flex items-center gap-[5px] text-[12px] font-[600]"
      >
        <ActionIcon name={icon} />
        {label}
      </span>
    ))}
    {!!end && (
      <span className="ms-auto">
        <ActionIcon name={end} />
      </span>
    )}
  </div>
);

const OpenButton: FC<{ onOpen: () => void }> = ({ onOpen }) => {
  const t = useT();
  const label = t('open_larger', 'Open larger');
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={label}
      title={label}
      className="absolute top-[8px] end-[8px] z-[1] w-[32px] h-[32px] rounded-[8px] bg-black/55 hover:bg-black/75 text-white flex items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-btnPrimary"
    >
      <CreativeIcon name="expand" size={17} />
    </button>
  );
};

// one file, it fills its box
const PreviewFile: FC<{
  media: CreativeMedia;
  contain?: boolean;
  onOpen: () => void;
  onRatio?: (ratio: number) => void;
}> = ({ media, contain, onOpen, onRatio }) => {
  const t = useT();
  const mediaDirectory = useMediaDirectory();
  const image = useRef<HTMLImageElement>(null);
  const fit = clsx(
    'w-full h-full',
    contain ? 'object-contain' : 'object-cover'
  );

  useEffect(() => {
    // a cached image is loaded before React listens to it
    if (image.current?.complete && image.current.naturalHeight) {
      onRatio?.(image.current.naturalWidth / image.current.naturalHeight);
    }
  }, [media.path, onRatio]);

  if (isPdf(media)) {
    return (
      <>
        <PdfFrame url={mediaDirectory.set(media.path)} />
        <OpenButton onOpen={onOpen} />
      </>
    );
  }
  if (isVideo(media)) {
    return (
      <>
        <video
          src={
            mediaDirectory.set(media.path) + (media.thumbnail ? '' : '#t=0.1')
          }
          poster={
            media.thumbnail ? mediaDirectory.set(media.thumbnail) : undefined
          }
          controls={true}
          playsInline={true}
          preload="metadata"
          onLoadedMetadata={({ currentTarget: { videoWidth, videoHeight } }) =>
            videoHeight && onRatio?.(videoWidth / videoHeight)
          }
          className={clsx(fit, 'bg-black')}
        />
        <OpenButton onOpen={onOpen} />
      </>
    );
  }
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={
        media.alt
          ? `${t('open_larger', 'Open larger')}: ${media.alt}`
          : t('open_larger', 'Open larger')
      }
      className="block w-full h-full cursor-zoom-in outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-btnPrimary"
    >
      <img
        ref={image}
        src={mediaDirectory.set(media.path)}
        alt={media.alt || ''}
        loading="lazy"
        draggable={false}
        onLoad={({ currentTarget: { naturalWidth, naturalHeight } }) =>
          naturalHeight && onRatio?.(naturalWidth / naturalHeight)
        }
        className={fit}
      />
    </button>
  );
};

// One file, or several to swipe through. Every one gets the shape of the first
export const PreviewSlides: FC<
  PreviewProps & { shape: Shape; contain?: boolean; className?: string }
> = ({ creative: { media }, onOpen, shape, contain, className }) => {
  const t = useT();
  const [natural, setNatural] = useState(1);
  const [index, setIndex] = useState(0);
  const strip = useRef<HTMLDivElement>(null);
  const first = media[0]?.path;

  useEffect(() => {
    setIndex(0);
    strip.current?.scrollTo({ left: 0 });
  }, [first]);

  const go = useCallback((to: number) => {
    const box = strip.current;
    box?.scrollTo({ left: to * box.clientWidth, behavior: 'smooth' });
  }, []);

  if (!media.length) {
    return null;
  }
  // a square leaves room for a page and the link under it
  const ratio = isPdf(media[0]) ? 1 : natural;
  const arrow =
    'absolute top-1/2 -translate-y-1/2 z-[1] w-[30px] h-[30px] rounded-full bg-black/55 hover:bg-black/75 text-white flex items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-btnPrimary';

  return (
    <div className="flex flex-col gap-[8px]">
      <div
        className={clsx(
          'relative overflow-hidden bg-newBgLineColor',
          className
        )}
        style={{ aspectRatio: Math.min(Math.max(ratio, shape[0]), shape[1]) }}
      >
        <div
          ref={strip}
          dir="ltr"
          onScroll={({ currentTarget: box }) =>
            setIndex(Math.round(box.scrollLeft / (box.clientWidth || 1)))
          }
          className="absolute inset-0 flex overflow-x-auto overflow-y-hidden snap-x snap-mandatory scrollbar-none"
        >
          {media.map((file, i) => (
            <div
              key={`${file.path}-${i}`}
              className="relative w-full h-full shrink-0 snap-center"
            >
              <PreviewFile
                media={file}
                contain={contain}
                onOpen={() => onOpen(i)}
                onRatio={i ? undefined : setNatural}
              />
            </div>
          ))}
        </div>
        {index > 0 && (
          <button
            type="button"
            onClick={() => go(index - 1)}
            aria-label={t('previous', 'Previous')}
            className={clsx(arrow, 'left-[8px]')}
          >
            <CreativeIcon name="left" size={16} />
          </button>
        )}
        {index < media.length - 1 && (
          <button
            type="button"
            onClick={() => go(index + 1)}
            aria-label={t('next', 'Next')}
            className={clsx(arrow, 'right-[8px]')}
          >
            <CreativeIcon name="right" size={16} />
          </button>
        )}
      </div>
      {media.length > 1 && (
        <div
          aria-hidden="true"
          className="flex justify-center gap-[4px] -mb-[4px]"
        >
          {media.map((file, i) => (
            <span
              key={`${file.path}-${i}`}
              className={clsx(
                'w-[6px] h-[6px] rounded-full',
                i === index ? 'bg-newChart1' : 'bg-newSep'
              )}
            />
          ))}
        </div>
      )}
    </div>
  );
};

// One file in its own shape, several next to each other
export const PreviewGrid: FC<
  PreviewProps & { shape: Shape; className?: string }
> = (props) => {
  const t = useT();
  const { creative, onOpen, className } = props;
  const { media } = creative;
  if (media.length < 2) {
    return <PreviewSlides {...props} />;
  }
  const shown = media.slice(0, 4);
  return (
    <div
      className={clsx(
        'grid grid-cols-2 gap-[2px] overflow-hidden',
        shown.length > 2 ? 'grid-rows-2 aspect-square' : 'aspect-[16/10]',
        className
      )}
    >
      {shown.map((file, i) => (
        <button
          key={`${file.path}-${i}`}
          type="button"
          onClick={() => onOpen(i)}
          aria-label={`${t('open_larger', 'Open larger')} ${i + 1} / ${
            media.length
          }`}
          className={clsx(
            'relative min-w-0 min-h-0 overflow-hidden bg-newBgLineColor cursor-zoom-in outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-btnPrimary',
            shown.length === 3 && !i && 'row-span-2'
          )}
        >
          <MediaThumb media={file} className="absolute inset-0" />
          {isVideo(file) && <PlayBadge />}
          {i === 3 && media.length > 4 && (
            <span className="absolute inset-0 bg-black/55 text-white text-[22px] font-[600] flex items-center justify-center">
              +{media.length - 4}
            </span>
          )}
        </button>
      ))}
    </div>
  );
};
