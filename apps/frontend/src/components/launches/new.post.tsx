import React, { useCallback } from 'react';
import { useModals } from '@gitroom/frontend/components/layout/new-modal';
import { fromUtc } from '@gitroom/frontend/components/layout/set.timezone';
import { useCalendar } from '@gitroom/frontend/components/launches/calendar.context';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { SetSelectionModal } from '@gitroom/frontend/components/launches/calendar';
import { AddEditModal } from '@gitroom/frontend/components/new-launch/add.edit.modal.client';
import { isTouchScreen } from '@gitroom/frontend/components/layout/command.palette';
import { ModalWrapperComponent } from '@gitroom/frontend/components/new-launch/modal.wrapper.component';

// opens the post editor, on the next free slot (of a channel, preselected)
export const useNewPost = () => {
  const fetch = useFetch();
  const modal = useModals();
  const { integrations, reloadCalendarView, sets, signature, customer } =
    useCalendar();
  const t = useT();

  const createAPost = useCallback(async (integration?: string) => {
    const date = (
      await (
        await fetch(
          integration ? `/posts/find-slot/${integration}` : '/posts/find-slot'
        )
      ).json()
    ).date;

    const set: any = !sets.length
      ? undefined
      : await new Promise((resolve) => {
          modal.openModal({
            title: t('select_set', 'Start from a template?'),
            closeOnClickOutside: true,
            closeOnEscape: true,
            withCloseButton: false,
            onClose: () => resolve('exit'),
            classNames: {
              modal: 'text-textColor',
            },
            children: (
              <SetSelectionModal
                sets={sets}
                onSelect={(selectedSet) => {
                  resolve(selectedSet);
                  modal.closeAll();
                }}
                onContinueWithoutSet={() => {
                  resolve(undefined);
                  modal.closeAll();
                }}
              />
            ),
          });
        });

    if (set === 'exit') return;

    modal.openModal({
      id: 'add-edit-modal',
      closeOnClickOutside: false,
      removeLayout: true,
      closeOnEscape: false,
      withCloseButton: false,
      fullScreen: true,
      classNames: {
        modal: 'w-[100%] max-w-[1400px] text-textColor',
      },
      children: (
        <AddEditModal
          allIntegrations={integrations.map((p) => ({
            ...p,
          }))}
          {...(signature?.id && !set
            ? {
                onlyValues: [
                  {
                    content: '\n' + signature.content,
                  },
                ],
              }
            : {})}
          {...(set?.content ? { set: JSON.parse(set.content) } : {})}
          {...(integration ? { selectedChannels: [integration] } : {})}
          customer={customer || undefined}
          reopenModal={() => createAPost(integration)}
          mutate={reloadCalendarView}
          integrations={integrations}
          date={fromUtc(date)}
        />
      ),
      size: '80%',
      title: ``,
    });
  }, [integrations, sets, signature, reloadCalendarView, customer]);
  return createAPost;
};

export const NewPost = () => {
  const t = useT();
  const createAPost = useNewPost();
  return (
    <button
      type="button"
      onClick={() => createAPost()}
      {...(!isTouchScreen() && {
        'data-tooltip-id': 'tooltip',
        'data-tooltip-content': `${t('create_new_post', 'Create post')} (C)`,
      })}
      className="flex-1 h-[40px] px-[14px] group-[.sidebar]:px-0 rounded-[10px] bg-btnPrimary text-white text-[14px] font-[600] flex justify-center items-center gap-[8px] outline-none transition-[filter] hover:brightness-[1.15] focus-visible:ring-[3px] focus-visible:ring-boxFocused shadow-[0_1px_2px_rgba(16,24,40,0.12)]"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width="18"
        height="18"
        viewBox="0 0 20 20"
        fill="none"
        className="min-w-[18px] min-h-[18px]"
      >
        <path
          d="M10 4.167v11.666M4.167 10h11.666"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <div className="whitespace-nowrap group-[.sidebar]:hidden">
        {t('create_new_post', 'Create post')}
      </div>
    </button>
  );
};
