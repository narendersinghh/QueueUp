'use client';

import React, { FC, useCallback, useState } from 'react';
import copy from 'copy-to-clipboard';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { Button } from '@gitroom/react/form/button';
import { useToaster } from '@gitroom/react/toaster/toaster';
import { deleteDialog } from '@gitroom/react/helpers/delete.dialog';
import { useModals } from '@gitroom/frontend/components/layout/new-modal';
import {
  CreativeSummary,
  useCreativeAction,
  useCreativeClientLink,
} from '@gitroom/frontend/components/creatives/use.creatives';

// the address of the page of the client, to copy or to send right away
const ShareLink: FC<{ token: string }> = ({ token }) => {
  const t = useT();
  const toaster = useToaster();
  const url = `${window.location.origin}/review/creatives/${token}`;
  const message = t(
    'client_link_message',
    'Hi! This is your page with all the posts we make for you. Open it anytime to see what is new, approve it or tell us what to change: {{url}}',
    { url, interpolation: { escapeValue: false } }
  );
  const share =
    'h-[36px] px-[14px] rounded-[10px] border border-btnBorder bg-btnSimple hover:bg-btnHover flex items-center justify-center text-[13px] font-[600] text-newTextColor';
  return (
    <>
      <div className="flex gap-[8px] mobile:flex-col">
        <input
          readOnly={true}
          value={url}
          aria-label={t('client_approval_link', 'Approval link')}
          onFocus={(e) => e.currentTarget.select()}
          className="flex-1 min-w-0 mobile:flex-none h-[40px] rounded-[10px] border border-btnBorder bg-newBgColorInner px-[12px] text-[14px] outline-none focus:border-btnPrimary"
        />
        <Button
          onClick={() => {
            copy(url);
            toaster.show(
              t('link_copied_to_clipboard', 'Link copied to clipboard')
            );
          }}
        >
          {t('copy_link', 'Copy link')}
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-[8px]">
        <a
          href={`https://wa.me/?text=${encodeURIComponent(message)}`}
          target="_blank"
          rel="noopener noreferrer"
          className={share}
        >
          {t('invite_client_whatsapp', 'Share on WhatsApp')}
        </a>
        <a
          href={`mailto:?subject=${encodeURIComponent(
            t('client_link_subject', 'Your page to approve posts')
          )}&body=${encodeURIComponent(message)}`}
          className={share}
        >
          {t('invite_client_email', 'Email')}
        </a>
        <a
          href={url}
          target="_blank"
          rel="noreferrer"
          className="px-[6px] text-[13px] font-[600] text-newTableTextFocused hover:underline"
        >
          {t('see_what_client_sees', 'See what the client sees')}
        </a>
      </div>
    </>
  );
};

const ClientLink: FC<{ client: { id: string; name: string } }> = ({
  client,
}) => {
  const t = useT();
  const save = useCreativeAction();
  const { data, error, mutate } = useCreativeClientLink(client.id);
  const [saving, setSaving] = useState(false);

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
          'The client cannot open the page anymore. You only need this when the link reached the wrong people: a new link has another address and has to be sent again.'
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
          'client_link_what_it_shows',
          'This client has one link for everything, send it once. The page shows all creatives that you approved or that your team sent to them, new ones appear by themselves. They approve or ask for changes there, without an account.'
        )}
      </div>
      {error ? (
        <div className="text-[14px]">
          {t('try_again_later', 'Please try again in a moment.')}
        </div>
      ) : !data ? (
        <div className="h-[42px] rounded-[10px] bg-newBgLineColor animate-pulse" />
      ) : !data.token ? (
        <Button loading={saving} onClick={() => change('POST')}>
          {t('create_link', 'Create link')}
        </Button>
      ) : (
        <>
          <ShareLink token={data.token} />
          <button
            type="button"
            disabled={saving}
            onClick={turnOff}
            className="self-start text-[13px] font-[600] text-red-600 dark:text-red-400 hover:underline disabled:opacity-50"
          >
            {t('turn_off', 'Turn off')}
          </button>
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

// One click puts the creative on the page of the client, what is left is to
// share the link
export const useSendToClient = () => {
  const t = useT();
  const modals = useModals();
  const toaster = useToaster();
  const save = useCreativeAction();
  return useCallback(
    async ({ id, version, client }: CreativeSummary) => {
      const link = await save<{ token: string | null }>('POST', `/${id}/send`, {
        version,
      });
      if (!link) {
        return;
      }
      const title = t('sent_to_client', '{{client}} can review it now', {
        client: client?.name,
        interpolation: { escapeValue: false },
      });
      // the link is for the client, only managers share it
      if (!link.token) {
        toaster.show(title);
        return;
      }
      modals.openModal({
        title,
        size: 560,
        children: (
          <div className="flex flex-col gap-[16px] text-newTextColor">
            <div className="text-[14px] leading-[21px] text-textItemBlur">
              {t(
                'sent_to_client_hint',
                'It is on their page now, together with everything else for this client. They have one link that stays the same: if they have it already, there is nothing more to send. You get a notification once they answer.'
              )}
            </div>
            <ShareLink token={link.token} />
          </div>
        ),
      });
    },
    [modals, toaster, save, t]
  );
};
