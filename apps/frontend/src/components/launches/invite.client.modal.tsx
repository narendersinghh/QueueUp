'use client';

import React, { FC, useCallback, useMemo, useState } from 'react';
import useSWR from 'swr';
import copy from 'copy-to-clipboard';
import { useModals } from '@gitroom/frontend/components/layout/new-modal';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { useToaster } from '@gitroom/react/toaster/toaster';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { PlatformIcon } from '@gitroom/frontend/components/ui/platform.icon.component';

const expiryOptions = [1, 3, 7, 14];

export const useInviteCustomers = () => {
  const fetch = useFetch();
  const load = useCallback(async (): Promise<
    Array<{ id: string; name: string }>
  > => {
    return (await fetch('/integrations/customers')).json();
  }, []);
  return useSWR('/customers', load);
};

export const fieldClassName =
  'bg-newBgColorInner h-[42px] border-newTableBorder border rounded-[8px] text-textColor px-[12px] text-[14px] outline-none w-full';

const secondaryButtonClassName =
  'h-[40px] px-[16px] rounded-[8px] border border-btnBorder bg-btnSimple text-textColor text-[14px] font-[500] flex items-center justify-center gap-[8px] hover:bg-btnHover';

export const InviteClientModal: FC<{
  identifier: string;
  name: string;
}> = ({ identifier, name }) => {
  const t = useT();
  const fetch = useFetch();
  const toaster = useToaster();
  const { data: customers } = useInviteCustomers();
  const [customerId, setCustomerId] = useState('');
  const [expiresInDays, setExpiresInDays] = useState(7);
  const [loading, setLoading] = useState(false);
  const [link, setLink] = useState<{ url: string; expiresAt: string } | null>(
    null
  );

  const createLink = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch('/integrations/connect-link', {
        method: 'POST',
        body: JSON.stringify({
          integration: identifier,
          expiresInDays,
          ...(customerId ? { customerId } : {}),
        }),
      });
      if (response.status === 402) {
        return;
      }
      const result = await response.json().catch(() => ({} as any));
      if (!response.ok || !result.url) {
        toaster.show(
          (Array.isArray(result.message)
            ? result.message[0]
            : result.message) ||
            t('invite_client_failed', 'Could not create the invite link'),
          'warning'
        );
        return;
      }
      setLink(result);
    } finally {
      setLoading(false);
    }
  }, [identifier, expiresInDays, customerId]);

  const message = useMemo(() => {
    if (!link) {
      return '';
    }
    return t(
      'invite_client_message',
      'Hi! Please connect your {{platform}} account so we can schedule posts for you. Just log in and allow access here: {{url}}',
      {
        platform: name,
        url: link.url,
        interpolation: { escapeValue: false },
      }
    );
  }, [link, name]);

  const copyLink = useCallback(() => {
    if (!link) {
      return;
    }
    copy(link.url);
    toaster.show(
      t('invite_client_copied', 'Invite link copied to clipboard'),
      'success'
    );
  }, [link]);

  return (
    <div className="flex flex-col gap-[20px] text-textColor">
      <div className="flex items-center gap-[12px]">
        <PlatformIcon
          identifier={identifier}
          size={40}
          iconClassName="w-[40px] h-[40px] rounded-full"
        />
        <div className="flex flex-col">
          <div className="text-[16px] font-[600]">{name}</div>
          <div className="text-[13px] text-textItemBlur">
            {t(
              'invite_client_description',
              'Your client opens the link, logs in to {{platform}} and allows access. No password sharing, no call.',
              { platform: name, interpolation: { escapeValue: false } }
            )}
          </div>
        </div>
      </div>

      {!link ? (
        <>
          <div className="flex flex-col gap-[6px]">
            <label
              htmlFor="invite-client-customer"
              className="text-[14px] text-textColor"
            >
              {t('invite_client_customer', 'Client')}
            </label>
            <select
              id="invite-client-customer"
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
              className={`${fieldClassName} !border-btnBorder focus:!border-btnPrimary`}
            >
              <option value="">
                {t('invite_client_no_customer', 'No client')}
              </option>
              {(customers || []).map((customer) => (
                <option key={customer.id} value={customer.id}>
                  {customer.name}
                </option>
              ))}
            </select>
            <div className="text-[12px] text-textItemBlur">
              {t(
                'invite_client_customer_hint',
                'The connected channel is added to this client'
              )}
            </div>
          </div>

          <div className="flex flex-col gap-[6px]">
            <label
              htmlFor="invite-client-expiry"
              className="text-[14px] text-textColor"
            >
              {t('invite_client_expiry', 'Link expires after')}
            </label>
            <select
              id="invite-client-expiry"
              value={expiresInDays}
              onChange={(e) => setExpiresInDays(+e.target.value)}
              className={`${fieldClassName} !border-btnBorder focus:!border-btnPrimary`}
            >
              {expiryOptions.map((days) => (
                <option key={days} value={days}>
                  {days === 1
                    ? t('invite_client_one_day', '1 day')
                    : t('invite_client_days', '{{days}} days', { days })}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={createLink}
            disabled={loading}
            className="h-[44px] rounded-[8px] bg-btnPrimary text-white text-[15px] font-[600] disabled:opacity-50"
          >
            {loading
              ? t('invite_client_creating', 'Creating...')
              : t('invite_client_create', 'Create link')}
          </button>
        </>
      ) : (
        <>
          <div className="flex flex-col gap-[6px]">
            <label
              htmlFor="invite-client-url"
              className="text-[14px] text-textColor"
            >
              {t('invite_client_link', 'Invite link')}
            </label>
            <div className="flex gap-[8px]">
              <input
                id="invite-client-url"
                readOnly
                value={link.url}
                onFocus={(e) => e.target.select()}
                className={fieldClassName}
              />
              <button
                type="button"
                onClick={copyLink}
                className="h-[42px] px-[16px] rounded-[8px] bg-btnPrimary text-white text-[14px] font-[600] shrink-0"
              >
                {t('copy', 'Copy')}
              </button>
            </div>
            <div className="text-[12px] text-textItemBlur">
              {t('invite_client_expires_at', 'Expires on {{date}}', {
                date: new Date(link.expiresAt).toLocaleString(undefined, {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                }),
                interpolation: { escapeValue: false },
              })}
            </div>
          </div>

          <div className="flex gap-[8px] flex-wrap">
            <a
              href={`https://wa.me/?text=${encodeURIComponent(message)}`}
              target="_blank"
              rel="noopener noreferrer"
              className={secondaryButtonClassName}
            >
              {t('invite_client_whatsapp', 'Share on WhatsApp')}
            </a>
            <a
              href={`mailto:?subject=${encodeURIComponent(
                t(
                  'invite_client_email_subject',
                  'Connect your {{platform}} account',
                  { platform: name, interpolation: { escapeValue: false } }
                )
              )}&body=${encodeURIComponent(message)}`}
              className={secondaryButtonClassName}
            >
              {t('invite_client_email', 'Email')}
            </a>
            <button
              type="button"
              onClick={() => setLink(null)}
              className={secondaryButtonClassName}
            >
              {t('invite_client_new', 'Create another link')}
            </button>
          </div>
        </>
      )}
    </div>
  );
};

export const useInviteClient = () => {
  const modal = useModals();
  const t = useT();
  return useCallback(
    (identifier: string, name: string) => {
      modal.openModal({
        title: t('invite_client_title', 'Invite client to connect'),
        withCloseButton: true,
        children: <InviteClientModal identifier={identifier} name={name} />,
      });
    },
    [modal]
  );
};
