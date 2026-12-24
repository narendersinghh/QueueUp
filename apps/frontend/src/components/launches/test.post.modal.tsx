'use client';

import React, { FC, useCallback, useState } from 'react';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { Button } from '@gitroom/react/form/button';
import { useModals } from '@gitroom/frontend/components/layout/new-modal';
import {
  MediaBox,
  mediaLibrarySize,
} from '@gitroom/frontend/components/media/media.component';
import { useMediaDirectory } from '@gitroom/react/helpers/use.media.directory';
import { isWebUrl } from '@gitroom/frontend/components/reports/client.report.modal';

interface TestPostResult {
  published: boolean;
  releaseURL?: string;
  canDelete?: boolean;
  deleted?: boolean;
  warning?: string;
  error?: string;
  reconnect?: boolean;
}

// "Send test post" of a channel: publishes a short post right away and
// deletes it again when the platform allows it, nothing reaches the calendar
export const TestPostModal: FC<{
  id: string;
  name: string;
  canDeletePost: boolean;
  // the platform only takes videos, a sample one is sent
  video?: boolean;
  note?: string;
  close: () => void;
}> = ({ id, name, canDeletePost, video, note, close }) => {
  const t = useT();
  const fetch = useFetch();
  const modals = useModals();
  const mediaDirectory = useMediaDirectory();
  const [media, setMedia] = useState<{ id: string; path: string }>();
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<TestPostResult>();

  const pickImage = useCallback(() => {
    modals.openModal({
      title: t('media_library', 'Media library'),
      closeOnEscape: true,
      fullScreen: true,
      size: mediaLibrarySize(),
      height: mediaLibrarySize(),
      children: (closeLibrary) => (
        <MediaBox
          type="image"
          setMedia={(selected) => setMedia(selected[0])}
          closeModal={closeLibrary}
        />
      ),
    });
  }, [t]);

  const send = useCallback(async () => {
    setLoading(true);
    setResult(undefined);
    try {
      const response = await fetch(`/integrations/${id}/test-post`, {
        method: 'POST',
        body: JSON.stringify(
          media ? { media: { id: media.id, path: media.path } } : {}
        ),
      });
      const data = await response.json().catch(() => ({}));
      setResult(
        response.ok
          ? data
          : {
              published: false,
              error:
                (Array.isArray(data?.message)
                  ? data.message.join(', ')
                  : data?.message) ||
                t('test_post_failed', 'The test post could not be sent'),
            }
      );
    } catch (err) {
      setResult({
        published: false,
        error: t('test_post_failed', 'The test post could not be sent'),
      });
    } finally {
      setLoading(false);
    }
  }, [id, media, t]);

  return (
    <div className="flex flex-col gap-[16px] max-w-[552px]">
      <div className="text-[14px] leading-[21px] text-textItemBlur">
        {t(
          'test_post_description',
          'A short post ("QueueUp test post — please ignore" with the time) is published on {{name}} right now, to check that this channel really publishes. Nothing is added to your calendar.',
          { name, interpolation: { escapeValue: false } }
        )}{' '}
        {canDeletePost
          ? t(
              'test_post_will_delete',
              'It is deleted again right after it is published.'
            )
          : t(
              'test_post_stays_up',
              'This platform does not let QueueUp delete posts: the test post stays up and you get its link to delete it yourself.'
            )}
      </div>

      {!!note && (
        <div className="text-[14px] leading-[21px] text-textItemBlur">
          {note}
        </div>
      )}

      {!video && (
        <div className="flex flex-col gap-[8px]">
          <div className="text-[14px] font-[600]">
            {t('test_post_image', 'Image (optional)')}
          </div>
          {media ? (
            <div className="flex items-center gap-[12px]">
              <img
                src={mediaDirectory.set(media.path)}
                alt=""
                className="w-[64px] h-[64px] rounded-[8px] object-cover border border-newBorder"
              />
              <Button
                secondary={true}
                disabled={loading}
                onClick={() => setMedia(undefined)}
              >
                {t('remove', 'Remove')}
              </Button>
            </div>
          ) : (
            <div>
              <Button secondary={true} disabled={loading} onClick={pickImage}>
                {t('test_post_add_image', 'Add an image')}
              </Button>
            </div>
          )}
        </div>
      )}

      {!!result &&
        (result.published ? (
          <div className="flex flex-col gap-[6px] rounded-[10px] border border-emerald-500/25 bg-emerald-500/10 p-[12px] text-[14px] text-emerald-700 dark:text-emerald-400">
            <div className="font-[600]">
              {result.deleted
                ? t(
                    'test_post_published_deleted',
                    'Published, then deleted again'
                  )
                : t('test_post_published_left_up', 'Published and left up')}
            </div>
            {!result.deleted && (
              <div>
                {result.canDelete
                  ? t(
                      'test_post_delete_failed',
                      'The platform did not delete it, please delete it yourself.'
                    )
                  : t(
                      'test_post_delete_manually',
                      'This platform does not let QueueUp delete posts, please delete it yourself.'
                    )}
              </div>
            )}
            {!!result.warning && <div>{result.warning}</div>}
            {isWebUrl(result.releaseURL) && (
              <a
                href={result.releaseURL}
                target="_blank"
                rel="noopener noreferrer"
                className="underline break-all"
              >
                {result.releaseURL}
              </a>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-[6px] rounded-[10px] border border-red-500/30 bg-red-500/10 p-[12px] text-[14px] text-red-600 dark:text-red-400">
            <div className="font-[600]">
              {t('test_post_not_published', 'Not published')}
            </div>
            <div>{result.error}</div>
            {result.reconnect && (
              <div>
                {t(
                  'test_post_reconnect',
                  'Reconnect the channel from its menu, then try again.'
                )}
              </div>
            )}
          </div>
        ))}

      <div className="flex justify-end gap-[8px] mobile:flex-col-reverse">
        <Button secondary={true} onClick={close}>
          {result ? t('close', 'Close') : t('cancel', 'Cancel')}
        </Button>
        <Button loading={loading} onClick={send}>
          {result
            ? t('test_post_send_again', 'Send again')
            : t('send_test_post', 'Send test post')}
        </Button>
      </div>
    </div>
  );
};
