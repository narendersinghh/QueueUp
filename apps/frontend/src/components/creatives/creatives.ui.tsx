'use client';

import React, { FC, ReactNode, useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { MediaImage } from '@gitroom/react/helpers/media.image';
import { PdfTile } from '@gitroom/react/helpers/pdf.frame';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import ImageWithFallback from '@gitroom/react/helpers/image.with.fallback';
import { hasExtension } from '@gitroom/helpers/utils/has.extension';
import { useMediaDirectory } from '@gitroom/react/helpers/use.media.directory';
import { useUser } from '@gitroom/frontend/components/layout/user.context';
import {
  fromUtc,
  newDayjs,
} from '@gitroom/frontend/components/layout/set.timezone';
import { isUSCitizen } from '@gitroom/frontend/components/launches/helpers/isuscitizen.utils';
import { PlatformIcon } from '@gitroom/frontend/components/ui/platform.icon.component';
import {
  clientColor,
  clientInitials,
} from '@gitroom/frontend/components/launches/select.customer';
import {
  ClientBrand,
  CreativeChannel,
  CreativeMedia,
  CreativePerson,
  CreativeStatus,
  CreativeSummary,
} from '@gitroom/frontend/components/creatives/use.creatives';

// the order of the work, from the brief to the calendar
export const STAGES: CreativeStatus[] = [
  'REQUESTED',
  'IN_REVIEW',
  'CHANGES_REQUESTED',
  'APPROVED',
  'SCHEDULED',
];

const STAGE_COLORS: Record<CreativeStatus, { dot: string; badge: string }> = {
  REQUESTED: {
    dot: 'bg-textItemBlur',
    badge: 'bg-newBgLineColor text-textItemBlur',
  },
  IN_REVIEW: {
    dot: 'bg-newChart1',
    badge: 'bg-boxFocused text-textItemFocused',
  },
  CHANGES_REQUESTED: {
    dot: 'bg-amber-500',
    badge: 'bg-amber-500/15 text-amber-800 dark:text-amber-400',
  },
  APPROVED: {
    dot: 'bg-emerald-500',
    badge: 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-400',
  },
  SCHEDULED: {
    dot: 'bg-newChart5',
    badge: 'bg-newBgLineColor text-newTextColor',
  },
};

export const useStages = () => {
  const t = useT();
  const user = useUser();
  return {
    REQUESTED: {
      label: t('creatives_to_make', 'To make'),
      empty: t('creatives_to_make_empty', 'New requests show up here.'),
    },
    IN_REVIEW: {
      label: user?.creativeOnly
        ? t('creatives_in_review', 'In review')
        : t('creatives_to_review', 'To review'),
      empty: user?.creativeOnly
        ? t(
            'creatives_in_review_empty',
            'What you submit waits here for a decision.'
          )
        : t('creatives_to_review_empty', 'Nothing waits for your approval.'),
    },
    CHANGES_REQUESTED: {
      label: t('creatives_needs_changes', 'Needs changes'),
      empty: t(
        'creatives_needs_changes_empty',
        'Creatives sent back with notes show up here.'
      ),
    },
    APPROVED: {
      label: t('creatives_approved', 'Approved'),
      empty: user?.creativeOnly
        ? t('creatives_approved_empty', 'Approved creatives show up here.')
        : t(
            'creatives_approved_empty_manager',
            'Approved creatives wait here to be scheduled.'
          ),
    },
    SCHEDULED: {
      label: t('creatives_scheduled', 'Scheduled'),
      empty: t(
        'creatives_scheduled_empty',
        'Creatives that are on the calendar.'
      ),
    },
  } satisfies Record<CreativeStatus, { label: string; empty: string }>;
};

export const StageDot: FC<{ status: CreativeStatus }> = ({ status }) => (
  <span
    className={clsx(
      'w-[8px] h-[8px] rounded-full shrink-0',
      STAGE_COLORS[status].dot
    )}
  />
);

export const StageBadge: FC<{ status: CreativeStatus }> = ({ status }) => {
  const stages = useStages();
  return (
    <span
      className={clsx(
        'inline-flex items-center h-[24px] px-[10px] rounded-full text-[12px] font-[600] whitespace-nowrap',
        STAGE_COLORS[status].badge
      )}
    >
      {stages[status].label}
    </span>
  );
};

// where it is with the client, next to the stage
export const ClientChip: FC<{ creative: CreativeSummary }> = ({ creative }) => {
  const t = useT();
  if (!creative.clientApproved && !creative.waitingForClient) {
    return null;
  }
  return (
    <span
      className={clsx(
        'flex items-center gap-[4px] font-[600]',
        creative.clientApproved
          ? 'text-emerald-700 dark:text-emerald-400'
          : 'text-textItemFocused'
      )}
    >
      <CreativeIcon
        name={creative.clientApproved ? 'check' : 'clock'}
        size={13}
      />
      {creative.clientApproved
        ? t('approved_by_client', 'Approved by the client')
        : t('step_waiting_client', 'Waiting for the client')}
    </span>
  );
};

export const shortDate = (date: string) =>
  fromUtc(date).format(isUSCitizen() ? 'MMM D' : 'D MMM');

export const fullDate = (date: string) =>
  fromUtc(date).format(isUSCitizen() ? 'MMM D, h:mm A' : 'D MMM, HH:mm');

// still has to be made or approved, and the day it was needed has passed
export const isOverdue = (creative: CreativeSummary) =>
  !!creative.dueDate &&
  !['APPROVED', 'SCHEDULED'].includes(creative.status) &&
  newDayjs().isAfter(fromUtc(creative.dueDate));

export const DueDate: FC<{ creative: CreativeSummary }> = ({ creative }) => {
  const t = useT();
  if (!creative.dueDate || creative.status === 'SCHEDULED') {
    return null;
  }
  const overdue = isOverdue(creative);
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-[4px] whitespace-nowrap',
        overdue && 'text-red-600 dark:text-red-400 font-[600]'
      )}
    >
      <CreativeIcon name="clock" size={13} />
      {overdue
        ? t('creative_was_due', 'Was due {{date}}', {
            date: shortDate(creative.dueDate),
          })
        : t('creative_due', 'Due {{date}}', {
            date: shortDate(creative.dueDate),
          })}
    </span>
  );
};

// the day the post is planned for
export const PublishDate: FC<{ creative: CreativeSummary }> = ({
  creative,
}) => {
  const t = useT();
  if (!creative.publishDate || creative.status === 'SCHEDULED') {
    return null;
  }
  return (
    <span className="inline-flex items-center gap-[4px] whitespace-nowrap">
      <CreativeIcon name="calendar" size={13} />
      {t('creative_posts_on', 'Post on {{date}}', {
        date: fullDate(creative.publishDate),
      })}
    </span>
  );
};

export const PersonAvatar: FC<{ person: CreativePerson; size?: number }> = ({
  person,
  size = 24,
}) => {
  const mediaDirectory = useMediaDirectory();
  const [broken, setBroken] = useState(false);
  return (
    <span
      className="shrink-0 rounded-full bg-boxFocused text-textItemFocused flex items-center justify-center font-[600] overflow-hidden"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.4) }}
      title={person.name}
    >
      {person.picture && !broken ? (
        <img
          src={mediaDirectory.set(person.picture)}
          alt=""
          className="w-full h-full object-cover"
          loading="lazy"
          onError={() => setBroken(true)}
        />
      ) : (
        clientInitials(person.name)
      )}
    </span>
  );
};

export const ClientName: FC<{
  client: CreativeSummary['client'];
  className?: string;
}> = ({ client, className }) => {
  const t = useT();
  return (
    <span className={clsx('flex items-center gap-[6px] min-w-0', className)}>
      <span
        className={clsx(
          'w-[8px] h-[8px] rounded-full shrink-0',
          !client && 'border border-textItemBlur'
        )}
        style={{ backgroundColor: clientColor(client?.id) }}
      />
      <span className="truncate">
        {client?.name || t('no_client', 'No client')}
      </span>
    </span>
  );
};

export const ChannelIcons: FC<{
  channels: CreativeChannel[];
  max?: number;
}> = ({ channels, max = 5 }) => (
  <span className="flex items-center gap-[4px]">
    {channels.slice(0, max).map((channel) => (
      <span key={channel.id} title={channel.name} className="flex">
        <PlatformIcon
          identifier={channel.identifier}
          size={18}
          iconClassName="w-[18px] h-[18px] rounded-[5px]"
        />
      </span>
    ))}
    {channels.length > max && (
      <span className="text-[12px] text-textItemBlur">
        +{channels.length - max}
      </span>
    )}
  </span>
);

export const ChannelAvatar: FC<{ channel: CreativeChannel; size?: number }> = ({
  channel,
  size = 28,
}) => (
  <span
    className="relative shrink-0 flex"
    style={{ width: size, height: size }}
  >
    <ImageWithFallback
      fallbackSrc="/no-picture.jpg"
      src={channel.picture || '/no-picture.jpg'}
      className="rounded-[8px] w-full h-full object-cover"
      alt=""
      width={size}
      height={size}
    />
    <PlatformIcon
      identifier={channel.identifier}
      size={15}
      className="absolute -bottom-[4px] -end-[4px]"
      iconClassName="w-[15px] h-[15px] rounded-[4px] border border-newBgColorInner"
    />
  </span>
);

export const isVideo = (media?: { path: string }) =>
  hasExtension(media?.path, 'mp4');

export const isPdf = (media?: { path: string }) =>
  hasExtension(media?.path, 'pdf');

// a small still of an image or a video, fills its box
export const MediaThumb: FC<{
  media?: CreativeMedia;
  className?: string;
  contain?: boolean;
  // how wide it is shown
  width?: number;
}> = ({ media, className, contain, width = 320 }) => {
  const mediaDirectory = useMediaDirectory();
  const fit = clsx(
    'w-full h-full',
    contain ? 'object-contain' : 'object-cover',
    className
  );
  if (!media) {
    return (
      <span
        className={clsx(
          'w-full h-full flex items-center justify-center text-textItemBlur',
          className
        )}
      >
        <CreativeIcon name="text" size={20} />
      </span>
    );
  }
  if (isPdf(media) && !media.thumbnail) {
    return <PdfTile className={className} />;
  }
  if (isVideo(media) && !media.thumbnail) {
    return (
      <video
        src={mediaDirectory.set(media.path) + '#t=0.1'}
        preload="metadata"
        muted={true}
        playsInline={true}
        className={fit}
      />
    );
  }
  return (
    <MediaImage
      src={mediaDirectory.set(media.thumbnail || media.path)}
      width={width}
      alt={media.alt || ''}
      draggable={false}
      className={fit}
    />
  );
};

export const PlayBadge: FC<{ size?: number }> = ({ size = 36 }) => (
  <span
    className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-black/60 text-white flex items-center justify-center pointer-events-none"
    style={{ width: size, height: size }}
  >
    <svg
      width={size * 0.45}
      height={size * 0.45}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M8 5.5v13a1 1 0 0 0 1.5.86l11-6.5a1 1 0 0 0 0-1.72l-11-6.5A1 1 0 0 0 8 5.5Z" />
    </svg>
  </span>
);

export const CreativeEmpty: FC<{
  icon: keyof typeof iconPaths;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
}> = ({ icon, title, description, children }) => (
  <div className="flex flex-col items-center justify-center text-center gap-[8px] py-[56px] px-[20px]">
    <div className="w-[48px] h-[48px] rounded-[14px] bg-boxFocused text-textItemFocused flex items-center justify-center mb-[8px]">
      <CreativeIcon name={icon} size={24} />
    </div>
    <div className="font-heading text-[18px] leading-[24px] font-[600] text-newTextColor">
      {title}
    </div>
    {!!description && (
      <div className="text-[14px] leading-[21px] text-textItemBlur max-w-[460px]">
        {description}
      </div>
    )}
    {children}
  </div>
);

export const iconButton =
  'w-[36px] h-[36px] shrink-0 rounded-[10px] flex items-center justify-center text-textItemBlur hover:text-newTextColor hover:bg-boxHover transition-colors outline-none focus-visible:ring-2 focus-visible:ring-btnPrimary disabled:opacity-40 disabled:pointer-events-none';

export const CreativeIcon: FC<{
  name: keyof typeof iconPaths;
  size?: number;
  className?: string;
}> = ({ name, size = 18, className }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className={clsx('shrink-0', className)}
  >
    {iconPaths[name]}
  </svg>
);

const iconPaths = {
  sparkle: (
    <path d="M12 3l1.9 5.6a2.4 2.4 0 0 0 1.5 1.5L21 12l-5.6 1.9a2.4 2.4 0 0 0-1.5 1.5L12 21l-1.9-5.6a2.4 2.4 0 0 0-1.5-1.5L3 12l5.6-1.9a2.4 2.4 0 0 0 1.5-1.5L12 3Z" />
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  text: <path d="M5 6.5h14M5 12h14M5 17.5h8" />,
  upload: (
    <path d="M12 16V4.5M7.5 9 12 4.5 16.5 9M4 15.5v2a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3v-2" />
  ),
  image: (
    <>
      <rect x="3.5" y="4" width="17" height="16" rx="3.5" />
      <circle cx="8.7" cy="9.2" r="1.7" />
      <path d="m4 17 4.3-3.8a1.5 1.5 0 0 1 2 0l2.2 2 2.7-2.7a1.5 1.5 0 0 1 2.1 0l3.2 3.2" />
    </>
  ),
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  back: <path d="M19 12H5m6-6-6 6 6 6" />,
  left: <path d="m14.5 6-6 6 6 6" />,
  right: <path d="m9.5 6 6 6-6 6" />,
  search: (
    <>
      <circle cx="11" cy="11" r="6.5" />
      <path d="m20 20-4-4" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  note: (
    <path d="M20.5 11.5a7.5 7.5 0 0 1-7.5 7.5H8l-4.5 2.5V11.5A7.5 7.5 0 0 1 11 4h2a7.5 7.5 0 0 1 7.5 7.5Z" />
  ),
  compare: (
    <>
      <rect x="3.5" y="5" width="7" height="14" rx="2" />
      <rect x="13.5" y="5" width="7" height="14" rx="2" />
    </>
  ),
  restore: (
    <>
      <path d="M4 5v5h5" />
      <path d="M4.6 10A8 8 0 1 1 4 13.5" />
    </>
  ),
  dots: (
    <>
      <circle cx="5.5" cy="12" r="1" fill="currentColor" />
      <circle cx="12" cy="12" r="1" fill="currentColor" />
      <circle cx="18.5" cy="12" r="1" fill="currentColor" />
    </>
  ),
  close: <path d="M6 6l12 12M18 6 6 18" />,
  expand: <path d="M14 4.5h5.5V10M10 19.5H4.5V14M19 5l-6 6M5 19l6-6" />,
  pencil: (
    <path d="M14.5 5.5 18.5 9.5M4 20l1-4.5L16 4.5a2.1 2.1 0 0 1 3 0l.5.5a2.1 2.1 0 0 1 0 3L8.5 19 4 20Z" />
  ),
  calendar: (
    <>
      <rect x="3.5" y="5" width="17" height="15.5" rx="3.5" />
      <path d="M3.5 10h17M8 3v4M16 3v4" />
    </>
  ),
  link: (
    <>
      <path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" />
      <path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" />
    </>
  ),
  download: (
    <path d="M12 4v11m0 0-4-4m4 4 4-4M4 16v1.5a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3V16" />
  ),
  trash: (
    <path d="M4.5 6.5h15M9.5 6.5V4.5h5v2M6.5 6.5l.8 12a2 2 0 0 0 2 1.9h5.4a2 2 0 0 0 2-1.9l.8-12M10 11v5M14 11v5" />
  ),
  people: (
    <>
      <circle cx="9.5" cy="8.5" r="3.5" />
      <path d="M3.5 20a6 6 0 0 1 12 0M16 5.3a3.5 3.5 0 0 1 0 6.4M17.5 14.6a6 6 0 0 1 3.5 5.4" />
    </>
  ),
  copy: (
    <>
      <rect x="8.5" y="8.5" width="12" height="12" rx="3" />
      <path d="M15.5 8.5v-2a3 3 0 0 0-3-3h-6a3 3 0 0 0-3 3v6a3 3 0 0 0 3 3h2" />
    </>
  ),
  send: <path d="M20.5 3.5 10.5 13.5M20.5 3.5l-6 17-4-7-7-4 17-6Z" />,
};

// the logos of a client. With two, each is shown on what it is made for
export const brandLogos = ({ logo, logoDark }: ClientBrand) =>
  [
    { media: logo, background: 'bg-white' },
    { media: logoDark, background: 'bg-black' },
  ].flatMap(({ media, background }) =>
    media
      ? [
          {
            media,
            background:
              logo && logoDark && `${background} rounded-[4px] px-[4px]`,
          },
        ]
      : []
  );

// if a text is cut by its line-clamp, so "read more" only shows when needed
export const useReadMore = (text: string) => {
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

  return { ref, open, setOpen, long };
};

// A long text on a card: the first 4 lines, the rest after "Read more"
export const ReadMore: FC<{ text: string; label: string }> = ({
  text,
  label,
}) => {
  const t = useT();
  const { ref, open, setOpen, long } = useReadMore(text);
  const action = open ? t('read_less', 'Read less') : t('read_more', 'Read more');
  return (
    <div>
      <div
        ref={ref}
        className={clsx(
          'text-[14px] leading-[21px] text-newTextColor whitespace-pre-wrap [overflow-wrap:anywhere]',
          !open && 'line-clamp-4'
        )}
      >
        {text}
      </div>
      {long && (
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          aria-label={`${action}: ${label}`}
          className="mt-[4px] min-h-[24px] mobile:min-h-[44px] mobile:-my-[6px] text-[13px] font-[600] text-newTableTextFocused hover:underline"
        >
          {action}
        </button>
      )}
    </div>
  );
};
