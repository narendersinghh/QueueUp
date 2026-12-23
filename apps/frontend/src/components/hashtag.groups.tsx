import { clickable } from '@gitroom/frontend/components/launches/helpers/clickable';
import { FC, useCallback, useMemo } from 'react';
import { uniq } from 'lodash';
import clsx from 'clsx';
import { HashtagGroupsComponent } from '@gitroom/frontend/components/settings/hashtag.groups.component';
import { useModals } from '@gitroom/frontend/components/layout/new-modal';
import { useLaunchStore } from '@gitroom/frontend/components/new-launch/store';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { useToaster } from '@gitroom/react/toaster/toaster';
import {
  extractHashtags,
  MAX_HASHTAGS,
  missingHashtags,
  normalizeHashtags,
} from '@gitroom/helpers/utils/hashtags';

export const HashtagGroupsBox: FC<{
  editor: any;
}> = ({ editor }) => {
  const modals = useModals();
  const toaster = useToaster();
  const t = useT();

  // the groups of a customer show when all the selected channels are of that customer
  const customer = useLaunchStore((state) => {
    const customers = uniq(
      state.selectedIntegrations.map((p) => p.integration?.customer?.id || '')
    );
    return customers.length === 1 ? customers[0] : '';
  });

  const appendHashtags = useCallback(
    (close: () => void) => (hashtags: string[]) => {
      const missing = missingHashtags(editor?.getText?.() || '', hashtags);
      close();
      if (!missing.length) {
        toaster.show(
          t('hashtags_already_in_post', 'The hashtags are already in the post'),
          'warning'
        );
        return;
      }

      const text = missing.join(' ');
      if (editor?.isEmpty) {
        editor?.chain()?.focus()?.insertContent(text)?.run();
        return;
      }

      // a new line at the end of the post
      editor
        ?.chain()
        ?.focus('end')
        ?.insertContent({
          type: 'paragraph',
          content: [{ type: 'text', text }],
        })
        ?.run();
    },
    [editor, t]
  );

  const openHashtagGroups = useCallback(() => {
    modals.openModal({
      title: t('hashtag_groups', 'Hashtag groups'),
      withCloseButton: true,
      children: (close) => (
        <HashtagGroupsComponent
          customer={customer || undefined}
          appendHashtags={appendHashtags(close)}
          postHashtags={normalizeHashtags(
            extractHashtags(editor?.getText?.({ blockSeparator: '\n' }) || '')
          )}
        />
      ),
    });
  }, [appendHashtags, customer, editor, t]);

  return (
    <div
      {...clickable(openHashtagGroups, t('add_saved_hashtags', 'Add saved hashtags'))}
      data-tooltip-id="tooltip"
      data-tooltip-content={t('add_saved_hashtags', 'Add saved hashtags')}
      className="select-none cursor-pointer rounded-[6px] mobile:rounded-[8px] px-[8px] h-[30px] mobile:px-0 mobile:w-[40px] mobile:h-[40px] border border-btnBorder bg-btnSimple hover:bg-btnHover flex justify-center items-center gap-[4px] text-[16px] mobile:text-[20px] font-[600]"
    >
      #
      <span className="text-[12px] font-[500] mobile:hidden">
        {t('hashtags', 'Hashtags')}
      </span>
    </div>
  );
};

// how many hashtags the post has, Instagram allows up to 30
export const HashtagCounter: FC<{ text: string }> = ({ text }) => {
  const t = useT();
  const total = useMemo(() => extractHashtags(text).length, [text]);
  const tooMany = total > MAX_HASHTAGS;

  if (!total) {
    return null;
  }

  return (
    <div
      data-tooltip-id="tooltip"
      data-tooltip-content={
        tooMany
          ? t(
              'too_many_hashtags',
              'Instagram allows up to 30 hashtags in a post'
            )
          : t('hashtags_in_post', 'Hashtags in the post')
      }
      className={clsx(
        'text-[10px] mobile:text-[12px] font-[600] mobile:font-[500] whitespace-nowrap',
        tooMany ? 'text-[#FF3F3F]' : 'text-newTextColor/40'
      )}
    >
      # {total}
      {tooMany && `/${MAX_HASHTAGS}`}
    </div>
  );
};
