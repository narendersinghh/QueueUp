'use client';

import { FC, Fragment, ReactNode, useState } from 'react';
import clsx from 'clsx';
import { useUser } from '@gitroom/frontend/components/layout/user.context';
import { useVariables } from '@gitroom/react/helpers/variable.context';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { McpClientIcon } from '@gitroom/frontend/components/public-api/mcp.client.icons';
import {
  CopyCode,
  DocsLink,
} from '@gitroom/frontend/components/public-api/copy.code.component';
import {
  AnyMcpClient,
  anyAssistant,
  chatOnlyMcpClients,
  getAgentInstructions,
  getMcpConfig,
  isChatOnlyMcpClient,
  McpAuth,
  mcpClients,
  mcpConnectorUrls,
  mcpSignInSupported,
} from '@gitroom/frontend/components/public-api/mcp.clients';
import { SettingsSection } from '@gitroom/frontend/components/settings/settings.ui';

const mainAssistants: AnyMcpClient[] = [
  'Claude',
  'ChatGPT',
  'Claude Code',
  'Cursor',
  'Codex',
  'Grok Bot',
];

const otherAssistants: AnyMcpClient[] = [
  ...mcpClients.filter((client) => !mainAssistants.includes(client)),
  ...chatOnlyMcpClients.filter((client) => !mainAssistants.includes(client)),
  anyAssistant,
];

const Tabs: FC<{
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}> = ({ label, value, options, onChange }) => (
  <div
    role="group"
    aria-label={label}
    className="inline-flex flex-wrap self-start max-w-full p-[3px] gap-[2px] rounded-[10px] bg-newBgLineColor"
  >
    {options.map((option) => (
      <button
        key={option.value}
        type="button"
        aria-pressed={value === option.value}
        className={clsx(
          'cursor-pointer px-[12px] min-h-[30px] text-[13px] font-[500] rounded-[8px] transition-colors',
          value === option.value
            ? 'bg-newBgColorInner text-newTextColor shadow-sm'
            : 'text-textItemBlur hover:text-newTextColor'
        )}
        onClick={() => onChange(option.value)}
      >
        {option.label}
      </button>
    ))}
  </div>
);

const Steps: FC<{ steps: ReactNode[] }> = ({ steps }) => (
  <ol className="flex flex-col gap-[14px]">
    {steps.map((step, i) => (
      <li key={i} className="flex gap-[12px]">
        <span
          aria-hidden="true"
          className="w-[24px] h-[24px] shrink-0 rounded-full bg-boxFocused text-textItemFocused text-[13px] font-[600] flex items-center justify-center"
        >
          {i + 1}
        </span>
        <div className="flex flex-col gap-[8px] min-w-0 flex-1 text-[14px] leading-[24px] text-newTextColor">
          {step}
        </div>
      </li>
    ))}
  </ol>
);

const OwnLink: FC<{ apiKey: string }> = ({ apiKey }) => {
  const t = useT();
  const { backendUrl, frontEndUrl, mcpUrl } = useVariables();
  const signInSupported = mcpSignInSupported(backendUrl);
  const [assistant, setAssistant] = useState<AnyMcpClient>('Claude');
  const [showOthers, setShowOthers] = useState(false);
  const [auth, setAuth] = useState<McpAuth>(
    signInSupported ? 'oauth' : 'apikey'
  );

  const test = t(
    'connect_test_step',
    'Test it: ask the assistant "Which QueueUp channels do I have?"'
  );

  const steps = () => {
    if (isChatOnlyMcpClient(assistant)) {
      return [
        <Fragment key="copy">
          {t(
            'connect_instructions_step',
            'Copy these instructions and paste them into the chat. They work for assistants that can open web addresses or run commands.'
          )}
          <CopyCode text={getAgentInstructions(frontEndUrl, backendUrl)} />
        </Fragment>,
        t(
          'connect_instructions_key_step',
          'The assistant asks for your API key: copy it from the "API key" card.'
        ),
        test,
      ];
    }

    const { config, steps: assistantSteps } = getMcpConfig(
      assistant,
      auth,
      mcpUrl || backendUrl,
      apiKey
    );
    return [
      <Fragment key="copy">
        {auth === 'apikey'
          ? t(
              'connect_copy_secret_step',
              'Copy this. It contains your API key, so do not share it with anyone.'
            )
          : t('connect_copy_step', 'Copy this.')}
        <CopyCode text={config} secret={auth === 'apikey' ? apiKey : ''} />
      </Fragment>,
      ...assistantSteps,
      ...(auth === 'oauth'
        ? [
            t(
              'connect_sign_in_step',
              'A QueueUp page opens. Sign in and choose "Authorize".'
            ),
          ]
        : []),
      test,
    ];
  };

  return (
    <>
      <div className="flex flex-col gap-[8px]">
        <div className="text-[13px] font-[500] text-newTextColor">
          {t('which_assistant', 'Which assistant do you use?')}
        </div>
        <div className="flex flex-wrap gap-[6px]">
          {(showOthers
            ? [...mainAssistants, ...otherAssistants]
            : mainAssistants
          ).map((client) => (
            <button
              key={client}
              type="button"
              aria-pressed={assistant === client}
              className={clsx(
                'cursor-pointer px-[12px] h-[36px] text-[13px] font-[500] rounded-[8px] border transition-colors flex items-center gap-[8px]',
                assistant === client
                  ? 'bg-boxFocused text-textItemFocused border-btnPrimary'
                  : 'bg-newBgColorInner border-newBorder text-textItemBlur hover:bg-boxHover hover:text-newTextColor'
              )}
              onClick={() => setAssistant(client)}
            >
              <McpClientIcon client={client} />
              {client}
            </button>
          ))}
          {!showOthers && (
            <button
              type="button"
              className="cursor-pointer px-[12px] h-[36px] text-[13px] font-[500] rounded-[8px] text-textItemBlur hover:text-newTextColor underline underline-offset-2"
              onClick={() => setShowOthers(true)}
            >
              {t('show_other_assistants', 'I use another one')}
            </button>
          )}
        </div>
      </div>

      {!isChatOnlyMcpClient(assistant) && (
        <div className="flex flex-col gap-[8px]">
          <Tabs
            label={t('connect_auth_method', 'How the assistant signs in')}
            value={auth}
            onChange={(value) => setAuth(value as McpAuth)}
            options={[
              {
                value: 'apikey',
                label: t('connect_with_key', 'Use my API key'),
              },
              { value: 'oauth', label: t('connect_with_sign_in', 'Sign in') },
            ]}
          />
          {auth === 'oauth' && !signInSupported && (
            <div className="text-[13px] leading-[18px] text-textItemBlur">
              {t(
                'connect_sign_in_unsupported',
                'Signing in usually does not work on this server, because its API shares one address with the app. If the assistant cannot connect, choose "Use my API key".'
              )}
            </div>
          )}
        </div>
      )}

      <Steps steps={steps()} />
    </>
  );
};

const ReadyMadeConnector: FC<{ apiKey: string }> = ({ apiKey }) => {
  const t = useT();
  const { backendUrl, mcpUrl } = useVariables();

  return (
    <>
      <div className="text-[13px] leading-[19px] text-textItemBlur">
        {t(
          'ready_made_description',
          'The assistants list a connector named "Postiz". It is made by Postiz, the software QueueUp is based on, and it works with this server too. Your requests and your API key pass through the servers of Postiz, and it only knows the tools that Postiz has: newer QueueUp ones, like creative requests, are missing. Use your own link when you can.'
        )}
      </div>
      <Steps
        steps={[
          <Fragment key="open">
            {t(
              'ready_made_open_step',
              'Open the connector of your assistant and add it.'
            )}
            <div className="flex flex-wrap gap-[8px]">
              {Object.entries(mcpConnectorUrls).map(([client, url]) => (
                <a
                  key={client}
                  href={url}
                  target="_blank"
                  rel="noreferrer"
                  className="h-[36px] px-[12px] rounded-[8px] bg-btnSimple border border-newBorder hover:bg-boxHover text-newTextColor transition-colors text-[13px] font-[500] flex items-center gap-[8px]"
                >
                  <McpClientIcon client={client} />
                  {client}
                </a>
              ))}
            </div>
          </Fragment>,
          t(
            'ready_made_self_hosted_step',
            'On the Postiz sign-in page that opens, do not sign in: choose "Use self-hosted".'
          ),
          <Fragment key="address">
            {t(
              'ready_made_address_step',
              'Enter the address of this server as the "Instance URL".'
            )}
            <CopyCode text={mcpUrl || backendUrl} />
          </Fragment>,
          <Fragment key="key">
            {t(
              'ready_made_key_step',
              'Enter your API key and choose "Connect".'
            )}
            <CopyCode text={apiKey} secret={apiKey} />
          </Fragment>,
        ]}
      />
    </>
  );
};

export const ConnectAssistant: FC = () => {
  const t = useT();
  const user = useUser();
  const [way, setWay] = useState('own');
  const apiKey = user?.publicApi || '';

  return (
    <SettingsSection
      title={t('connect_ai_assistant', 'Connect an AI assistant')}
      description={t(
        'connect_ai_assistant_description',
        'Lets Claude, ChatGPT or another assistant write and schedule your posts when you ask it in a chat.'
      )}
      action={<DocsLink page="ai-assistants" />}
      bodyClassName="py-[20px] mobile:py-[16px] flex flex-col gap-[20px]"
    >
      <Tabs
        label={t('connect_way', 'Way to connect')}
        value={way}
        onChange={setWay}
        options={[
          {
            value: 'own',
            label: t('own_link_recommended', 'Your own link (recommended)'),
          },
          {
            value: 'ready',
            label: t('ready_made_connector', 'Ready-made connector'),
          },
        ]}
      />
      {way === 'own' ? (
        <OwnLink apiKey={apiKey} />
      ) : (
        <ReadyMadeConnector apiKey={apiKey} />
      )}
    </SettingsSection>
  );
};
