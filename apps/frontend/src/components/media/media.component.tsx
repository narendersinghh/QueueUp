'use client';

import React, {
  ChangeEvent,
  ClipboardEvent,
  FC,
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { MediaImage } from '@gitroom/react/helpers/media.image';
import { PdfTile } from '@gitroom/react/helpers/pdf.frame';
import { Button } from '@gitroom/react/form/button';
import { uniqBy } from 'lodash';
import { hasExtension } from '@gitroom/helpers/utils/has.extension';
import { useMediaDirectory } from '@gitroom/react/helpers/use.media.directory';
import { useSettings } from '@gitroom/frontend/components/launches/helpers/use.values';
import EventEmitter from 'events';
import { useToaster } from '@gitroom/react/toaster/toaster';
import clsx from 'clsx';
import dynamic from 'next/dynamic';
import { useSearchParams } from 'next/navigation';
import { VideoFrame } from '@gitroom/react/helpers/video.frame';
import { useUppyUploader } from '@gitroom/frontend/components/media/new.uploader';
import { useUser } from '@gitroom/frontend/components/layout/user.context';
import { clickable } from '@gitroom/frontend/components/launches/helpers/clickable';
import { AiImage } from '@gitroom/frontend/components/launches/ai.image';
import { DropFiles } from '@gitroom/frontend/components/layout/drop.files';
import { deleteDialog } from '@gitroom/react/helpers/delete.dialog';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { ThirdPartyMedia } from '@gitroom/frontend/components/third-parties/third-party.media';
import {
  CanvaButton,
  CanvaMedia,
} from '@gitroom/frontend/components/canva/canva.button';
import { ReactSortable } from 'react-sortablejs';
import { MediaComponentInner } from '@gitroom/frontend/components/launches/helpers/media.settings.component';
import { AiVideo } from '@gitroom/frontend/components/launches/ai.video';
import { useModals } from '@gitroom/frontend/components/layout/new-modal';
import { ThirdPartyMediaLibrary } from '@gitroom/frontend/components/third-parties/third-party.media-library';
import { Dashboard } from '@uppy/react';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  PlusIcon,
  CloseCircleIcon,
  DragHandleIcon,
  MediaSettingsIcon,
  InsertMediaIcon,
  VerticalDividerIcon,
  TrashIcon,
} from '@gitroom/frontend/components/ui/icons';
import { useLaunchStore } from '@gitroom/frontend/components/new-launch/store';
import { useShallow } from 'zustand/react/shallow';
import { LoadingComponent } from '@gitroom/frontend/components/layout/loading';
import { useDebounce } from 'use-debounce';
import { useIntegrationList } from '@gitroom/frontend/components/launches/helpers/use.integration.list';
import {
  CreativeEmpty,
  CreativeIcon,
  iconButton,
  isVideo,
  MediaThumb,
  PlayBadge,
  shortDate,
} from '@gitroom/frontend/components/creatives/creatives.ui';
import {
  LibraryMedia,
  MediaFilters,
  NO_CLIENT,
  useDeleteMedia,
  useMediaClients,
  useMediaLibrary,
  useMoveMedia,
  useRefreshMedia,
} from '@gitroom/frontend/components/media/use.media';
import {
  ClientDot,
  MediaFilterBar,
  MoveToClient,
} from '@gitroom/frontend/components/media/media.filters';
import { MediaDetails } from '@gitroom/frontend/components/media/media.details';
const showModalEmitter = new EventEmitter();
// on phones the media library takes the whole screen

// the post editor uses this file too, and is only loaded when it is needed
const MediaPost = dynamic(
  () => import('@gitroom/frontend/components/media/media.post'),
  { ssr: false }
);

export const mediaLibrarySize = () =>
  window.matchMedia('(max-width: 1025px)').matches
    ? '100%'
    : 'calc(100% - 80px)';
export const Pagination: FC<{
  current: number;
  totalPages: number;
  setPage: (num: number) => void;
}> = (props) => {
  const t = useT();

  const { current, totalPages, setPage } = props;

  const paginationItems = useMemo(() => {
    // Convert to 1-based for algorithm (current is 0-based)
    const c = current + 1;
    const m = totalPages;

    // If total pages <= 10, show all pages
    if (m <= 10) {
      return Array.from({ length: m }, (_, i) => i + 1);
    }

    const delta = 3;
    const left = c - delta;
    const right = c + delta + 1;
    const range: number[] = [];
    const rangeWithDots: (number | '...')[] = [];
    let l: number | undefined;

    // Build the range of pages to show
    for (let i = 1; i <= m; i++) {
      if (i === 1 || i === m || (i >= left && i < right)) {
        range.push(i);
      }
    }

    // Add dots where there are gaps
    for (const i of range) {
      if (l !== undefined) {
        if (i - l === 2) {
          rangeWithDots.push(l + 1);
        } else if (i - l !== 1) {
          rangeWithDots.push('...');
        }
      }
      rangeWithDots.push(i);
      l = i;
    }

    // Limit to maximum 10 items by trimming pages near edges if needed
    while (rangeWithDots.length > 10) {
      const currentIndex = rangeWithDots.findIndex((item) => item === c);
      if (currentIndex !== -1 && currentIndex > rangeWithDots.length / 2) {
        // Current is in second half, remove one item from start side
        rangeWithDots.splice(2, 1);
      } else {
        // Current is in first half, remove one item from end side
        rangeWithDots.splice(-3, 1);
      }
    }

    return rangeWithDots;
  }, [current, totalPages]);

  const pageButton =
    'cursor-pointer inline-flex items-center justify-center gap-[4px] h-[36px] min-w-[36px] px-[10px] rounded-[10px] text-[13px] font-[500] tabular-nums transition-colors select-none';

  return (
    <ul className="flex flex-row flex-wrap items-center gap-[4px] justify-center mt-[16px]">
      <li className={clsx(current === 0 && 'opacity-40 pointer-events-none')}>
        <div
          className={clsx(
            pageButton,
            'text-textItemBlur hover:text-newTextColor hover:bg-boxHover'
          )}
          aria-label="Go to previous page"
          {...clickable(() => setPage(current - 1))}
        >
          <ChevronLeftIcon className="h-4 w-4" />
          <span className="mobile:hidden">{t('previous', 'Previous')}</span>
        </div>
      </li>
      {paginationItems.map((item, index) => (
        // phones show "2 / 6" instead of the page numbers
        <li key={index} className="mobile:hidden">
          {item === '...' ? (
            <span className="inline-flex items-center justify-center h-[36px] w-[28px] text-textItemBlur select-none">
              ...
            </span>
          ) : (
            <div
              aria-current={current === item - 1 ? 'page' : undefined}
              {...clickable(() => setPage(item - 1))}
              className={clsx(
                pageButton,
                current === item - 1
                  ? 'bg-btnPrimary text-white'
                  : 'text-newTextColor hover:bg-boxHover'
              )}
            >
              {item}
            </div>
          )}
        </li>
      ))}
      <li className="hidden mobile:flex h-[36px] items-center px-[8px] text-[13px] text-textItemBlur tabular-nums">
        {current + 1} / {totalPages}
      </li>
      <li
        className={clsx(
          current + 1 === totalPages && 'opacity-40 pointer-events-none'
        )}
      >
        <a
          className={clsx(
            pageButton,
            'text-textItemBlur hover:text-newTextColor hover:bg-boxHover'
          )}
          aria-label="Go to next page"
          {...clickable(() => setPage(current + 1))}
        >
          <span className="mobile:hidden">{t('next', 'Next')}</span>
          <ChevronRightIcon className="h-4 w-4" />
        </a>
      </li>
    </ul>
  );
};
export const ShowMediaBoxModal: FC = () => {
  const modals = useModals();
  const t = useT();
  useEffect(() => {
    showModalEmitter.on('show-modal', (cCallback) => {
      modals.openModal({
        title: t('media_library', 'Media library'),
        closeOnEscape: true,
        fullScreen: true,
        size: mediaLibrarySize(),
        height: mediaLibrarySize(),
        children: (close) => (
          <MediaBox
            type="image"
            setMedia={(media) => cCallback(media[0])}
            closeModal={close}
          />
        ),
      });
    });
    return () => {
      showModalEmitter.removeAllListeners('show-modal');
    };
  }, []);
  return null;
};
export const showMediaBox = (
  callback: (params: { id: string; path: string }) => void
) => {
  showModalEmitter.emit('show-modal', callback);
};
const CHUNK_SIZE = 1024 * 1024;
const MAX_UPLOAD_SIZE = 1024 * 1024 * 1024; // 1 GB
// jpg, png, mp4... for the badge of a file
const fileType = (path: string) =>
  path.split(/[?#]/)[0].match(/\.([a-z0-9]{2,4})$/i)?.[1] || 'file';
const MEDIA_TYPES = ['image', 'video', 'document'] as const;
export const MediaBox: FC<{
  setMedia: (params: { id: string; path: string }[]) => void;
  standalone?: boolean;
  type?: 'image' | 'image-static' | 'video';
  closeModal: () => void;
}> = ({ type, standalone, setMedia }) => {
  const [page, setPage] = useState(0);
  const params = useSearchParams();
  const [filters, setFilters] = useState<MediaFilters>(() =>
    standalone
      ? {
          customer: params.get('customer') || '',
          integration: params.get('integration') || '',
          type: MEDIA_TYPES.find((p) => p === params.get('type')),
          search: params.get('search') || '',
        }
      : { type }
  );
  const [debouncedSearch] = useDebounce((filters.search || '').trim(), 300);
  const modals = useModals();
  const toaster = useToaster();
  useEffect(() => {
    setPage(0);
  }, [debouncedSearch]);
  // the library page keeps its filters in the address, to reload or share it
  useEffect(() => {
    if (!standalone) {
      return;
    }
    const url = new URL(window.location.href);
    for (const [name, value] of Object.entries({
      customer: filters.customer,
      integration: filters.integration,
      type: filters.type,
      search: debouncedSearch,
    })) {
      if (value) {
        url.searchParams.set(name, value);
      } else {
        url.searchParams.delete(name);
      }
    }
    window.history.replaceState(window.history.state, '', url.toString());
  }, [
    standalone,
    filters.customer,
    filters.integration,
    filters.type,
    debouncedSearch,
  ]);
  const { data, error, isLoading } = useMediaLibrary(
    { ...filters, search: debouncedSearch },
    page
  );
  const { data: clients } = useMediaClients();
  const { data: integrations } = useIntegrationList();
  const refresh = useRefreshMedia();
  const moveMedia = useMoveMedia();
  const deleteMedia = useDeleteMedia();
  const [selected, setSelected] = useState<any[]>([]);
  // the picker always selects, the library page only after "Select"
  const [selecting, setSelecting] = useState(!standalone);
  const t = useT();
  const uploaderRef = useRef<any>(null);
  const mediaDirectory = useMediaDirectory();
  const [loading, setLoading] = useState(false);

  const isFiltered = !!(
    filters.customer ||
    filters.integration ||
    debouncedSearch ||
    (!type && filters.type)
  );

  const changeFilters = useCallback((newFilters: MediaFilters) => {
    setFilters(newFilters);
    setPage(0);
  }, []);

  // new files are not used by a channel yet and can have another name or type,
  // so only the client stays
  const showNewFiles = (customer?: string) =>
    changeFilters({ type, customer: customer || filters.customer });

  // new files go to the client that is looked at, also through its channel
  const uploadClient =
    filters.customer === NO_CLIENT
      ? undefined
      : filters.customer ||
        integrations?.find((p: any) => p.id === filters.integration)?.customer
          ?.id;

  // the uploader keeps its first callbacks
  const latest = useRef({ uploadClient, showNewFiles });
  latest.current = { uploadClient, showNewFiles };
  const uploadingFor = useRef<string | undefined>(undefined);

  const uppy = useUppyUploader({
    allowedFileTypes:
      type == 'image'
        ? 'image/*'
        : type == 'image-static'
        ? 'image/jpeg,image/png'
        : type == 'video'
        ? 'video/mp4'
        : 'image/*,video/mp4,application/pdf',
    onUploadSuccess: async (arr: any) => {
      const client = uploadingFor.current;
      const ids = arr.map((p: any) => p?.id).filter((p: any) => p);
      const moved = !!client && !!ids.length && (await moveMedia(ids, client));
      if (ids.length) {
        latest.current.showNewFiles(moved ? client : undefined);
      }
      await refresh();
      if (standalone) {
        return;
      }
      setSelected((prevSelected) => {
        return [...prevSelected, ...arr];
      });
    },
    onStart: () => {
      uploadingFor.current = latest.current.uploadClient;
      setLoading(true);
    },
    onEnd: () => setLoading(false),
  });

  const addFromCanva = async (files: CanvaMedia[]) => {
    const moved =
      !!uploadClient &&
      (await moveMedia(
        files.map((p) => p.id),
        uploadClient
      ));
    showNewFiles(moved ? uploadClient : undefined);
    await refresh();
    if (!standalone) {
      setSelected((prevSelected) => [...prevSelected, ...files]);
    }
  };

  // uploader messages (errors, processing warnings) stay after the upload ends
  const [uploadInfo, setUploadInfo] = useState(false);
  useEffect(() => {
    const show = () => setUploadInfo(true);
    const hide = () => setUploadInfo(false);
    uppy.on('info-visible', show);
    uppy.on('info-hidden', hide);
    return () => {
      uppy.off('info-visible', show);
      uppy.off('info-hidden', hide);
    };
  }, [uppy]);

  // deleting or moving a whole last page leaves nothing to show there
  useEffect(() => {
    if (!isLoading && data && page > 0 && page >= data.pages) {
      setPage(Math.max(0, data.pages - 1));
    }
  }, [isLoading, data, page]);

  const addRemoveSelected = useCallback((media: any) => {
    setSelected((prevSelected) =>
      prevSelected.some((p: any) => p.id === media.id)
        ? prevSelected.filter((f: any) => f.id !== media.id)
        : [...prevSelected, media]
    );
  }, []);

  const stopSelecting = useCallback(() => {
    setSelecting(false);
    setSelected([]);
  }, []);

  const addMedia = useCallback(async () => {
    if (standalone) {
      return;
    }
    // @ts-ignore
    setMedia(selected);
    modals.closeCurrent();
  }, [selected]);

  const addToUpload = useCallback(
    async (e: ChangeEvent<HTMLInputElement>) => {
      const files = Array.from(e.target.files || []);
      const totalSize = files.reduce((acc, file) => acc + file.size, 0);

      if (totalSize > MAX_UPLOAD_SIZE) {
        toaster.show(
          t(
            'upload_size_limit_exceeded',
            'Upload size limit exceeded. Maximum 1 GB per upload session.'
          ),
          'warning'
        );
        return;
      }

      setLoading(true);

      // @ts-ignore
      uppy.addFiles(files);
    },
    [toaster, t]
  );

  const dragAndDrop = useCallback(
    async (event: ClipboardEvent<HTMLDivElement> | File[]) => {
      // @ts-ignore
      const clipboardItems = event.map((p) => ({
        kind: 'file',
        getAsFile: () => p,
      }));
      if (!clipboardItems) {
        return;
      }

      const files: File[] = [];
      // @ts-ignore
      for (const item of clipboardItems) {
        if (item.kind === 'file') {
          const file = item.getAsFile();
          if (file) {
            files.push(file);
          }
        }
      }

      const totalSize = files.reduce((acc, file) => acc + file.size, 0);

      if (totalSize > MAX_UPLOAD_SIZE) {
        toaster.show(
          t(
            'upload_size_limit_exceeded',
            'Upload size limit exceeded. Maximum 1 GB per upload session.'
          ),
          'warning'
        );
        return;
      }

      setLoading(true);

      for (const file of files) {
        uppy.addFile(file);
      }
    },
    [toaster, t]
  );

  const openDetails = useCallback(
    (media: LibraryMedia) => {
      modals.openModal({
        title: t('file_details', 'File details'),
        size: '960px',
        children: (
          <MediaDetails
            media={media}
            list={data?.results || []}
            canPost={!!standalone}
            onDeleted={(id) =>
              setSelected((prevSelected) =>
                prevSelected.filter((f: any) => f.id !== id)
              )
            }
          />
        ),
      });
    },
    [t, data, standalone]
  );

  const deleteImage = useCallback(
    (media: LibraryMedia) => async (e: any) => {
      e.stopPropagation();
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
      await deleteMedia([media.id]);
      refresh();
    },
    [deleteMedia, refresh, t]
  );

  const deleteSelected = useCallback(async () => {
    const one = selected.length === 1;
    const values = { total: selected.length };
    if (
      !(await deleteDialog(
        one
          ? t(
              'delete_media_file_for_good',
              'It leaves the library now and is removed from the server after 30 days. Posts and creatives that use it keep it.'
            )
          : t(
              'delete_media_files_for_good',
              'They leave the library now and are removed from the server after 30 days. Posts and creatives that use them keep them.'
            ),
        one
          ? t('delete_file', 'Delete file')
          : t('delete_files', 'Delete {{total}} files', values),
        one
          ? t('delete_file_title', 'Delete this file?')
          : t('delete_files_title', 'Delete {{total}} files?', values),
        one ? t('keep_file', 'Keep file') : t('keep_files', 'Keep files'),
        true
      ))
    ) {
      return;
    }
    const toDelete = selected.map((media) => media.id);
    setSelected([]);
    await deleteMedia(toDelete);
    refresh();
  }, [selected, deleteMedia, refresh, t]);

  const [moving, setMoving] = useState(false);
  const moveSelected = useCallback(
    async (client: string | null) => {
      setMoving(true);
      const moved = await moveMedia(
        selected.map((media) => media.id),
        client
      );
      setMoving(false);
      if (!moved) {
        return;
      }
      toaster.show(
        client
          ? t('media_moved_to_client', 'Moved to {{client}}', {
              client: clients?.find((p) => p.id === client)?.name || '',
            })
          : t('media_moved_to_no_client', 'Taken out of the client folder'),
        'success'
      );
      stopSelecting();
      refresh();
    },
    [selected, moveMedia, clients, stopSelecting, refresh, toaster, t]
  );

  const btn = useMemo(() => {
    return (
      <button
        type="button"
        disabled={loading}
        onClick={() => uploaderRef?.current?.click()}
        className="relative cursor-pointer flex gap-[8px] h-[40px] px-[16px] justify-center items-center rounded-[10px] bg-btnPrimary text-white text-[14px] font-[600] whitespace-nowrap hover:brightness-[1.15] transition-[filter] disabled:cursor-default"
      >
        {loading ? (
          <div className="absolute left-[50%] top-[50%] -translate-y-[50%] -translate-x-[50%]">
            <div className="animate-spin h-[18px] w-[18px] border-2 border-white border-t-transparent rounded-full" />
          </div>
        ) : (
          <PlusIcon size={14} />
        )}
        <div className={loading ? 'invisible' : undefined}>
          {t('upload', 'Upload')}
        </div>
      </button>
    );
  }, [t, loading]);

  const results = data?.results || [];
  const isEmpty = !isLoading && !results.length;
  // nothing was ever uploaded, so there is nothing to filter
  const isNew = isEmpty && !error && !isFiltered;
  const pageSelected =
    !!results.length &&
    results.every((media) => selected.some((p) => p.id === media.id));
  const importButton = (
    <>
      <ThirdPartyMediaLibrary
        onImported={() => {
          showNewFiles();
          refresh();
        }}
      />
      <CanvaButton
        onChange={addFromCanva}
        formats={
          type === 'video' ? ['mp4'] : type ? ['png'] : ['png', 'pdf', 'mp4']
        }
        className="cursor-pointer flex gap-[8px] h-[40px] px-[14px] justify-center items-center rounded-[10px] border border-btnBorder bg-btnSimple text-[14px] font-[500] whitespace-nowrap hover:bg-btnHover transition-colors"
      />
    </>
  );

  return (
    <DropFiles
      disabled={loading}
      className="flex flex-col flex-1 min-h-0"
      onDrop={dragAndDrop}
    >
      <div className="flex flex-col flex-1 min-h-0">
        <input
          type="file"
          ref={uploaderRef}
          onChange={addToUpload}
          onClick={(e) => {
            // the same file can be chosen again
            e.currentTarget.value = '';
          }}
          className="hidden"
          multiple={true}
        />
        {standalone && !isNew && (
          <div className="flex items-center gap-[12px] mb-[16px] mobile:flex-wrap">
            <div className="flex-1 min-w-0 font-heading text-[18px] leading-[24px] font-[600] text-newTextColor">
              {!data
                ? t('media_library', 'Media library')
                : data.total === 1
                ? t('one_file', '1 file')
                : t('total_files', '{{total}} files', { total: data.total })}
            </div>
            <div className="flex gap-[8px] items-center mobile:w-full mobile:[&>*]:flex-1">
              <button
                type="button"
                aria-pressed={selecting}
                onClick={() =>
                  selecting ? stopSelecting() : setSelecting(true)
                }
                className="h-[40px] px-[14px] rounded-[10px] border border-btnBorder bg-btnSimple text-[14px] font-[500] whitespace-nowrap hover:bg-btnHover transition-colors"
              >
                {selecting ? t('done', 'Done') : t('select', 'Select')}
              </button>
              {importButton}
              {btn}
            </div>
          </div>
        )}
        {!isNew && (
          <MediaFilterBar
            filters={filters}
            onChange={changeFilters}
            compact={!standalone}
            fixedType={!!type}
          >
            {!standalone && (
              <div className="ms-auto flex gap-[8px] items-center mobile:hidden">
                {importButton}
                {btn}
              </div>
            )}
          </MediaFilterBar>
        )}
        {!standalone && !!selected.length && (
          <button
            type="button"
            onClick={deleteSelected}
            className="hidden mobile:flex w-full mt-[10px] justify-center items-center gap-[8px] min-h-[40px] rounded-[10px] border border-red-500/30 text-[14px] font-[600] text-red-600 dark:text-red-400 select-none"
          >
            <TrashIcon size={18} />
            {t('delete_selected', 'Delete selected')} ({selected.length})
          </button>
        )}
        <div
          className={clsx(
            'w-full pointer-events-none relative mt-[12px]',
            // the upload progress only takes room while there is something to show
            !loading && !uploadInfo && 'hidden'
          )}
        >
          <div className="w-full h-[46px] overflow-hidden absolute left-0 rounded-[10px] bg-newBgColorInner uppyChange">
            <Dashboard
              height={46}
              uppy={uppy}
              id={`uploader`}
              showProgressDetails={true}
              hideUploadButton={true}
              hideRetryButton={true}
              hidePauseResumeButton={true}
              hideCancelButton={true}
              hideProgressAfterFinish={true}
            />
          </div>
          <div className="w-full h-[46px] uppyChange" />
        </div>
        <div
          className={clsx(
            'flex-1 relative min-h-[240px]',
            isEmpty &&
              'mt-[16px] bg-newBgColorInner border border-dashed border-newSep rounded-[12px] flex flex-col'
          )}
        >
          <div
            className={clsx(
              // the page scrolls as a whole, the picker only its files
              !standalone &&
                'absolute inset-0 overflow-x-hidden overflow-y-auto scrollbar scrollbar-thumb-newColColor scrollbar-track-transparent',
              isEmpty && 'flex-1 flex justify-center items-center'
            )}
          >
            {isEmpty && !!error && (
              <CreativeEmpty
                icon="image"
                title={t('media_not_loaded', 'Could not load the media')}
              >
                <Button
                  secondary={true}
                  className="mt-[12px]"
                  onClick={() => refresh()}
                >
                  {t('try_again', 'Try again')}
                </Button>
              </CreativeEmpty>
            )}
            {!isEmpty && !!error && (
              <div
                role="alert"
                className="mb-[12px] text-[13px] text-red-600 dark:text-red-400"
              >
                {t(
                  'media_not_refreshed',
                  'The list could not be updated, it shows the files from before.'
                )}
              </div>
            )}
            {isEmpty && !error && isFiltered && (
              <CreativeEmpty
                icon="search"
                title={t('no_media_match_filters', 'Nothing matches')}
                description={t(
                  'no_media_match_filters_hint',
                  'No file fits these filters. Remove one, or upload something new.'
                )}
              >
                <div className="mt-[12px] flex flex-wrap justify-center gap-[8px]">
                  <Button
                    secondary={true}
                    onClick={() => changeFilters({ type })}
                  >
                    {t('clear_filters', 'Clear filters')}
                  </Button>
                  {btn}
                </div>
              </CreativeEmpty>
            )}
            {isNew && (
              <CreativeEmpty
                icon="image"
                title={t(
                  'you_dont_have_any_media_yet',
                  "You don't have any media yet"
                )}
                description={
                  <>
                    {t(
                      'select_or_upload_pictures_max_1gb',
                      'Select or upload pictures (maximum 1 GB per upload).'
                    )}{' '}
                    {t(
                      'you_can_drag_drop_pictures',
                      'You can also drag & drop pictures.'
                    )}
                  </>
                }
              >
                <div className="mt-[12px] flex gap-[8px] mobile:w-full mobile:max-w-[300px] mobile:child:flex-1">
                  {importButton}
                  {btn}
                </div>
              </CreativeEmpty>
            )}
            {!isEmpty && (
              <div
                className={clsx(
                  'grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-[16px] pt-[16px] pb-[4px] px-[2px] mobile:grid-cols-[repeat(auto-fill,minmax(140px,1fr))] mobile:gap-[10px] transition-opacity',
                  isLoading && !!results.length && 'opacity-50'
                )}
              >
                {!results.length &&
                  [...new Array(12)].map((_, i) => (
                    <div key={i} className="flex flex-col gap-[8px]">
                      <div className="aspect-square rounded-[12px] bg-newBgLineColor animate-pulse" />
                      <div className="h-[10px] w-[60%] rounded-[4px] bg-newBgLineColor animate-pulse" />
                    </div>
                  ))}
                {results.map((media) => {
                  const position = selected.findIndex(
                    (p: any) => p.id === media.id
                  );
                  const isSelected = position > -1;
                  const client = clients?.find(
                    (p) => p.id === media.customerId
                  );
                  const name = media.originalName || media.name;
                  return (
                    <div
                      className={clsx(
                        'group relative flex flex-col min-w-0 rounded-[14px] border bg-newBgColorInner overflow-hidden cursor-pointer transition-shadow',
                        isSelected
                          ? 'border-newTableTextFocused ring-[3px] ring-brand-blue/25'
                          : 'border-newBorder hover:shadow-[0_4px_14px_rgba(16,24,40,0.12)]'
                      )}
                      key={media.id}
                      onClick={() =>
                        selecting ? addRemoveSelected(media) : openDetails(media)
                      }
                    >
                      {/* its click is the one of the card */}
                      <button
                        type="button"
                        aria-label={name}
                        aria-pressed={selecting ? isSelected : undefined}
                        className="relative aspect-square w-full overflow-hidden bg-newBgLineColor outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-btnPrimary"
                      >
                        <MediaThumb media={media} />
                        {isVideo(media) && <PlayBadge />}
                        <span className="absolute bottom-[8px] start-[8px] h-[20px] px-[7px] rounded-[6px] bg-black/60 text-white text-[11px] font-[600] flex items-center uppercase">
                          {fileType(media.path)}
                        </span>
                      </button>
                      {selecting ? (
                        <span
                          className={clsx(
                            'absolute top-[8px] start-[8px] flex justify-center items-center min-w-[24px] h-[24px] px-[6px] rounded-full text-[12px] font-[600] pointer-events-none',
                            isSelected
                              ? 'bg-btnPrimary text-white shadow-[0_0_0_2px_#fff]'
                              : 'border-2 border-white bg-black/25'
                          )}
                        >
                          {isSelected &&
                            (standalone ? (
                              <CreativeIcon name="check" size={13} />
                            ) : (
                              position + 1
                            ))}
                        </span>
                      ) : (
                        <button
                          type="button"
                          aria-label={t('select', 'Select')}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelecting(true);
                            addRemoveSelected(media);
                          }}
                          className="absolute top-[8px] start-[8px] w-[24px] h-[24px] rounded-full border-2 border-white bg-black/25 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity mobile:hidden"
                        />
                      )}
                      {!isSelected && (
                        <div className="absolute top-[8px] end-[8px] flex gap-[6px] opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity mobile:hidden">
                          <button
                            type="button"
                            aria-label={t('preview', 'Preview')}
                            onClick={(e) => {
                              e.stopPropagation();
                              openDetails(media);
                            }}
                            className="w-[30px] h-[30px] rounded-[8px] flex items-center justify-center bg-black/55 text-white backdrop-blur-[2px] hover:bg-black/75"
                          >
                            <svg
                              width="15"
                              height="15"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              aria-hidden="true"
                            >
                              <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
                            </svg>
                          </button>
                          <button
                            type="button"
                            aria-label={t('delete', 'Delete')}
                            onClick={deleteImage(media)}
                            className="w-[30px] h-[30px] rounded-[8px] flex items-center justify-center bg-black/55 text-white backdrop-blur-[2px] hover:bg-red-600"
                          >
                            <TrashIcon size={15} />
                          </button>
                        </div>
                      )}
                      <div className="px-[10px] py-[8px] flex flex-col gap-[2px] min-w-0">
                        <div
                          className="text-[13px] leading-[18px] font-[500] text-newTextColor truncate"
                          title={name}
                        >
                          {name}
                        </div>
                        <div className="flex items-center gap-[8px] text-[12px] leading-[16px] text-textItemBlur">
                          {client && (
                            <span className="flex items-center gap-[6px] min-w-0">
                              <ClientDot id={client.id} />
                              <span className="truncate">{client.name}</span>
                            </span>
                          )}
                          <span
                            className={clsx(
                              'whitespace-nowrap',
                              client && 'ms-auto'
                            )}
                          >
                            {shortDate(media.createdAt)}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
        {(data?.pages || 0) > 1 && (
          <Pagination
            current={page}
            totalPages={data?.pages}
            setPage={setPage}
          />
        )}
        {standalone && selecting && !isNew && (
          <div className="sticky bottom-[16px] z-[22] mt-[16px] self-center max-w-full flex flex-wrap items-center gap-[8px] p-[10px] ps-[16px] rounded-[14px] bg-newBgColorInner border border-newBorder shadow-menu mobile:self-stretch">
            <div className="text-[13px] font-[600] text-newTextColor tabular-nums pe-[8px]">
              {selected.length} {t('selected', 'selected')}
            </div>
            <button
              type="button"
              disabled={!results.length}
              onClick={() =>
                setSelected(
                  pageSelected
                    ? selected.filter(
                        (p) => !results.some((media) => media.id === p.id)
                      )
                    : uniqBy([...selected, ...results], 'id')
                )
              }
              className="h-[36px] px-[10px] text-[13px] font-[600] text-newTableTextFocused hover:underline whitespace-nowrap mobile:ms-auto disabled:opacity-50"
            >
              {pageSelected
                ? t('unselect_page', 'Unselect page')
                : t('select_all_on_page', 'Select all on this page')}
            </button>
            {!!clients?.length && (
              <MoveToClient
                clients={clients}
                disabled={!selected.length || moving}
                onMove={moveSelected}
              />
            )}
            <MediaPost media={selected} className="!h-[36px] !text-[13px]" />
            <button
              type="button"
              disabled={!selected.length}
              onClick={deleteSelected}
              className="h-[36px] px-[14px] rounded-[10px] border border-red-500/30 text-[13px] font-[600] text-red-600 dark:text-red-400 hover:bg-red-500/10 disabled:opacity-50 disabled:pointer-events-none"
            >
              {t('delete', 'Delete')}
            </button>
            <button
              type="button"
              onClick={stopSelecting}
              aria-label={t('done', 'Done')}
              className={clsx(iconButton, 'mobile:hidden')}
            >
              <CreativeIcon name="close" size={16} />
            </button>
          </div>
        )}
        {!standalone && (
          <div className="flex justify-end items-center mt-[20px] pt-[16px] border-t border-newBorder gap-[8px] mobile:flex-col mobile:items-stretch mobile:mt-[12px] mobile:gap-[10px]">
            {!isEmpty && (
              <div className="hidden mobile:flex gap-[8px] mobile:child:flex-1">
                {importButton}
                {btn}
              </div>
            )}
            {!!selected.length && (
              <div className="me-auto text-[13px] text-textItemBlur mobile:hidden">
                {selected.length} {t('selected', 'selected')}
              </div>
            )}
            <button
              type="button"
              onClick={() => modals.closeCurrent()}
              className="cursor-pointer h-[40px] px-[14px] items-center justify-center rounded-[10px] border border-btnBorder bg-btnSimple text-[14px] font-[500] hover:bg-btnHover flex mobile:hidden"
            >
              {t('cancel', 'Cancel')}
            </button>
            {/* what is selected can be on another page or under another filter */}
            {(!isEmpty || !!selected.length) && (
              <button
                type="button"
                onClick={addMedia}
                disabled={selected.length === 0}
                className="cursor-pointer text-white h-[40px] px-[16px] items-center justify-center bg-btnPrimary text-[14px] font-[600] flex rounded-[10px] hover:brightness-[1.15] transition-[filter] disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:brightness-100"
              >
                {t('add_selected_media', 'Add selected media')}
              </button>
            )}
          </div>
        )}
      </div>
    </DropFiles>
  );
};
export const MultiMediaComponent: FC<{
  label: string;
  description: string;
  mediaNotAvailable?: boolean;
  dummy: boolean;
  allData: {
    content: string;
    id?: string;
    image?: Array<{
      id: string;
      path: string;
    }>;
  }[];
  value?: Array<{
    path: string;
    id: string;
  }>;
  text: string;
  name: string;
  error?: any;
  onOpen?: () => void;
  onClose?: () => void;
  toolBar?: React.ReactNode;
  // after the tools, outside of their scroll
  toolBarEnd?: React.ReactNode;
  toolsClassName?: string;
  toolsStyle?: React.CSSProperties;
  information?: React.ReactNode;
  insertInContent?: (media: Array<{ id: string; path: string }>) => void;
  onChange: (event: {
    target: {
      name: string;
      value?: Array<{
        id: string;
        path: string;
        alt?: string;
        thumbnail?: string;
        thumbnailTimestamp?: number;
      }>;
    };
  }) => void;
}> = (props) => {
  const {
    name,
    error,
    text,
    onChange,
    value,
    allData,
    dummy,
    toolBar,
    toolBarEnd,
    toolsClassName,
    toolsStyle,
    information,
    mediaNotAvailable,
    insertInContent,
  } = props;
  const user = useUser();
  const modals = useModals();
  const t = useT();
  useEffect(() => {
    if (value) {
      setCurrentMedia(value);
    }
  }, [value]);

  const [currentMedia, setCurrentMedia] = useState(value);
  const mediaDirectory = useMediaDirectory();
  const changeMedia = useCallback(
    (
      m:
        | {
            path: string;
            id: string;
          }
        | {
            path: string;
            id: string;
          }[]
    ) => {
      const mediaArray = Array.isArray(m) ? m : [m];
      if (insertInContent) {
        insertInContent(mediaArray);
        return;
      }

      const newMedia = [...(currentMedia || []), ...mediaArray];
      setCurrentMedia(newMedia);
      onChange({
        target: {
          name,
          value: newMedia,
        },
      });
    },
    [currentMedia, insertInContent]
  );
  const showModal = useCallback(() => {
    modals.openModal({
      title: t('media_library', 'Media library'),
      closeOnEscape: true,
      fullScreen: true,
      size: mediaLibrarySize(),
      height: mediaLibrarySize(),
      children: (close) => (
        <MediaBox
          setMedia={changeMedia}
          closeModal={close}
          type={insertInContent ? 'image' : undefined}
        />
      ),
    });
  }, [changeMedia, insertInContent, t]);

  const clearMedia = useCallback(
    (topIndex: number) => () => {
      const newMedia = currentMedia?.filter((f, index) => index !== topIndex);
      setCurrentMedia(newMedia);
      onChange({
        target: {
          name,
          value: newMedia,
        },
      });
    },
    [currentMedia]
  );

  return (
    <>
      <div className="b1 flex flex-col gap-[8px] mobile:gap-[16px] rounded-bl-[8px] select-none w-full">
        <div className="flex gap-[10px] px-[12px] mobile:px-0 mobile:empty:hidden">
          {!!currentMedia?.length && (
            <ReactSortable
              list={currentMedia}
              setList={(value) =>
                onChange({ target: { name: 'upload', value } })
              }
              className="flex gap-[10px] sortable-container"
              animation={200}
              swap={true}
              handle=".dragging"
            >
              {currentMedia.map((media, index) => (
                  <div key={media.id} className="cursor-pointer rounded-[5px] w-[40px] h-[40px] mobile:w-[60px] mobile:h-[60px] mobile:rounded-[8px] border-2 mobile:border-0 border-tableBorder relative flex transition-all">
                    <DragHandleIcon className="z-[20] dragging absolute pe-[1px] pb-[3px] -start-[4px] -top-[4px] cursor-move" />

                    <div className="w-full h-full relative group">
                      <div
                        onClick={async () => {
                          modals.openModal({
                            title: t('media_settings', 'Media settings'),
                            size: '720px',
                            children: (close) => (
                              <MediaComponentInner
                                media={media as any}
                                onClose={close}
                                onSelect={(value: any) => {
                                  onChange({
                                    target: {
                                      name: 'upload',
                                      value: currentMedia.map((p) => {
                                        if (p.id === media.id) {
                                          return {
                                            ...p,
                                            ...value,
                                          };
                                        }
                                        return p;
                                      }),
                                    },
                                  });
                                }}
                              />
                            ),
                          });
                        }}
                        className="absolute top-[50%] left-[50%] -translate-x-[50%] -translate-y-[50%] bg-black/80 rounded-[10px] opacity-0 group-hover:opacity-100 transition-opacity z-[9]"
                      >
                        <MediaSettingsIcon className="cursor-pointer relative z-[200]" />
                      </div>
                      {hasExtension(media?.path, 'mp4') ? (
                        <VideoFrame url={mediaDirectory.set(media?.path)} />
                      ) : hasExtension(media?.path, 'pdf') ? (
                        <PdfTile className="rounded-[4px] mobile:rounded-[8px]" />
                      ) : (
                        <MediaImage
                          className="w-full h-full object-cover rounded-[4px] mobile:rounded-[8px]"
                          width={64}
                          src={mediaDirectory.set(media?.path)}
                        />
                      )}
                    </div>

                    <CloseCircleIcon
                      onClick={clearMedia(index)}
                      className="absolute -end-[4px] -top-[4px] mobile:-end-[8px] mobile:-top-[8px] mobile:w-[24px] mobile:h-[24px] z-[20] rounded-full bg-white"
                    />
                  </div>
              ))}
            </ReactSortable>
          )}
        </div>
        {/* on phones the info stays with the post, the tools can move to the bottom */}
        {information && (
          <div className="hidden mobile:flex justify-end">{information}</div>
        )}
        <div
          className={clsx(
            'flex gap-[8px] px-[12px] mobile:px-0 border-t border-newColColor mobile:border-t-0 w-full b1 text-textColor',
            toolsClassName
          )}
          style={toolsStyle}
        >
          <div className="flex gap-[8px] mobile:gap-[4px] mobile:flex-1 mobile:min-w-0 mobile:overflow-x-auto mobile:scrollbar-none b1">
            {!mediaNotAvailable && (
              <div className="flex py-[10px] mobile:py-0 mobile:shrink-0 b2 items-center gap-[4px]">
                <div
                  {...clickable(showModal, t('insert_media', 'Insert media'))}
                  className="cursor-pointer h-[30px] mobile:h-[40px] mobile:min-w-[40px] rounded-[6px] mobile:rounded-[8px] justify-center items-center flex border border-btnBorder bg-btnSimple hover:bg-btnHover px-[8px]"
                >
                  <div className="flex gap-[8px] items-center">
                    <div>
                      <InsertMediaIcon className="mobile:w-[20px] mobile:h-[20px]" />
                    </div>
                    <div className="text-[10px] font-[600] maxMedia:hidden block">
                      {t('insert_media', 'Insert media')}
                    </div>
                  </div>
                </div>
                {!insertInContent && (
                  <ThirdPartyMedia allData={allData} onChange={changeMedia} />
                )}

                {!!user?.tier?.ai && (
                  <>
                    <AiImage value={text} onChange={changeMedia} />
                    {!insertInContent && (
                      <AiVideo value={text} onChange={changeMedia} />
                    )}
                  </>
                )}
                <CanvaButton
                  onChange={changeMedia}
                  formats={insertInContent ? ['png'] : undefined}
                  iconClassName="w-[16px] h-[16px] mobile:w-[20px] mobile:h-[20px]"
                  className="cursor-pointer h-[30px] mobile:h-[40px] rounded-[6px] mobile:rounded-[8px] justify-center items-center flex gap-[5px] border border-btnBorder bg-btnSimple hover:bg-btnHover px-[8px] text-[10px] font-[600]"
                />
              </div>
            )}
            {/* separates the media buttons from the toolbar, nothing to separate without one */}
            {!mediaNotAvailable && !!toolBar && (
              <div className="text-newColColor h-full flex items-center mobile:shrink-0 mobile:px-[4px]">
                <VerticalDividerIcon />
              </div>
            )}
            {!!toolBar && (
              <div className="flex py-[10px] mobile:py-0 mobile:shrink-0 b2 items-center gap-[4px]">
                {toolBar}
              </div>
            )}
            {!!toolBar && (
              <div className="hidden mobile:block sticky end-0 shrink-0 w-[40px] pointer-events-none bg-gradient-to-l rtl:bg-gradient-to-r from-newBgColorInner" />
            )}
          </div>
          {toolBarEnd}
          {information && (
            <div className="flex-1 justify-end flex py-[10px] mobile:hidden b2 items-center gap-[4px]">
              {information}
            </div>
          )}
        </div>
      </div>
      <div className="text-[12px] text-red-600 dark:text-red-400">{error}</div>
    </>
  );
};
export const MediaComponent: FC<{
  label: string;
  description: string;
  value?: {
    path: string;
    id: string;
  };
  name: string;
  onChange: (event: {
    target: {
      name: string;
      value?: {
        id: string;
        path: string;
      };
    };
  }) => void;
  type?: 'image' | 'video';
}> = (props) => {
  const t = useT();

  // one picture, like a cover
  const { name, type = 'image', label, description, onChange, value } = props;
  const { getValues } = useSettings();
  const user = useUser();
  useEffect(() => {
    const settings = getValues()[props.name];
    if (settings) {
      setCurrentMedia(settings);
    }
  }, []);
  const [currentMedia, setCurrentMedia] = useState(value);
  const modals = useModals();
  const mediaDirectory = useMediaDirectory();

  const changeMedia = useCallback((m: { path: string; id: string }[]) => {
    setCurrentMedia(m[0]);
    onChange({
      target: {
        name,
        value: m[0],
      },
    });
  }, []);
  const showModal = useCallback(() => {
    modals.openModal({
      title: t('media_library', 'Media library'),
      closeOnEscape: true,
      fullScreen: true,
      size: mediaLibrarySize(),
      height: mediaLibrarySize(),
      children: (close) => (
        <MediaBox setMedia={changeMedia} closeModal={close} type={type} />
      ),
    });
  }, [t]);
  const clearMedia = useCallback(() => {
    setCurrentMedia(undefined);
    onChange({
      target: {
        name,
        value: undefined,
      },
    });
  }, [value]);
  return (
    <div className="flex flex-col gap-[8px]">
      <div className="text-[14px]">{label}</div>
      <div className="text-[12px]">{description}</div>
      {!!currentMedia && (
        <div className="my-[20px] cursor-pointer w-[200px] h-[200px] border-2 border-tableBorder">
          <a
            href={mediaDirectory.set(currentMedia.path)}
            target="_blank"
            rel="noreferrer"
          >
            <MediaImage
              className="w-full h-full object-cover"
              width={200}
              src={currentMedia.path}
            />
          </a>
        </div>
      )}
      <div className="flex gap-[5px]">
        <Button onClick={showModal}>{t('select', 'Select')}</Button>
        <Button secondary={true} onClick={clearMedia}>
          {t('clear', 'Clear')}
        </Button>
      </div>
    </div>
  );
};
