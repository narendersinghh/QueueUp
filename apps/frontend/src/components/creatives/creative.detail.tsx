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
import copy from 'copy-to-clipboard';
import { uniq } from 'lodash';
import Link from 'next/link';
import { useClickOutside } from '@mantine/hooks';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { Button } from '@gitroom/react/form/button';
import { useToaster } from '@gitroom/react/toaster/toaster';
import { deleteDialog } from '@gitroom/react/helpers/delete.dialog';
import { useMediaDirectory } from '@gitroom/react/helpers/use.media.directory';
import {
  fromUtc,
  newDayjs,
} from '@gitroom/frontend/components/layout/set.timezone';
import { useUser } from '@gitroom/frontend/components/layout/user.context';
import {
  isModalOpen,
  useModals,
} from '@gitroom/frontend/components/layout/new-modal';
import {
  ClientBrand,
  CreativeDetail,
  CreativeEvent,
  CreativePost,
  useClientBrand,
  useCreative,
  useCreativeAction,
  useCreativeClients,
  useCreatives,
  useCreativesSettings,
} from '@gitroom/frontend/components/creatives/use.creatives';
import {
  brandLogos,
  ChannelAvatar,
  ClientChip,
  ClientName,
  CreativeEmpty,
  CreativeIcon,
  ChannelIcons,
  DueDate,
  PublishDate,
  fullDate,
  shortDate,
  iconButton,
  isPdf,
  isVideo,
  PersonAvatar,
  StageBadge,
} from '@gitroom/frontend/components/creatives/creatives.ui';
import {
  CreativeViewer,
  PinnedNote,
  PinPosition,
} from '@gitroom/frontend/components/creatives/creative.viewer';
import {
  CompareVersions,
  VersionStrip,
} from '@gitroom/frontend/components/creatives/creative.versions';
import {
  ChangeList,
  CreativeTimeline,
  NoteBox,
} from '@gitroom/frontend/components/creatives/creative.timeline';
import { Caption } from '@gitroom/frontend/components/creatives/creative.caption';
import { ScheduleCreative } from '@gitroom/frontend/components/creatives/creative.schedule';
import { useSendToClient } from '@gitroom/frontend/components/creatives/client.link';
import { useCreativeForms } from '@gitroom/frontend/components/creatives/creative.form';

// The rarely used actions of a creative
const CreativeMenu: FC<{ creative: CreativeDetail; onClose: () => void }> = ({
  creative,
  onClose,
}) => {
  const t = useT();
  const user = useUser();
  const toaster = useToaster();
  const save = useCreativeAction();
  const forms = useCreativeForms();
  const mediaDirectory = useMediaDirectory();
  const [open, setOpen] = useState(false);
  const ref = useClickOutside(() => setOpen(false));
  const manager = !user?.creativeOnly;
  const decided = ['APPROVED', 'SCHEDULED'].includes(creative.status);
  // designers and content creators change their own work, until it is approved
  const canChange = manager || (!decided && creative.createdBy.id === user?.id);

  const items: {
    label: string;
    icon: 'pencil' | 'link' | 'download' | 'upload' | 'restore' | 'trash';
    danger?: boolean;
    hide?: boolean;
    run: () => void;
  }[] = [
    {
      label: t('edit_details', 'Edit details'),
      icon: 'pencil',
      hide: !canChange,
      run: () => forms.editCreative(creative),
    },
    {
      label: manager
        ? t('edit_caption_or_files', 'Edit caption or files')
        : t('upload_new_version', 'Upload new version'),
      icon: 'upload',
      // the other stages have it as a button
      hide:
        creative.status !== 'APPROVED' &&
        !(manager && creative.status === 'IN_REVIEW'),
      run: () => forms.newVersion(creative, () => {}),
    },
    {
      label: t('copy_link', 'Copy link'),
      icon: 'link',
      run: () => {
        copy(`${window.location.origin}/creatives?creative=${creative.id}`);
        toaster.show(t('link_copied_to_clipboard', 'Link copied to clipboard'));
      },
    },
    {
      label:
        creative.media.length > 1
          ? t('download_files', 'Download files')
          : t('download_file', 'Download file'),
      icon: 'download',
      hide: !creative.media.length,
      run: () => {
        for (const media of creative.media) {
          const link = document.createElement('a');
          link.href = mediaDirectory.set(media.path);
          link.download = '';
          link.target = '_blank';
          link.click();
        }
      },
    },
    {
      label: t('reopen_for_review', 'Open again for review'),
      icon: 'restore',
      hide: !manager || !decided,
      run: async () => {
        if (
          creative.status === 'SCHEDULED' &&
          creative.posts?.some((p) => p.state === 'QUEUE') &&
          !(await deleteDialog(
            t(
              'reopen_scheduled_confirm',
              'The post stays on the calendar and still goes out as it is. Delete it there if it should not, or it can be posted twice.'
            ),
            t('reopen_for_review', 'Open again for review')
          ))
        ) {
          return;
        }
        if (await save('POST', `/${creative.id}/reopen`)) {
          toaster.show(t('creative_reopened', 'Open for review again'));
        }
      },
    },
    {
      label: t('delete', 'Delete'),
      icon: 'trash',
      danger: true,
      hide: !canChange,
      run: async () => {
        if (
          !(await deleteDialog(
            t(
              'delete_creative_confirm',
              'This deletes the creative with its versions and notes.'
            ),
            t('delete_creative', 'Delete creative'),
            t('delete_creative_title', 'Delete this creative?'),
            t('keep_it', 'Keep it'),
            true
          ))
        ) {
          return;
        }
        if (await save('DELETE', `/${creative.id}`)) {
          onClose();
        }
      },
    },
  ];

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-label={t('more_actions', 'More actions')}
        aria-haspopup="menu"
        aria-expanded={open}
        className={iconButton}
      >
        <CreativeIcon name="dots" size={20} />
      </button>
      {open && (
        <div
          role="menu"
          className="absolute end-0 top-[42px] z-[30] min-w-[220px] p-[6px] flex flex-col rounded-[12px] border border-newBorder bg-newBgColorInner shadow-menu"
        >
          {items
            .filter((item) => !item.hide)
            .map((item) => (
              <button
                key={item.label}
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  item.run();
                }}
                className={clsx(
                  'h-[38px] px-[10px] rounded-[8px] flex items-center gap-[10px] text-[14px] font-[500] text-start hover:bg-boxHover',
                  item.danger
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-newTextColor'
                )}
              >
                <CreativeIcon name={item.icon} size={17} />
                {item.label}
              </button>
            ))}
        </div>
      )}
    </div>
  );
};

// where and when it goes out, with a link once it is live
const PostResults: FC<{ posts: CreativePost[] }> = ({ posts }) => {
  const t = useT();
  return (
    <div className="flex flex-wrap gap-x-[16px] gap-y-[6px] mt-[6px] text-[13px] text-textItemBlur">
      {posts.map((post) => (
        <span key={post.id} className="inline-flex items-center gap-[6px]">
          <ChannelIcons channels={[post.channel]} max={1} />
          <span className="text-newTextColor">{post.channel.name}</span>
          {post.state === 'PUBLISHED' && post.releaseURL?.startsWith('http') ? (
            <a
              href={post.releaseURL.split(',')[0]}
              target="_blank"
              rel="noreferrer"
              className="font-[600] text-newTableTextFocused hover:underline"
            >
              {t('view_live_post', 'View post')}
            </a>
          ) : post.state === 'PUBLISHED' ? (
            t('step_posted', 'Posted')
          ) : post.state === 'ERROR' ? (
            <span className="font-[600] text-red-600 dark:text-red-400">
              {t('failed', 'Failed')}
            </span>
          ) : post.state === 'DRAFT' ? (
            t('draft', 'Draft')
          ) : (
            fullDate(post.publishDate)
          )}
        </span>
      ))}
    </div>
  );
};

// What has to happen now, and the buttons that do it
const NextStep: FC<{
  creative: CreativeDetail;
  onChanged: () => void;
  askForChanges: () => void;
}> = ({ creative, onChanged, askForChanges }) => {
  const t = useT();
  const user = useUser();
  const save = useCreativeAction();
  const toaster = useToaster();
  const forms = useCreativeForms();
  const sendToClient = useSendToClient();
  const [approving, setApproving] = useState(false);
  const [sending, setSending] = useState(false);
  const manager = !user?.creativeOnly;
  const posts = creative.posts || [];
  const maker = creative.assignees.length
    ? creative.assignees.map((p) => p.name).join(', ')
    : creative.createdBy.name;

  const approve = useCallback(async () => {
    setApproving(true);
    const done = await save('POST', `/${creative.id}/approve`, {
      version: creative.version,
    });
    setApproving(false);
    if (done) {
      toaster.show(t('creative_approved', 'Approved. You can schedule it now'));
    }
    onChanged();
  }, [creative, save, toaster, onChanged, t]);

  const upload = (secondary?: boolean, label?: string) => (
    <Button
      secondary={secondary}
      onClick={() => forms.newVersion(creative, onChanged)}
    >
      {label || t('upload_new_version', 'Upload new version')}
    </Button>
  );
  const approveButton = (secondary?: boolean) => (
    <Button secondary={secondary} loading={approving} onClick={approve}>
      {secondary
        ? t('approve_anyway', 'Approve anyway')
        : t('approve', 'Approve')}
    </Button>
  );

  // the client sees it at once, so a version no manager has seen is asked about
  const mayGoToClient = async () =>
    manager ||
    creative.status !== 'IN_REVIEW' ||
    (await deleteDialog(
      t('send_unchecked_hint', 'The client sees it at once.'),
      t('send_to_client', 'Send to client'),
      t(
        'send_unchecked_title',
        'Send to {{client}} before your manager has checked it?',
        {
          client: creative.client?.name,
          interpolation: { escapeValue: false },
        }
      ),
      t('wait_for_review', 'Wait for review')
    ));

  // shows managers the link again when it was sent before
  const clientButton = () =>
    !!creative.client &&
    creative.canSendToClient &&
    (manager || !creative.waitingForClient) && (
      <Button
        secondary={true}
        loading={sending}
        onClick={async () => {
          if (!(await mayGoToClient())) {
            return;
          }
          setSending(true);
          await sendToClient(creative);
          setSending(false);
        }}
      >
        {creative.waitingForClient
          ? t('page_of_client', 'Link to the client’s page')
          : t('send_to_client', 'Send to client')}
      </Button>
    );
  const waitingForClient = {
    title: t('step_waiting_client', 'Waiting for the client'),
    hint: manager
      ? t(
          'step_waiting_client_review_hint',
          'You get a notification once they answer. You can also decide for them.'
        )
      : t(
          'step_waiting_client_team_hint',
          'You get a notification once they answer.'
        ),
  };

  const steps: Record<
    CreativeDetail['status'],
    { title: string; hint?: string; buttons?: ReactNode }
  > = {
    REQUESTED: manager
      ? {
          title: creative.assignees.length
            ? t('step_waiting_first', 'Waiting for the first version')
            : t('step_waiting_anyone', 'Waiting for someone to make it'),
          hint: creative.assignees.length
            ? maker
            : t(
                'step_waiting_anyone_hint',
                'Choose a person in Edit details, or upload it yourself.'
              ),
          buttons: upload(true, t('upload_creative_short', 'Upload it')),
        }
      : {
          title: t('step_make_it', 'Make this one'),
          hint: t(
            'step_make_it_hint',
            'Read the brief, then upload your first version.'
          ),
          buttons: upload(false, t('upload_creative', 'Upload your creative')),
        },
    IN_REVIEW: manager
      ? {
          title: t('step_does_it_look_right', 'Does it look right?'),
          hint: !creative.media.length
            ? undefined
            : isVideo(creative.media[0])
            ? t(
                'step_does_it_look_right_video_hint',
                'Watch it, then approve it or say what should change.'
              )
            : isPdf(creative.media[0])
            ? t(
                'step_does_it_look_right_pdf_hint',
                'Read it, then approve it or say what should change, with the page number.'
              )
            : t(
                'step_does_it_look_right_hint',
                'Click a spot on the image to leave a note there.'
              ),
          buttons: (
            <>
              {clientButton()}
              <Button secondary={true} onClick={askForChanges}>
                {t('ask_for_changes', 'Ask for changes')}
              </Button>
              {approveButton()}
            </>
          ),
          ...(creative.waitingForClient ? waitingForClient : {}),
        }
      : {
          title: t('step_waiting_review', 'Waiting for review'),
          hint: t(
            'step_waiting_review_hint',
            'You get a notification once there is a decision.'
          ),
          buttons: (
            <>
              {upload(true)}
              {clientButton()}
            </>
          ),
          ...(creative.waitingForClient ? waitingForClient : {}),
        },
    CHANGES_REQUESTED: manager
      ? {
          title: t('step_waiting_changes', 'Waiting for changes'),
          hint: maker,
          buttons: (
            <>
              {upload(true)}
              {approveButton(true)}
            </>
          ),
        }
      : {
          title: t('step_make_changes', 'Make the changes'),
          hint: t(
            'step_make_changes_hint',
            'Fix the notes, then upload a new version.'
          ),
          buttons: upload(),
        },
    APPROVED: manager
      ? {
          title: creative.clientApproved
            ? t('step_client_approved', 'The client approved it, ready to post')
            : creative.waitingForClient
            ? t('step_waiting_client', 'Waiting for the client')
            : t('step_approved', 'Approved, ready to post'),
          hint: creative.waitingForClient
            ? t(
                'step_waiting_client_hint',
                'It is on the approval page of the client. You can also schedule it without waiting.'
              )
            : t(
                'step_approved_hint',
                'The post editor opens with everything filled in.'
              ),
          buttons: (
            <>
              {clientButton()}
              <ScheduleCreative creative={creative} />
            </>
          ),
        }
      : {
          title: creative.clientApproved
            ? t(
                'step_client_approved_creative',
                'The client approved it. Well done!'
              )
            : t('step_approved_creative', 'Approved. Well done!'),
          hint: t(
            'step_approved_creative_hint',
            'It is scheduled next, there is nothing left to do.'
          ),
          ...(creative.waitingForClient ? waitingForClient : {}),
          buttons: clientButton(),
        },
    SCHEDULED: {
      title: creative.postDeleted
        ? t('step_post_deleted', 'The post was deleted')
        : posts.length && posts.every((p) => p.state === 'PUBLISHED')
        ? t('step_posted', 'Posted')
        : posts.some((p) => p.state === 'ERROR')
        ? t('step_post_failed', 'Could not be posted everywhere')
        : t('step_scheduled', 'On the calendar'),
      hint: creative.postDeleted
        ? manager
          ? t(
              'step_post_deleted_hint',
              'Open the creative again below to schedule it once more.'
            )
          : undefined
        : posts.length
        ? undefined
        : manager
        ? undefined
        : t('step_scheduled_hint', 'There is nothing left to do.'),
      buttons: manager && (
        <Link
          href="/launches"
          className="h-[40px] px-[18px] rounded-[10px] border border-btnBorder bg-btnSimple hover:bg-btnHover flex items-center justify-center text-[14px] font-[600] text-newTextColor"
        >
          {t('open_calendar', 'Open calendar')}
        </Link>
      ),
    },
  };
  const step = steps[creative.status];

  return (
    <div
      className={clsx(
        'rounded-[14px] border border-newBorder bg-newBgColorInner px-[18px] py-[14px] flex items-center gap-[16px]',
        'mobile:flex-col mobile:items-stretch mobile:gap-[10px] mobile:px-[16px] mobile:py-[12px]',
        // on phones the buttons stay at hand at the bottom
        !!step.buttons &&
          'mobile:order-last mobile:sticky mobile:bottom-[calc(70px+env(safe-area-inset-bottom))] mobile:z-[10] mobile:shadow-[0_8px_28px_rgba(5,7,15,0.22)]'
      )}
    >
      <div className="flex-1 min-w-0">
        <div className="font-heading text-[16px] leading-[22px] font-[600] text-newTextColor">
          {step.title}
        </div>
        {!!step.hint && (
          <div className="text-[13px] leading-[19px] text-textItemBlur">
            {step.hint}
          </div>
        )}
        {!!posts.length && <PostResults posts={posts} />}
      </div>
      {!!step.buttons && (
        <div className="flex shrink-0 gap-[8px] mobile:flex-wrap mobile:[&>*]:flex-1 mobile:[&>*]:px-[8px] mobile:[&>*]:whitespace-nowrap">
          {step.buttons}
        </div>
      )}
    </div>
  );
};

const InfoCard: FC<{
  title: string;
  children: ReactNode;
  action?: ReactNode;
}> = ({ title, children, action }) => (
  <section className="rounded-[14px] border border-newBorder bg-newBgColorInner p-[16px] flex flex-col gap-[10px]">
    <div className="flex items-center gap-[8px] min-h-[20px]">
      <h3 className="flex-1 min-w-0 text-[14px] font-[600] text-newTextColor">
        {title}
      </h3>
      {action}
    </div>
    {children}
  </section>
);

const infoText =
  'text-[14px] leading-[21px] text-newTextColor whitespace-pre-wrap [overflow-wrap:anywhere]';

// the logo to download, the colours to copy and the names of the fonts
const BrandKit: FC<{ brand: ClientBrand }> = ({ brand }) => {
  const t = useT();
  const toaster = useToaster();
  const mediaDirectory = useMediaDirectory();
  const fonts = uniq([brand.headingFont, brand.textFont].filter((p) => p));
  return (
    <div className="flex flex-wrap items-center gap-[8px] text-[13px] text-newTextColor">
      {brandLogos(brand).map(({ media, background }, index) => (
        <a
          key={index}
          href={mediaDirectory.set(media.path)}
          download=""
          target="_blank"
          rel="noreferrer"
          title={t('download_logo', 'Download the logo')}
          aria-label={t('download_logo', 'Download the logo')}
          className="h-[36px] px-[8px] rounded-[10px] border border-btnBorder bg-btnSimple hover:bg-btnHover flex items-center gap-[6px] text-textItemBlur"
        >
          <img
            src={mediaDirectory.set(media.path)}
            alt=""
            className={clsx('h-[24px] max-w-[90px] object-contain', background)}
          />
          <CreativeIcon name="download" size={15} />
        </a>
      ))}
      {brand.colors.map((color, index) => (
        <button
          key={index}
          type="button"
          title={t('copy_color', 'Copy the colour code')}
          onClick={() => {
            copy(color);
            toaster.show(t('copied', 'Copied'));
          }}
          className="h-[36px] px-[8px] rounded-[10px] border border-btnBorder bg-btnSimple hover:bg-btnHover flex items-center gap-[6px] uppercase tabular-nums"
        >
          <span
            style={{ backgroundColor: color }}
            className="w-[18px] h-[18px] rounded-full border border-newSep"
          />
          {color}
        </button>
      ))}
      {!!fonts.length && (
        <span className="w-full text-textItemBlur">
          {t('fonts', 'Fonts')}:{' '}
          <span className="text-newTextColor">{fonts.join(', ')}</span>
        </span>
      )}
    </div>
  );
};

// the client of the creative, to keep its brand at hand
const BrandCard: FC<{ creative: CreativeDetail }> = ({ creative }) => {
  const t = useT();
  const user = useUser();
  const forms = useCreativeForms();
  const { data } = useCreativeClients();
  const client = data?.clients?.find((p) => p.id === creative.client?.id);
  const { data: brand } = useClientBrand(creative.client?.id || '');
  const hasBrand = !!(
    brand?.logo ||
    brand?.logoDark ||
    brand?.colors.length ||
    brand?.headingFont ||
    brand?.textFont
  );
  if (
    !client ||
    (user?.creativeOnly && !client.brandNotes && !client.about && !hasBrand)
  ) {
    return null;
  }
  return (
    <InfoCard
      title={client.name}
      action={
        !user?.creativeOnly && (
          <button
            type="button"
            onClick={() => forms.editClient(client)}
            className="text-[13px] font-[600] text-newTableTextFocused hover:underline"
          >
            {client.brandNotes || hasBrand
              ? t('edit', 'Edit')
              : t('add_brand_notes', 'Add brand notes')}
          </button>
        )
      }
    >
      {!!brand && hasBrand && <BrandKit brand={brand} />}
      {!!client.about && (
        <div className="text-[13px] leading-[20px] text-textItemBlur whitespace-pre-wrap [overflow-wrap:anywhere]">
          {client.about}
        </div>
      )}
      {!!client.brandNotes && (
        <div className={infoText}>{client.brandNotes}</div>
      )}
      {!client.about && !client.brandNotes && !hasBrand && (
        <div className="text-[13px] leading-[20px] text-textItemBlur">
          {t(
            'brand_notes_empty',
            'Colours, fonts and tone of this client help designers get it right the first time.'
          )}
        </div>
      )}
    </InfoCard>
  );
};

// the last two weeks before the files of a creative nobody touches are deleted
const FilesReminder: FC<{ creative: CreativeDetail }> = ({ creative }) => {
  const t = useT();
  const { data } = useCreativesSettings();
  const last = [creative.updatedAt, creative.events.at(-1)?.createdAt || '']
    .sort()
    .at(-1)!;
  const removal = fromUtc(last).add(data?.retentionDays || 0, 'day');
  if (
    !data?.retentionDays ||
    !creative.versions.some((p) => p.media.length) ||
    // short periods would always show it
    data.retentionDays <= 14 ||
    removal.isAfter(newDayjs().add(14, 'day')) ||
    (creative.publishDate && fromUtc(creative.publishDate).isAfter(removal))
  ) {
    return null;
  }
  return (
    <div className="rounded-[12px] border border-amber-500/30 bg-amber-500/10 px-[14px] py-[10px] text-[13px] leading-[19px] text-newTextColor">
      {t(
        'files_reminder',
        'The images and videos of this creative are deleted around {{date}}, because nobody changed it for a long time, unless a post still needs them. Download them, or add a comment to keep them longer.',
        { date: shortDate(removal.utc().format('YYYY-MM-DDTHH:mm:ss')) }
      )}
    </div>
  );
};

// the next creative that waits for the manager
const NextToReview: FC<{ current: string; onOpen: (id: string) => void }> = ({
  current,
  onOpen,
}) => {
  const t = useT();
  const { data } = useCreatives('IN_REVIEW', {});
  // the ones with the client wait for somebody else
  const others = (data?.creatives || []).filter(
    (p) => p.id !== current && !p.waitingForClient
  );
  if (!others.length) {
    return null;
  }
  return (
    <button
      type="button"
      onClick={() => onOpen(others[0].id)}
      className="h-[36px] px-[12px] rounded-[10px] flex items-center gap-[6px] text-[13px] font-[600] text-newTableTextFocused hover:bg-boxHover whitespace-nowrap"
    >
      {t('next_to_review', 'Next to review')} ({others.length})
      <CreativeIcon name="right" size={16} />
    </button>
  );
};

export const CreativePage: FC<{
  id: string;
  onClose: () => void;
  onOpen: (id: string) => void;
}> = ({ id, onClose, onOpen }) => {
  const t = useT();
  const user = useUser();
  const modals = useModals();
  const save = useCreativeAction();
  const toaster = useToaster();
  const { data: creative, error, isLoading } = useCreative(id);
  const manager = !user?.creativeOnly;

  // the version in view, 0 is always the current one
  const [older, setOlder] = useState(0);
  const [compare, setCompare] = useState(false);
  const [index, setIndex] = useState(0);
  const [draft, setDraft] = useState<PinPosition>();
  const [selected, setSelected] = useState('');
  const [restoring, setRestoring] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const top = useRef<HTMLDivElement>(null);

  const view = useCallback((number: number) => {
    setOlder(number);
    setIndex(0);
    setDraft(undefined);
    setSelected('');
    setCompare(false);
  }, []);
  const viewCurrent = useCallback(() => view(0), [view]);

  // a version that came in while it was open is shown from its first file
  useEffect(() => {
    setIndex(0);
    setDraft(undefined);
    setSelected('');
  }, [creative?.version]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (
        e.key !== 'Escape' ||
        isModalOpen() ||
        /^(INPUT|TEXTAREA|SELECT)$/.test(target?.tagName)
      ) {
        return;
      }
      if (draft || selected) {
        setDraft(undefined);
        setSelected('');
      } else if (older) {
        viewCurrent();
      } else {
        onClose();
      }
    };
    // before the modals close on the same key
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [draft, selected, older, onClose, viewCurrent]);

  // the notes on the media, numbered per version
  const pinned = useMemo(() => {
    const numbers: Record<number, number> = {};
    return (creative?.events || [])
      .filter(
        (p) =>
          typeof p.x === 'number' &&
          typeof p.y === 'number' &&
          typeof p.mediaIndex === 'number'
      )
      .map((p) => ({
        ...p,
        pin: (numbers[p.version] = (numbers[p.version] || 0) + 1),
      })) as PinnedNote[];
  }, [creative?.events]);
  const pinOf = useCallback(
    (event: CreativeEvent) => pinned.find((p) => p.id === event.id)?.pin,
    [pinned]
  );

  // opens the version and the file a note is on
  const show = useCallback(
    (event: CreativeEvent) => {
      if (!creative?.versions.some((p) => p.number === event.version)) {
        toaster.show(
          t('version_not_kept', 'That version is not kept anymore'),
          'warning'
        );
        return;
      }
      view(event.version === creative.version ? 0 : event.version);
      setIndex(event.mediaIndex || 0);
      setSelected(event.id);
      top.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    },
    [creative, toaster, view, t]
  );

  if (!creative) {
    return (
      <div className="flex-1 min-w-0 bg-newBgColor p-[24px] mobile:p-[14px]">
        {isLoading ? (
          <div
            className="max-w-[1320px] mx-auto flex flex-col gap-[16px]"
            aria-busy="true"
          >
            <div className="h-[36px] w-[40%] rounded-[10px] bg-newBgLineColor animate-pulse" />
            <div className="h-[68px] rounded-[14px] bg-newBgLineColor animate-pulse" />
            <div className="h-[60vh] rounded-[14px] bg-newBgLineColor animate-pulse" />
          </div>
        ) : (
          <CreativeEmpty
            icon="image"
            title={
              error?.message === '404'
                ? t('creative_not_found', 'This creative is not here')
                : t('creative_not_loaded', 'Could not open this creative')
            }
            description={
              error?.message === '404'
                ? t(
                    'creative_not_found_hint',
                    'It was deleted, or it belongs to a client you do not work for.'
                  )
                : t('try_again_later', 'Please try again in a moment.')
            }
          >
            <Button className="mt-[12px]" onClick={onClose}>
              {t('back_to_creatives', 'Back to creatives')}
            </Button>
          </CreativeEmpty>
        )}
      </div>
    );
  }

  const current = creative.versions[0];
  const viewed = creative.versions.find((p) => p.number === older) || current;
  const isOlder = !!viewed && viewed.number !== creative.version;
  const media = viewed?.media || [];
  const notes = pinned.filter((p) => p.version === viewed?.number);
  const selectedNote = notes.find((p) => p.id === selected);
  const canAsk =
    manager &&
    ['IN_REVIEW', 'CHANGES_REQUESTED', 'APPROVED'].includes(creative.status);
  const stamp = isVideo(media[index])
    ? () => {
        const time = Math.floor(video.current?.currentTime || 0);
        return `[${Math.floor(time / 60)}:${String(time % 60).padStart(
          2,
          '0'
        )}]`;
      }
    : undefined;

  const requestChanges = async (message: string, pin?: PinPosition) => {
    const saved = await save('POST', `/${creative.id}/changes`, {
      message,
      version: creative.version,
      ...pin,
    });
    if (saved) {
      toaster.show(t('changes_requested', 'Sent back with your note'));
      setDraft(undefined);
    }
    return !!saved;
  };

  const askForChanges = () => {
    const modalId = 'creative-changes';
    modals.openModal({
      id: modalId,
      title: t('what_should_change', 'What should be changed?'),
      size: 520,
      children: (
        <NoteBox
          autoFocus={true}
          draftKey={`changes-${creative.id}`}
          placeholder={t(
            'what_should_change_placeholder',
            'Be specific, e.g. "Use the blue logo and make the date bigger"'
          )}
          stamp={stamp}
          onCancel={() => modals.closeById(modalId)}
          actions={[
            {
              label: t('send_back', 'Send back'),
              onSend: async (message) => {
                const saved = await requestChanges(message);
                // what was typed stays when it could not be saved
                if (saved) {
                  modals.closeById(modalId);
                }
                return saved;
              },
            },
          ]}
        />
      ),
    });
  };

  const restore = async () => {
    if (
      creative.status === 'APPROVED' &&
      !(await deleteDialog(
        t(
          'restore_approved_confirm',
          'This creative is approved. Another version has to be approved again.'
        ),
        t('restore_this_version', 'Restore this version')
      ))
    ) {
      return;
    }
    setRestoring(true);
    const saved = await save(
      'POST',
      `/${creative.id}/versions/${viewed.number}/restore`
    );
    setRestoring(false);
    if (saved) {
      viewCurrent();
      toaster.show(t('version_restored', 'Restored, it is in review again'));
    }
  };

  const panel = draft ? (
    <NoteBox
      key={`${draft.mediaIndex}-${draft.x}-${draft.y}`}
      autoFocus={true}
      draftKey={`pin-${creative.id}`}
      placeholder={
        canAsk
          ? t('what_should_change_here', 'What should change here?')
          : t('comment_on_this_spot', 'Comment on this spot')
      }
      onCancel={() => setDraft(undefined)}
      actions={[
        {
          label: canAsk ? t('just_comment', 'Just comment') : t('send', 'Send'),
          secondary: canAsk,
          onSend: async (message) => {
            const saved = await save('POST', `/${creative.id}/comments`, {
              message,
              ...draft,
            });
            if (saved) {
              setDraft(undefined);
            }
            return !!saved;
          },
        },
        ...(canAsk
          ? [
              {
                label: t('ask_for_this_change', 'Ask for this change'),
                onSend: (message: string) => requestChanges(message, draft),
              },
            ]
          : []),
      ]}
    />
  ) : selectedNote ? (
    <div className="p-[12px] flex items-start gap-[10px]">
      <PersonAvatar person={selectedNote.createdBy} size={26} />
      <div className="flex-1 min-w-0 text-[14px] leading-[20px]">
        <div className="text-[12px] text-textItemBlur">
          {selectedNote.createdBy.name}
        </div>
        <div className="whitespace-pre-wrap [overflow-wrap:anywhere] max-h-[120px] overflow-y-auto">
          {selectedNote.message}
        </div>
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
  ) : undefined;

  const small = '!h-[34px] !px-[12px] !text-[13px]';

  return (
    <div className="flex-1 min-w-0 bg-newBgColor p-[24px] pt-[16px] mobile:p-[14px]">
      <div className="max-w-[1320px] mx-auto flex flex-col gap-[16px]">
        <div className="flex items-start gap-[10px]">
          <button
            type="button"
            onClick={onClose}
            aria-label={t('back_to_creatives', 'Back to creatives')}
            className={clsx(iconButton, '-ms-[8px]')}
          >
            <CreativeIcon name="back" size={20} className="rtl:rotate-180" />
          </button>
          <div className="flex-1 min-w-0 flex flex-col gap-[6px] pt-[4px]">
            <h2 className="font-heading text-[20px] leading-[27px] font-[650] text-newTextColor [overflow-wrap:anywhere]">
              {creative.title}
            </h2>
            <div className="flex flex-wrap items-center gap-x-[14px] gap-y-[8px] text-[13px] text-textItemBlur">
              <StageBadge status={creative.status} />
              <ClientChip creative={creative} />
              <ClientName client={creative.client} />
              {creative.assignees.map((person) => (
                <span key={person.id} className="flex items-center gap-[6px]">
                  <PersonAvatar person={person} size={20} />
                  {person.name}
                </span>
              ))}
              <DueDate creative={creative} />
              <PublishDate creative={creative} />
            </div>
          </div>
          <div className="flex items-center gap-[4px]">
            {manager && (
              <div className="mobile:hidden">
                <NextToReview current={creative.id} onOpen={onOpen} />
              </div>
            )}
            <CreativeMenu creative={creative} onClose={onClose} />
          </div>
        </div>

        <NextStep
          creative={creative}
          onChanged={viewCurrent}
          askForChanges={askForChanges}
        />

        <FilesReminder creative={creative} />

        <div className="grid grid-cols-[minmax(0,1fr)_380px] gap-[16px] items-start mobile:grid-cols-1">
          {/* phones have one column: what has to be done comes before the files */}
          <div className="flex flex-col gap-[16px] min-w-0 mobile:contents">
            <div
              ref={top}
              className={clsx(
                'flex flex-col gap-[16px] min-w-0 scroll-mt-[80px]',
                // only says that there is nothing yet
                !viewed && !creative.content && 'mobile:hidden'
              )}
            >
              {isOlder && (
                <div className="rounded-[12px] bg-boxFocused text-newTextColor px-[14px] py-[10px] flex flex-wrap items-center gap-[8px]">
                  <div className="flex-1 min-w-[180px] text-[14px] font-[600]">
                    {t(
                      'viewing_version',
                      'You are looking at version {{number}}',
                      { number: viewed.number }
                    )}
                  </div>
                  <Button
                    secondary={true}
                    className={small}
                    onClick={() => setCompare(!compare)}
                  >
                    {compare
                      ? t('stop_comparing', 'Stop comparing')
                      : t('compare_with_current', 'Compare with current')}
                  </Button>
                  {creative.status !== 'SCHEDULED' && (
                    <Button
                      className={small}
                      loading={restoring}
                      onClick={restore}
                    >
                      {t('restore_this_version', 'Restore this version')}
                    </Button>
                  )}
                  <button
                    type="button"
                    onClick={viewCurrent}
                    aria-label={t(
                      'back_to_current',
                      'Back to the current version'
                    )}
                    title={t('back_to_current', 'Back to the current version')}
                    className={clsx(iconButton, '!w-[34px] !h-[34px]')}
                  >
                    <CreativeIcon name="close" size={16} />
                  </button>
                </div>
              )}
              {isOlder && compare ? (
                <CompareVersions older={viewed} current={current} />
              ) : (
                <>
                  <CreativeViewer
                    media={media}
                    index={Math.min(index, Math.max(media.length - 1, 0))}
                    onIndex={(next) => {
                      setIndex(next);
                      setDraft(undefined);
                      setSelected('');
                    }}
                    notes={notes}
                    selected={selectedNote}
                    onSelect={(note) => {
                      setDraft(undefined);
                      setSelected(note?.id || '');
                    }}
                    draft={draft}
                    onDraft={
                      isOlder
                        ? undefined
                        : (pin) => {
                            setSelected('');
                            setDraft(pin);
                          }
                    }
                    videoRef={video}
                    panel={panel}
                    empty={
                      creative.filesRemovedAt ? (
                        <CreativeEmpty
                          icon="image"
                          title={t('files_removed', 'The files were deleted')}
                          description={t(
                            'files_removed_hint',
                            'Nobody changed this creative for a long time, so its images and videos were deleted on {{date}}. The caption and the history are still here.',
                            { date: shortDate(creative.filesRemovedAt) }
                          )}
                        />
                      ) : creative.version ? (
                        <CreativeEmpty
                          icon="text"
                          title={t('caption_only', 'Text only')}
                          description={t(
                            'caption_only_hint',
                            'This version has a caption and no image or video.'
                          )}
                        />
                      ) : (
                        <CreativeEmpty
                          icon="image"
                          title={t('no_version_yet', 'Nothing uploaded yet')}
                          description={t(
                            'no_version_yet_hint',
                            'The first version shows up here.'
                          )}
                        />
                      )
                    }
                  />
                  {(!!viewed || !!creative.content) && (
                    <Caption
                      // a request can come with a caption, before any version
                      text={viewed ? viewed.content : creative.content}
                      channels={creative.channels}
                    />
                  )}
                </>
              )}
            </div>
            <VersionStrip
              creative={creative}
              viewed={viewed?.number || 0}
              onView={(number) =>
                view(number === creative.version ? 0 : number)
              }
            />
          </div>
          <div className="flex flex-col gap-[16px] min-w-0 mobile:contents">
            <div className="mobile:order-first empty:hidden">
              <ChangeList creative={creative} pinOf={pinOf} onShow={show} />
            </div>
            {!!creative.brief && (
              <div
                className={clsx(
                  creative.status === 'REQUESTED' && 'mobile:order-first'
                )}
              >
                <InfoCard title={t('brief', 'Brief')}>
                  <div className={infoText}>{creative.brief}</div>
                </InfoCard>
              </div>
            )}
            {!!creative.channels.length && (
              <InfoCard title={t('goes_to', 'Goes to')}>
                <div className="flex flex-col gap-[10px]">
                  {creative.channels.map((channel) => (
                    <div
                      key={channel.id}
                      className="flex items-center gap-[12px] text-[14px] text-newTextColor min-w-0"
                    >
                      <ChannelAvatar channel={channel} />
                      <span className="truncate">{channel.name}</span>
                    </div>
                  ))}
                </div>
              </InfoCard>
            )}
            <BrandCard creative={creative} />
            <CreativeTimeline
              creative={creative}
              pinOf={pinOf}
              onShow={show}
              stamp={isOlder ? undefined : stamp}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
