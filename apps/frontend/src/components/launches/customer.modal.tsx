'use client';

import React, { FC, useCallback, useState } from 'react';
import { useModals } from '@gitroom/frontend/components/layout/new-modal';
import { Integration } from '@prisma/client';
import { useSettingsRequest } from '@gitroom/frontend/components/settings/use.settings.request';
import { Button } from '@gitroom/react/form/button';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import {
  fieldClassName,
  useInviteCustomers,
} from '@gitroom/frontend/components/launches/invite.client.modal';
import { useSWRConfig } from 'swr';

// the "New client" choice of the select, never a client id
const NEW_CLIENT = '__new__';

export const CustomerModal: FC<{
  integration: Integration & {
    customer?: {
      id: string;
      name: string;
    };
  };
  onClose: () => void;
}> = (props) => {
  const t = useT();
  const request = useSettingsRequest();
  const modal = useModals();
  const { onClose, integration } = props;
  const { mutate } = useSWRConfig();
  const { data: customers } = useInviteCustomers();
  // An existing client is picked from the list, a new one only through
  // "New client", so a typo can't create a client by accident. A client that
  // was deleted is not in the list: the select starts at "No client".
  const currentId =
    integration.customer?.id &&
    customers?.some((p) => p.id === integration.customer?.id)
      ? integration.customer.id
      : '';
  const [picked, setSelected] = useState<string | null>(null);
  const selected = picked ?? currentId;
  const [newName, setNewName] = useState('');
  const [saving, setSaving] = useState(false);

  const typed = newName.trim();
  // the name typed in "New client" is a client that already exists
  const existing =
    selected === NEW_CLIENT && typed
      ? customers?.find((p) => p.name.toLowerCase() === typed.toLowerCase())
      : undefined;
  const unchanged =
    selected !== NEW_CLIENT && selected === (integration.customer?.id || '');

  // an existing client (or none) by its id, a new one by its name
  const save = useCallback(async () => {
    setSaving(true);
    try {
      const group = selected === NEW_CLIENT ? existing?.id : selected;
      const saved = await request(
        group !== undefined
          ? `/integrations/${integration.id}/group`
          : `/integrations/${integration.id}/customer-name`,
        {
          method: 'PUT',
          body: JSON.stringify(
            group !== undefined ? { group } : { name: typed }
          ),
        },
        t('could_not_save', 'It could not be saved, try again')
      );
      if (!saved) {
        return;
      }
      mutate('/customers');
      modal.closeAll();
      onClose();
    } finally {
      setSaving(false);
    }
  }, [integration.id, selected, existing, typed]);

  return (
    <div className="relative w-full">
      <div className="mb-[24px] flex flex-col gap-[6px]">
        <label htmlFor="customer-select" className="text-[14px] text-textColor">
          {t('client', 'Client')}
        </label>
        <select
          id="customer-select"
          value={selected}
          onChange={(e) => setSelected(e.target.value)}
          className={`${fieldClassName} !border-btnBorder focus:!border-btnPrimary`}
        >
          <option value="">{t('add_channel_no_customer', 'No client')}</option>
          {(customers || []).map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
          <option value={NEW_CLIENT}>
            {t('new_client_option', '+ New client…')}
          </option>
        </select>
        {selected === NEW_CLIENT && (
          <>
            <input
              id="customer-new-name"
              autoFocus
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder={t('new_client_name', 'Name of the new client')}
              autoComplete="off"
              maxLength={100}
              className={fieldClassName}
            />
            {!!existing && (
              <div className="text-[12px] text-textItemBlur">
                {t(
                  'client_exists_will_join',
                  'A client with this name already exists, the channel joins it'
                )}
                {`: ${existing.name}`}
              </div>
            )}
          </>
        )}
      </div>

      <div className="my-[16px] flex gap-[10px]">
        <Button
          onClick={save}
          disabled={saving || unchanged || (selected === NEW_CLIENT && !typed)}
        >
          {t('save', 'Save')}
        </Button>
      </div>
    </div>
  );
};
