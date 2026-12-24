'use client';

import React, { FC, useCallback, useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { useDebounce } from 'use-debounce';
import { useSWRConfig } from 'swr';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { deleteDialog } from '@gitroom/react/helpers/delete.dialog';
import { Button } from '@gitroom/react/form/button';
import { useModals } from '@gitroom/frontend/components/layout/new-modal';
import { CreativeIcon } from '@gitroom/frontend/components/creatives/creatives.ui';
import {
  CanvaDesign,
  CanvaFormat,
  useCanva,
  useCanvaAction,
  useCanvaConnected,
  useCanvaDesigns,
} from '@gitroom/frontend/components/canva/use.canva';

export interface CanvaMedia {
  id: string;
  path: string;
  thumbnail?: string;
  alt?: string;
}

// an export at Canva, and after that the import of its files
interface CanvaJob {
  id: string;
  status: 'in_progress' | 'success' | 'failed';
  message?: string;
  media?: CanvaMedia[];
}

const POLL_INTERVAL = 2000;
const MAX_WAIT = 15 * 60 * 1000;
const hint = 'text-[13px] leading-[19px] text-textItemBlur';
const textButton =
  'text-[13px] font-[600] text-newTableTextFocused hover:underline outline-none focus-visible:ring-2 focus-visible:ring-btnPrimary rounded-[4px]';

const Problem: FC<{ children: string }> = ({ children }) =>
  children ? (
    <div
      role="alert"
      className="text-[13px] leading-[19px] text-red-600 dark:text-red-400"
    >
      {children}
    </div>
  ) : null;

// A window opened later than the click is blocked, so it is opened empty and
// gets its address when there is one
const openWindow = (features?: string) => window.open('', '_blank', features);
const sendWindow = (opened: Window | null, url: string) => {
  if (!opened || opened.closed) {
    return false;
  }
  opened.location.href = url;
  return true;
};

const Connect: FC = () => {
  const t = useT();
  const action = useCanvaAction();
  const [loading, setLoading] = useState(false);
  const [problem, setProblem] = useState('');
  const [started, setStarted] = useState(false);
  // the window was blocked
  const [link, setLink] = useState('');

  const connect = useCallback(async () => {
    const opened = openWindow('popup,width=620,height=760');
    setLoading(true);
    setProblem('');
    try {
      const { url } = await action<{ url: string }>('POST', '/connect');
      setLink(sendWindow(opened, url) ? '' : url);
      setStarted(true);
    } catch (err: any) {
      opened?.close();
      setProblem(err.message);
    }
    setLoading(false);
  }, [action]);

  return (
    <div className="flex flex-col items-start gap-[16px]">
      <div className="text-[14px] leading-[21px] text-textItemBlur">
        {t(
          'canva_connect_explain',
          'Connect your own Canva account once. Then you can choose your designs here and use them right away.'
        )}
      </div>
      <Button loading={loading} onClick={connect}>
        {t('connect_canva', 'Connect Canva')}
      </Button>
      {started && !!link && (
        <a href={link} target="_blank" rel="noreferrer" className={textButton}>
          {t('canva_open_sign_in', 'Open the Canva sign-in')}
        </a>
      )}
      {started && (
        <div role="status" className={hint}>
          {t(
            'canva_connect_waiting',
            'Finish in the Canva window, this page goes on by itself. Does Canva refuse you? The Canva app may still have to be reviewed by Canva, ask your admin.'
          )}
        </div>
      )}
      <Problem>{problem}</Problem>
    </div>
  );
};

const NotSetUp: FC = () => {
  const t = useT();
  return (
    <div className="flex flex-col items-start gap-[16px]">
      <div className="text-[14px] leading-[21px] text-textItemBlur">
        {t(
          'canva_not_set_up',
          'Canva is not set up yet. Only you see this button, your team gets it when you are done. It takes about ten minutes, once.'
        )}
      </div>
      {/* another tab, there can be an unsaved post below */}
      <a
        href="/settings?tab=integrations"
        target="_blank"
        className="h-[40px] px-[18px] rounded-[10px] bg-btnPrimary text-white text-[14px] font-[600] flex items-center hover:brightness-[1.15] transition-[filter]"
      >
        {t('set_up_canva', 'Set up Canva')}
      </a>
    </div>
  );
};

// Exports the design at Canva and saves its files in the media library
const UseDesign: FC<{
  design: CanvaDesign;
  formats: CanvaFormat[];
  // just made, still to be designed in Canva
  isNew: boolean;
  blocked: boolean;
  onBack: () => void;
  onDone: (media: CanvaMedia[]) => void;
}> = ({ design, formats, isNew, blocked, onBack, onDone }) => {
  const t = useT();
  const action = useCanvaAction();
  const [format, setFormat] = useState(formats[0]);
  const [step, setStep] = useState<'' | 'export' | 'import'>('');
  const [problem, setProblem] = useState('');
  const open = useRef(true);
  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
    };
  }, []);

  const labels: Record<CanvaFormat, { label: string; description: string }> = {
    png: {
      label: t('canva_image', 'Image (PNG)'),
      description: t('canva_image_hint', 'Every page becomes an image'),
    },
    pdf: {
      label: t('canva_pdf', 'PDF'),
      description: t('canva_pdf_hint', 'For a document on LinkedIn'),
    },
    mp4: {
      label: t('canva_video', 'Video (MP4)'),
      description: t('canva_video_hint', 'For designs that move'),
    },
  };

  const use = useCallback(async () => {
    setProblem('');
    setStep('export');
    const until = Date.now() + MAX_WAIT;
    // asks again until it is ready, closing the modal stops it
    const wait = async (answer: CanvaJob, ask: () => Promise<CanvaJob>) => {
      while (answer.status === 'in_progress') {
        await new Promise((res) => setTimeout(res, POLL_INTERVAL));
        if (!open.current) {
          return null;
        }
        if (Date.now() > until) {
          throw new Error(
            t('canva_too_long', 'Canva takes too long, try again later')
          );
        }
        answer = await ask();
      }
      if (answer.status === 'failed') {
        throw new Error(answer.message);
      }
      return answer;
    };

    try {
      const started = await action<CanvaJob>('POST', '/exports', {
        designId: design.id,
        format,
      });
      const path = `/exports/${started.id}`;
      if (!(await wait(started, () => action<CanvaJob>('GET', path)))) {
        return;
      }
      setStep('import');
      const add = () => action<CanvaJob>('POST', `${path}/import`);
      const imported = await wait(await add(), add);
      if (imported?.media && open.current) {
        onDone(imported.media);
      }
      return;
    } catch (err: any) {
      setProblem(err.message);
    }
    setStep('');
  }, [design, format, action, onDone, t]);

  return (
    <div className="flex flex-col gap-[20px]">
      <div className="flex items-center gap-[14px]">
        <div className="w-[88px] h-[88px] shrink-0 rounded-[10px] overflow-hidden border border-newBorder bg-newBgLineColor text-textItemBlur flex items-center justify-center">
          {design.thumbnail ? (
            <img
              src={design.thumbnail}
              alt=""
              className="w-full h-full object-contain"
            />
          ) : (
            <CreativeIcon name="image" size={24} />
          )}
        </div>
        <div className="min-w-0 flex flex-col items-start gap-[4px]">
          <div className="text-[14px] leading-[20px] font-[600] line-clamp-2 [overflow-wrap:anywhere]">
            {isNew
              ? t('canva_finish_there', 'Finish it in Canva, then come back')
              : design.title || t('canva_untitled', 'Untitled design')}
          </div>
          {isNew && (
            <div className={hint}>
              {blocked
                ? t(
                    'canva_window_blocked',
                    'Your browser blocked the new window. Open the design here:'
                  )
                : t(
                    'canva_window_opened',
                    'Your new design is open in another tab. Canva saves it by itself.'
                  )}
            </div>
          )}
          <a
            href={design.editUrl}
            target="_blank"
            rel="noreferrer"
            className={textButton}
          >
            {isNew
              ? t('canva_open_design', 'Open it in Canva')
              : t('canva_edit', 'Edit in Canva')}
          </a>
        </div>
      </div>
      {formats.length > 1 && (
        <div
          role="radiogroup"
          aria-label={t('canva_format', 'Use it as')}
          className="grid grid-cols-3 mobile:grid-cols-1 gap-[8px]"
        >
          {formats.map((p) => (
            <button
              key={p}
              type="button"
              role="radio"
              aria-checked={p === format}
              disabled={!!step}
              onClick={() => setFormat(p)}
              className={clsx(
                'flex flex-col gap-[2px] text-start px-[12px] py-[10px] rounded-[10px] border transition-colors outline-none focus-visible:ring-2 focus-visible:ring-btnPrimary',
                p === format
                  ? 'border-btnPrimary bg-boxFocused'
                  : 'border-btnBorder bg-btnSimple hover:bg-btnHover'
              )}
            >
              <span className="text-[14px] leading-[20px] font-[500] text-newTextColor">
                {labels[p].label}
              </span>
              <span className="text-[12px] leading-[16px] text-textItemBlur">
                {labels[p].description}
              </span>
            </button>
          ))}
        </div>
      )}
      <Problem>{problem}</Problem>
      <div className="flex items-center gap-[8px] mobile:flex-col-reverse mobile:items-stretch">
        <Button secondary={true} disabled={!!step} onClick={onBack}>
          {t('back', 'Back')}
        </Button>
        <Button loading={!!step} onClick={use}>
          {t('canva_use_design', 'Use this design')}
        </Button>
        {!!step && (
          <div role="status" className={hint}>
            {step === 'export'
              ? t('canva_exporting', 'Canva is preparing your design…')
              : t('canva_importing', 'Adding it to QueueUp…')}
          </div>
        )}
      </div>
    </div>
  );
};

const NewDesign: FC<{
  onCreated: (design: CanvaDesign, blocked: boolean) => void;
}> = ({ onCreated }) => {
  const t = useT();
  const action = useCanvaAction();
  const [creating, setCreating] = useState('');
  const [problem, setProblem] = useState('');
  const sizes = [
    { size: 'square', label: t('square', 'Square'), px: '1080 × 1080', h: 18 },
    {
      size: 'portrait',
      label: t('portrait', 'Portrait'),
      px: '1080 × 1350',
      h: 22,
    },
    { size: 'story', label: t('story', 'Story'), px: '1080 × 1920', h: 32 },
  ];

  const create = useCallback(
    (size: string) => async () => {
      const opened = openWindow();
      setCreating(size);
      setProblem('');
      try {
        const design = await action<CanvaDesign>('POST', '/designs', { size });
        onCreated(design, !sendWindow(opened, design.editUrl));
      } catch (err: any) {
        opened?.close();
        setProblem(err.message);
        setCreating('');
      }
    },
    [action, onCreated]
  );

  return (
    <div className="flex flex-col gap-[8px]">
      <div className="text-[13px] font-[600]">
        {t('canva_new_design', 'New design')}
      </div>
      <div className="grid grid-cols-3 gap-[8px]">
        {sizes.map(({ size, label, px, h }) => (
          <button
            key={size}
            type="button"
            disabled={!!creating}
            onClick={create(size)}
            className={clsx(
              'flex items-center gap-[10px] mobile:flex-col mobile:gap-[6px] text-start mobile:!text-center px-[12px] mobile:px-[6px] py-[10px] rounded-[10px] border border-btnBorder bg-btnSimple hover:bg-btnHover transition-colors outline-none focus-visible:ring-2 focus-visible:ring-btnPrimary',
              creating && 'opacity-50',
              creating === size && 'animate-pulse'
            )}
          >
            <span className="h-[32px] flex items-center">
              <span
                style={{ width: 18, height: h }}
                className="rounded-[3px] border-[1.5px] border-textItemBlur"
              />
            </span>
            <span className="flex flex-col">
              <span className="text-[14px] leading-[20px] font-[500]">
                {label}
              </span>
              <span className="text-[12px] leading-[16px] text-textItemBlur">
                {px}
              </span>
            </span>
          </button>
        ))}
      </div>
      <Problem>{problem}</Problem>
    </div>
  );
};

const Designs: FC<{ onChoose: (design: CanvaDesign) => void }> = ({
  onChoose,
}) => {
  const t = useT();
  const { mutate } = useSWRConfig();
  const [search, setSearch] = useState('');
  const [query] = useDebounce(search.trim(), 400);
  const { data, error, isLoading, isValidating, size, setSize } =
    useCanvaDesigns(query);
  const designs = (data || []).flatMap((p) => p.designs);
  const more = !!data?.[data.length - 1]?.continuation;

  // the connection ended, the modal shows the button to connect again
  useEffect(() => {
    if (error?.status === 409) {
      mutate('/canva');
    }
  }, [error, mutate]);

  return (
    <div className="flex flex-col gap-[12px]">
      <div className="flex items-center gap-[8px] h-[40px] px-[12px] rounded-[10px] border border-newBorder bg-newBgColorInner focus-within:border-btnPrimary">
        <CreativeIcon name="search" size={16} className="text-textItemBlur" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t('canva_search', 'Search your Canva designs')}
          aria-label={t('canva_search', 'Search your Canva designs')}
          maxLength={255}
          className="flex-1 min-w-0 bg-transparent text-[14px] text-newTextColor placeholder:text-textItemBlur outline-none"
        />
      </div>
      <Problem>
        {error && !isValidating
          ? error.reason ||
            t('canva_designs_error', 'Your designs could not be loaded.')
          : ''}
      </Problem>
      {!isLoading && !error && !designs.length && (
        <div className={clsx(hint, 'py-[24px] text-center')}>
          {query
            ? t('canva_nothing_found', 'No design matches your search.')
            : t(
                'canva_no_designs',
                'There are no designs in your Canva account yet. Start a new one above.'
              )}
        </div>
      )}
      <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] mobile:grid-cols-[repeat(auto-fill,minmax(130px,1fr))] gap-[12px]">
        {isLoading &&
          [...new Array(8)].map((_, i) => (
            <div
              key={i}
              className="aspect-square rounded-[10px] bg-newBgLineColor animate-pulse"
            />
          ))}
        {designs.map((design) => (
          <div key={design.id} className="flex flex-col gap-[4px] min-w-0">
            <button
              type="button"
              onClick={() => onChoose(design)}
              className="flex flex-col gap-[6px] text-start rounded-[10px] outline-none focus-visible:ring-2 focus-visible:ring-btnPrimary group"
            >
              <span className="w-full aspect-square rounded-[10px] overflow-hidden border border-newBorder group-hover:border-btnPrimary bg-newBgLineColor text-textItemBlur flex items-center justify-center transition-colors">
                {design.thumbnail ? (
                  <img
                    src={design.thumbnail}
                    alt=""
                    loading="lazy"
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <CreativeIcon name="image" size={24} />
                )}
              </span>
              <span className="w-full text-[13px] leading-[18px] font-[500] truncate">
                {design.title || t('canva_untitled', 'Untitled design')}
              </span>
            </button>
            <a
              href={design.editUrl}
              target="_blank"
              rel="noreferrer"
              className={clsx(textButton, 'self-start')}
            >
              {t('canva_edit', 'Edit in Canva')}
            </a>
          </div>
        ))}
      </div>
      {more && (
        <Button
          secondary={true}
          className="self-center"
          disabled={isValidating && size > (data?.length || 0)}
          onClick={() => setSize(size + 1)}
        >
          {t('load_more', 'Load more')}
        </Button>
      )}
    </div>
  );
};

const Account: FC<{ name: string | null }> = ({ name }) => {
  const t = useT();
  const action = useCanvaAction();
  const { mutate } = useSWRConfig();
  const [problem, setProblem] = useState('');

  const disconnect = useCallback(async () => {
    if (
      !(await deleteDialog(
        t(
          'canva_disconnect_confirm',
          'You cannot choose your Canva designs here anymore. What you already added stays.'
        ),
        t('disconnect', 'Disconnect'),
        t('canva_disconnect_title', 'Disconnect Canva?')
      ))
    ) {
      return;
    }
    try {
      await action('DELETE', '/connection');
    } catch (err: any) {
      setProblem(err.message);
    }
    mutate('/canva');
  }, [action, mutate, t]);

  return (
    <div className="flex flex-wrap items-center gap-x-[12px] gap-y-[4px] pt-[12px] border-t border-newBorder">
      <span className={clsx(hint, 'me-auto [overflow-wrap:anywhere]')}>
        {t('powered_by_canva', 'Powered by Canva')}
        {!!name &&
          ` · ${t('canva_connected_as', 'Connected as {{name}}', {
            name,
            interpolation: { escapeValue: false },
          })}`}
      </span>
      <button type="button" onClick={disconnect} className={textButton}>
        {t('disconnect', 'Disconnect')}
      </button>
      <Problem>{problem}</Problem>
    </div>
  );
};

const CanvaModal: FC<{
  formats: CanvaFormat[];
  onDone: (media: CanvaMedia[]) => void;
}> = ({ formats, onDone }) => {
  const t = useT();
  const { data } = useCanva();
  useCanvaConnected();
  const [chosen, setChosen] = useState<{
    design: CanvaDesign;
    isNew: boolean;
    blocked: boolean;
  } | null>(null);

  const choose = useCallback(
    (design: CanvaDesign) =>
      setChosen({ design, isNew: false, blocked: false }),
    []
  );
  const created = useCallback(
    (design: CanvaDesign, blocked: boolean) =>
      setChosen({ design, isNew: true, blocked }),
    []
  );

  return (
    <div className="flex flex-col gap-[20px] whitespace-normal text-newTextColor">
      {!data ? (
        <div className={hint}>{t('loading', 'Loading')}</div>
      ) : !data.configured ? (
        <NotSetUp />
      ) : !data.connected ? (
        <Connect />
      ) : (
        <>
          {chosen ? (
            <UseDesign
              {...chosen}
              formats={formats}
              onBack={() => setChosen(null)}
              onDone={onDone}
            />
          ) : (
            <>
              <NewDesign onCreated={created} />
              <Designs onChoose={choose} />
            </>
          )}
          <Account name={data.name} />
        </>
      )}
    </div>
  );
};

// Hidden until the instance admin has set up Canva, only they see it before
export const CanvaButton: FC<{
  onChange: (media: CanvaMedia[]) => void;
  className: string;
  formats?: CanvaFormat[];
  iconClassName?: string;
}> = ({
  onChange,
  className,
  formats = ['png', 'pdf', 'mp4'],
  iconClassName = 'w-[16px] h-[16px]',
}) => {
  const modals = useModals();
  const { data } = useCanva();
  // the modal keeps its first props, files can be added in the meantime
  const latest = useRef(onChange);
  latest.current = onChange;

  const open = useCallback(() => {
    modals.openModal({
      title: 'Canva',
      size: 760,
      children: (close) => (
        <CanvaModal
          formats={formats}
          onDone={(media) => {
            latest.current(media);
            close();
          }}
        />
      ),
    });
  }, [modals, formats]);

  if (!data?.configured && !data?.canManage) {
    return null;
  }

  return (
    <button type="button" onClick={open} className={className}>
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className={clsx('shrink-0', iconClassName)}
      >
        <rect x="3.5" y="3.5" width="12" height="12" rx="3" />
        <path d="M19 8.5a1.5 1.5 0 0 1 1.5 1.5v7.5a3 3 0 0 1-3 3H10A1.5 1.5 0 0 1 8.5 19" />
        <path d="M9.5 7v5M7 9.5h5" />
      </svg>
      Canva
    </button>
  );
};
