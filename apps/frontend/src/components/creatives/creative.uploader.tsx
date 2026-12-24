'use client';

import React, { FC, useCallback, useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { useDropzone } from 'react-dropzone';
import { ReactSortable } from 'react-sortablejs';
import { useVariables } from '@gitroom/react/helpers/variable.context';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { useUppyUploader } from '@gitroom/frontend/components/media/new.uploader';
import {
  CanvaButton,
  CanvaMedia,
} from '@gitroom/frontend/components/canva/canva.button';
import { CreativeMedia } from '@gitroom/frontend/components/creatives/use.creatives';
import {
  CreativeIcon,
  isVideo,
  MediaThumb,
  PlayBadge,
} from '@gitroom/frontend/components/creatives/creatives.ui';

interface UploadingFile {
  id: string;
  name: string;
  progress: number;
}

// a design is made on top of a form, a pasted file is for the one in front
const uploaders: symbol[] = [];

// Upload images and videos by click, drop or paste, and put them in order.
// It only uploads: designers and content creators don't see the media library
export const CreativeUploader: FC<{
  value: CreativeMedia[];
  onChange: (media: CreativeMedia[]) => void;
  onUploading: (uploading: boolean) => void;
  imagesOnly?: boolean;
  // a new file takes the place of the old one
  single?: boolean;
  // the id of the message that says what is wrong
  errorId?: string;
  // where a file comes from, on its tile
  labelOf?: (media: CreativeMedia) => string | undefined;
  // what a logo is shown on, completely
  background?: string;
  // of two in one form, a pasted file is for the other one until this is used
  second?: boolean;
}> = ({
  value,
  onChange,
  onUploading,
  imagesOnly,
  single,
  errorId,
  labelOf,
  background,
  second,
}) => {
  const t = useT();
  const [uploading, setUploading] = useState<UploadingFile[]>([]);
  // the uploader keeps its first callbacks
  const latest = useRef({ value, onChange, onUploading });
  latest.current = { value, onChange, onUploading };

  const uppy = useUppyUploader({
    allowedFileTypes: imagesOnly
      ? 'image/*'
      : 'image/*,video/mp4,application/pdf',
    onUploadSuccess: (files) => {
      latest.current.onChange([
        ...latest.current.value,
        ...(files as any[])
          .filter((file) => file?.id)
          .map(({ id, path, thumbnail, alt }) => ({
            id,
            path,
            thumbnail,
            alt,
          })),
      ]);
    },
    onStart: () => latest.current.onUploading(true),
    onEnd: () => {
      latest.current.onUploading(false);
      setUploading([]);
    },
  });

  useEffect(() => {
    const show = () =>
      setUploading(
        uppy.getFiles().map((file: any) => ({
          id: file.id,
          name: file.name,
          progress: file.progress?.percentage || 0,
        }))
      );
    uppy.on('file-added', show);
    uppy.on('upload-progress', show);
    uppy.on('file-removed', show);
    return () => {
      uppy.off('file-added', show);
      uppy.off('upload-progress', show);
      uppy.off('file-removed', show);
    };
  }, [uppy]);

  const add = useCallback(
    (files: File[]) => {
      for (const file of files) {
        try {
          uppy.addFile({
            name: file.name,
            type: file.type,
            data: file,
            source: 'local',
          });
        } catch (err) {
          /** the same file is already uploading **/
        }
      }
    },
    [uppy]
  );

  const [uploader] = useState(() => Symbol());
  useEffect(() => {
    uploaders.splice(second ? -1 : uploaders.length, 0, uploader);
    return () => {
      uploaders.splice(uploaders.indexOf(uploader), 1);
    };
  }, [uploader, second]);
  // the one that is pointed at gets a pasted file
  const use = useCallback(() => {
    uploaders.splice(uploaders.indexOf(uploader), 1);
    uploaders.push(uploader);
  }, [uploader]);

  useEffect(() => {
    const paste = (event: ClipboardEvent) => {
      const files = Array.from(event.clipboardData?.files || []);
      if (
        !files.length ||
        uploaders[uploaders.length - 1] !== uploader ||
        // text of Word or Excel comes with a picture of itself
        (/^(INPUT|TEXTAREA)$/.test((event.target as HTMLElement)?.tagName) &&
          event.clipboardData?.getData('text/plain'))
      ) {
        return;
      }
      event.preventDefault();
      add(files);
    };
    document.addEventListener('paste', paste);
    return () => document.removeEventListener('paste', paste);
  }, [add, uploader]);

  const { mediaProcessing } = useVariables();
  const { getRootProps, getInputProps, isDragActive, open } = useDropzone({
    onDrop: add,
    noClick: true,
    noKeyboard: true,
  });

  const remove = useCallback(
    (id: string) => () => onChange(value.filter((media) => media.id !== id)),
    [value, onChange]
  );

  const addFromCanva = useCallback(
    (files: CanvaMedia[]) =>
      onChange([
        ...value,
        ...files.map(({ id, path, thumbnail, alt }) => ({
          id,
          path,
          thumbnail,
          alt,
        })),
      ]),
    [value, onChange]
  );

  const hasFiles = !!value.length || !!uploading.length;
  const tile =
    'relative w-[104px] h-[104px] mobile:w-[88px] mobile:h-[88px] rounded-[10px] overflow-hidden border border-newBorder bg-newBgLineColor';

  return (
    <div
      {...getRootProps()}
      onPointerEnter={use}
      onFocusCapture={use}
      className={clsx(
        'rounded-[12px] border-[1.5px] border-dashed transition-colors whitespace-normal',
        isDragActive
          ? 'border-btnPrimary bg-boxFocused'
          : errorId
          ? 'border-red-600 dark:border-red-400'
          : 'border-newSep',
        hasFiles && 'p-[12px]'
      )}
    >
      <input
        {...getInputProps()}
        accept={
          imagesOnly
            ? 'image/*'
            : `image/*,video/mp4,${
                mediaProcessing ? 'video/quicktime,' : ''
              }application/pdf`
        }
      />
      {!hasFiles && (
        <button
          type="button"
          onClick={open}
          aria-invalid={!!errorId}
          aria-describedby={errorId}
          className="w-full flex flex-col items-center justify-center gap-[4px] py-[28px] px-[16px] rounded-[12px] outline-none focus-visible:ring-2 focus-visible:ring-btnPrimary"
        >
          <span className="w-[40px] h-[40px] rounded-[11px] bg-boxFocused text-textItemFocused flex items-center justify-center mb-[6px]">
            <CreativeIcon name="upload" size={20} />
          </span>
          <span className="text-[14px] font-[600] text-newTextColor">
            {isDragActive
              ? t('drop_to_upload', 'Drop to upload')
              : single
              ? t('add_an_image', 'Add an image')
              : imagesOnly
              ? t('add_images', 'Add images')
              : t('add_images_video_pdf', 'Add images, a video or a PDF')}
          </span>
          <span className="text-[13px] text-textItemBlur mobile:hidden">
            {t(
              'add_images_or_video_hint',
              'Click to choose, drop files here, or paste'
            )}{' '}
            {!imagesOnly &&
              t('pdf_for_linkedin', 'A PDF can be posted on LinkedIn.')}
          </span>
        </button>
      )}
      {!hasFiles && (
        <div className="flex justify-center pb-[20px] empty:hidden">
          <CanvaButton
            onChange={addFromCanva}
            formats={imagesOnly ? ['png'] : undefined}
            className="h-[36px] px-[14px] rounded-[10px] border border-btnBorder bg-btnSimple text-newTextColor hover:bg-btnHover flex items-center gap-[8px] text-[13px] font-[600] transition-colors outline-none focus-visible:ring-2 focus-visible:ring-btnPrimary"
          />
        </div>
      )}
      {hasFiles && (
        <div className="flex flex-wrap gap-[10px]">
          <ReactSortable
            list={value as any[]}
            // only a new order, it also calls this on every render
            setList={(list) => {
              if (
                list.map((p) => p.id).join() !== value.map((p) => p.id).join()
              ) {
                onChange(
                  list.map(({ id, path, thumbnail, alt }: any) => ({
                    id,
                    path,
                    thumbnail,
                    alt,
                  }))
                );
              }
            }}
            animation={200}
            filter="button"
            preventOnFilter={false}
            className="contents"
          >
            {value.map((media, index) => (
              <div
                key={media.id}
                className={clsx(tile, 'cursor-move', background)}
              >
                <MediaThumb media={media} contain={!!background} />
                {isVideo(media) && <PlayBadge size={30} />}
                {value.length > 1 && (
                  <span className="absolute top-[6px] start-[6px] min-w-[20px] h-[20px] px-[5px] rounded-[6px] bg-black/60 text-white text-[12px] font-[600] flex items-center justify-center">
                    {index + 1}
                  </span>
                )}
                {!!labelOf?.(media) && (
                  <span className="absolute bottom-0 inset-x-0 px-[4px] py-[3px] bg-black/70 text-white text-[12px] leading-[15px] font-[500] text-center">
                    {labelOf(media)}
                  </span>
                )}
                <button
                  type="button"
                  onClick={remove(media.id)}
                  aria-label={t('remove', 'Remove')}
                  className="absolute top-[4px] end-[4px] w-[26px] h-[26px] rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center"
                >
                  <CreativeIcon name="close" size={14} />
                </button>
              </div>
            ))}
          </ReactSortable>
          {uploading.map((file) => (
            <div
              key={file.id}
              className={clsx(
                tile,
                'flex flex-col justify-end gap-[6px] p-[8px]'
              )}
            >
              <div className="text-[12px] leading-[15px] text-textItemBlur line-clamp-2 [overflow-wrap:anywhere]">
                {file.name}
              </div>
              <div
                role="progressbar"
                aria-valuenow={Math.round(file.progress)}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={file.name}
                className="h-[4px] rounded-full bg-newSep overflow-hidden"
              >
                <div
                  className={clsx(
                    'h-full bg-btnPrimary transition-[width]',
                    // the server is still saving it
                    file.progress >= 100 && 'animate-pulse'
                  )}
                  style={{ width: `${Math.max(file.progress, 6)}%` }}
                />
              </div>
            </div>
          ))}
          <button
            type="button"
            onClick={open}
            aria-invalid={!!errorId}
            aria-describedby={errorId}
            className="w-[104px] h-[104px] mobile:w-[88px] mobile:h-[88px] rounded-[10px] border border-btnBorder bg-btnSimple text-textItemBlur hover:text-newTextColor hover:bg-btnHover flex flex-col items-center justify-center gap-[4px] text-[12px] font-[500] transition-colors outline-none focus-visible:ring-2 focus-visible:ring-btnPrimary"
          >
            <CreativeIcon name="plus" />
            {single ? t('replace', 'Replace') : t('add_more', 'Add more')}
          </button>
          <CanvaButton
            onChange={addFromCanva}
            formats={imagesOnly ? ['png'] : undefined}
            iconClassName="w-[18px] h-[18px]"
            className="w-[104px] h-[104px] mobile:w-[88px] mobile:h-[88px] rounded-[10px] border border-btnBorder bg-btnSimple text-textItemBlur hover:text-newTextColor hover:bg-btnHover flex flex-col items-center justify-center gap-[4px] text-[12px] font-[500] transition-colors outline-none focus-visible:ring-2 focus-visible:ring-btnPrimary"
          />
        </div>
      )}
      {value.length > 1 && (
        <div className="text-[12px] text-textItemBlur pt-[10px]">
          {t('drag_to_reorder', 'Drag to change the order')}
        </div>
      )}
    </div>
  );
};
