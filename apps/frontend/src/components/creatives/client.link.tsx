'use client';

import React, { FC, useCallback, useState } from 'react';
import copy from 'copy-to-clipboard';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { Button } from '@gitroom/react/form/button';
import { useToaster } from '@gitroom/react/toaster/toaster';
import { deleteDialog } from '@gitroom/react/helpers/delete.dialog';
import { useModals } from '@gitroom/frontend/components/layout/new-modal';
import {
  useCreativeAction,
  useCreativeClientLink,
} from '@gitroom/frontend/components/creatives/use.creatives';

const ClientLink: FC<{ client: { id: string; name: string } }> = ({
  client,
}) => {
  const t = useT();
  const toaster = useToaster();
  const save = useCreativeAction();
  const { data, error, mutate } = useCreativeClientLink(client.id);
  const [saving, setSaving] = useState(false);
  const url = data?.token
    ? `${window.location.origin}/review/creatives/${data.token}`
    : '';

  const change = async (method: 'POST' | 'DELETE') => {
    setSaving(true);
    const link = await save<{ token: string | null }>(
      method,
      `/clients/${client.id}/link`
    );
    setSaving(false);
    if (link) {
      mutate(link, { revalidate: false });
    }
  };

  const turnOff = async () => {
    if (
      await deleteDialog(
        t(
          'client_link_off_confirm',
          'The client cannot open the page anymore. A new link has another address.'
        ),
        t('turn_off', 'Turn off')
      )
    ) {
      await change('DELETE');
    }
  };

  return (
    <div className="flex flex-col gap-[16px] text-newTextColor">
      <div className="text-[14px] leading-[21px] text-textItemBlur">
        {t(
          'client_link_explain',
          'Send this link to your client. The page shows every creative you approved for them, and new ones appear by themselves. They approve or ask for changes there, without an account.'
        )}
      </div>
      {error ? (
        <div className="text-[14px]">
          {t('try_again_later', 'Please try again in a moment.')}
        </div>
      ) : !data ? (
        <div className="h-[42px] rounded-[10px] bg-newBgLineColor animate-pulse" />
      ) : !url ? (
        <Button loading={saving} onClick={() => change('POST')}>
          {t('create_link', 'Create link')}
        </Button>
      ) : (
        <>
          <div className="flex gap-[8px] mobile:flex-col">
            <input
              readOnly={true}
              value={url}
              aria-label={t('client_approval_link', 'Approval link')}
              onFocus={(e) => e.currentTarget.select()}
              className="flex-1 min-w-0 h-[40px] rounded-[10px] border border-newBorder bg-newBgColorInner px-[12px] text-[14px] outline-none focus:border-btnPrimary"
            />
            <Button
              onClick={() => {
                copy(url);
                toaster.show(
                  t('link_copied_to_clipboard', 'Link copied to clipboard')
                );
              }}
            >
              {t('copy_link', 'Copy Link')}
            </Button>
          </div>
          <div className="flex items-center justify-between gap-[12px] text-[13px] font-[600]">
            <a
              href={url}
              target="_blank"
              rel="noreferrer"
              className="text-textItemFocused hover:underline"
            >
              {t('see_what_client_sees', 'See what the client sees')}
            </a>
            <button
              type="button"
              disabled={saving}
              onClick={turnOff}
              className="text-red-600 dark:text-red-400 hover:underline disabled:opacity-50"
            >
              {t('turn_off', 'Turn off')}
            </button>
          </div>
        </>
      )}
    </div>
  );
};

export const useClientLink = () => {
  const t = useT();
  const modals = useModals();
  return useCallback(
    (client: { id: string; name: string }) =>
      modals.openModal({
        title: t('client_approval_page', 'Approval page for {{client}}', {
          client: client.name,
          interpolation: { escapeValue: false },
        }),
        size: 560,
        children: <ClientLink client={client} />,
      }),
    [modals, t]
  );
};
