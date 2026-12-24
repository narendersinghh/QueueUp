'use client';

import { FC, useCallback, useState } from 'react';
import { useSWRConfig } from 'swr';
import { useUser } from '@gitroom/frontend/components/layout/user.context';
import { useToaster } from '@gitroom/react/toaster/toaster';
import { useVariables } from '@gitroom/react/helpers/variable.context';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { Button } from '@gitroom/react/form/button';
import { useDecisionModal } from '@gitroom/frontend/components/layout/new-modal';
import { DeveloperComponent } from '@gitroom/frontend/components/developer/developer.component';
import { ConnectAssistant } from '@gitroom/frontend/components/public-api/connect.assistant.component';
import {
  CopyCode,
  DocsLink,
} from '@gitroom/frontend/components/public-api/copy.code.component';
import {
  settingsCard,
  SettingsHeader,
  SettingsRow,
  SettingsSection,
  smallButton,
} from '@gitroom/frontend/components/settings/settings.ui';

const ApiKey: FC<{ apiKey: string }> = ({ apiKey }) => {
  const t = useT();
  const fetch = useFetch();
  const toaster = useToaster();
  const decision = useDecisionModal();
  const { mutate } = useSWRConfig();
  const [saving, setSaving] = useState(false);

  const rotateKey = useCallback(async () => {
    const approved = await decision.open({
      title: t('replace_api_key_title', 'Replace the API key?'),
      description: t(
        'replace_api_key_description',
        'You get a new key and the current one stops working at once. Every AI assistant, automation and program that uses the current key is disconnected until you give it the new one. Your channels and scheduled posts are not affected.'
      ),
      approveLabel: t('replace_key', 'Replace key'),
      cancelLabel: t('cancel', 'Cancel'),
    });
    if (!approved) return;
    setSaving(true);
    try {
      const response = await fetch('/user/api-key/rotate', { method: 'POST' });
      if (!response.ok) {
        toaster.show(
          t('api_key_replace_failed', 'Could not replace the API key'),
          'warning'
        );
        return;
      }
      await mutate('/user/self');
      toaster.show(
        t('api_key_replaced', 'You have a new API key'),
        'success'
      );
    } finally {
      setSaving(false);
    }
  }, [decision, fetch, mutate, toaster, t]);

  return (
    <SettingsSection
      title={t('api_key_card', 'API key')}
      description={t(
        'api_key_card_description',
        'A password for other programs. You need it when an assistant, an automation or a developer asks for it.'
      )}
      action={<DocsLink page="api" />}
      bodyClassName="py-[20px] mobile:py-[16px] flex flex-col gap-[16px]"
    >
      <div className="text-[13px] leading-[19px] text-textItemBlur">
        {t(
          'api_key_keep_secret',
          'Keep it secret: anyone who has it can read, publish and delete posts on all your channels.'
        )}
      </div>
      <CopyCode key={apiKey} text={apiKey} secret={apiKey} />
      <div className="border-t border-newTableBorder">
        <SettingsRow
          label={t('replace_api_key', 'Replace the key')}
          description={t(
            'replace_api_key_when',
            'Do this if someone saw your key. Everything that uses the current key stops working until you enter the new one there.'
          )}
        >
          <Button
            secondary={true}
            className={smallButton}
            loading={saving}
            onClick={rotateKey}
          >
            {t('replace_key', 'Replace key')}
          </Button>
        </SettingsRow>
      </div>
    </SettingsSection>
  );
};

const Automations: FC = () => {
  const t = useT();
  return (
    <SettingsSection
      title={t('automations_card', 'Automations (n8n, Make, Zapier)')}
      description={t(
        'automations_card_description',
        'Lets a tool you already use create posts by itself, for example from a spreadsheet or a new blog article.'
      )}
      action={<DocsLink page="automations" />}
      bodyClassName="py-[20px] mobile:py-[16px]"
    >
      <div className="text-[13px] leading-[19px] text-textItemBlur">
        {t(
          'automations_card_body',
          'In your tool, add a step that sends a web request, and give it your API key. The guide shows every field to fill in, with an example to copy. To be told when a post is published, add a webhook in Settings → Webhooks.'
        )}
      </div>
    </SettingsSection>
  );
};

const ForDevelopers: FC = () => {
  const t = useT();
  const { frontEndUrl } = useVariables();
  const [open, setOpen] = useState(false);

  return (
    <details
      className={`${settingsCard} group min-w-0`}
      // stays mounted once opened, a new client secret is only shown once
      onToggle={(e) => e.currentTarget.open && setOpen(true)}
    >
      <summary className="flex items-center justify-between gap-[12px] cursor-pointer select-none list-none px-[20px] py-[16px] mobile:px-[16px] [&::-webkit-details-marker]:hidden">
        <div className="flex flex-col gap-[2px] min-w-0">
          <h3 className="text-[14px] leading-[20px] font-[600] text-newTextColor">
            {t('for_developers', 'For developers')}
          </h3>
          <div className="text-[13px] leading-[18px] text-textItemBlur">
            {t(
              'for_developers_description',
              'Only if a programmer is building a product on top of QueueUp for you.'
            )}
          </div>
        </div>
        <svg
          viewBox="0 0 24 24"
          width="18"
          height="18"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className="shrink-0 transition-transform group-open:rotate-180"
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </summary>
      {open && (
        <div className="border-t border-newTableBorder px-[20px] mobile:px-[16px] pb-[20px]">
          <SettingsRow
            label={t('api_documentation', 'API documentation')}
            description={t(
              'api_documentation_description',
              'Every address, field and error of the API, with examples.'
            )}
          >
            <DocsLink page="api" label={t('open_docs', 'Open')} />
          </SettingsRow>
          <SettingsRow
            label={t('request_builder', 'Request builder')}
            description={t(
              'request_builder_description',
              'Write a post in the normal editor and get the exact API request for it.'
            )}
          >
            <Button
              secondary={true}
              className={smallButton}
              onClick={() =>
                window.open(`${frontEndUrl}/modal/dark/all`, '_blank')
              }
            >
              {t('open_docs', 'Open')}
            </Button>
          </SettingsRow>
          <div className="pt-[16px]">
            <DeveloperComponent />
          </div>
        </div>
      )}
    </details>
  );
};

export const PublicComponent: FC = () => {
  const t = useT();
  const user = useUser();

  return (
    <div className="flex flex-col gap-[16px]">
      <SettingsHeader
        title={t('api_and_developers', 'API & developers')}
        help={{ guide: 'settings', topic: 'other-tools' }}
        description={t(
          'connect_other_tools_description',
          'Connect QueueUp to other tools, so they can create and schedule posts for you. Most people never need this page: everything you do in QueueUp itself works without it.'
        )}
        action={
          <DocsLink
            page="start"
            label={t('which_one_do_i_need', 'Which one do I need?')}
          />
        }
      />
      {user?.publicApi ? (
        <>
          <ConnectAssistant />
          <ApiKey apiKey={user.publicApi} />
          <Automations />
          <ForDevelopers />
        </>
      ) : (
        <div
          className={`${settingsCard} px-[20px] py-[16px] mobile:px-[16px] text-[14px] leading-[21px] text-newTextColor`}
        >
          {t(
            'api_key_admin_only',
            'Only an admin of your team can see the API key and connect other tools. Ask an admin if you need this.'
          )}
        </div>
      )}
    </div>
  );
};
