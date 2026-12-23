'use client';

import React, { FC, useCallback, useState } from 'react';
import clsx from 'clsx';
import copy from 'copy-to-clipboard';
import { useSWRConfig } from 'swr';
import { Button } from '@gitroom/react/form/button';
import { Input } from '@gitroom/react/form/input';
import { useToaster } from '@gitroom/react/toaster/toaster';
import { deleteDialog } from '@gitroom/react/helpers/delete.dialog';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import {
  CanvaSettings,
  useCanvaAction,
  useCanvaSettings,
} from '@gitroom/frontend/components/canva/use.canva';
import { Step } from '@gitroom/frontend/components/settings/ai.settings.component';
import {
  dangerButton,
  SettingsBadge,
  SettingsIcon,
  SettingsItem,
  SettingsSection,
  smallButton,
} from '@gitroom/frontend/components/settings/settings.ui';

const APPS_URL = 'https://www.canva.com/developers/apps';
// as they are called in the Canva Developer Portal
const SCOPES = [
  'design:content Read + Write',
  'design:meta Read',
  'asset Read + Write',
  'brandtemplate:meta Read',
  'brandtemplate:content Read',
  'profile Read',
];
const hint = 'text-[13px] leading-[19px] text-textItemBlur';
const list = clsx(hint, 'list-decimal ps-[18px] flex flex-col gap-[6px]');
const strong = 'font-[600] text-newTextColor';

const CanvaForm: FC<{ data: CanvaSettings; onSaved: () => void }> = ({
  data,
  onSaved,
}) => {
  const t = useT();
  const toaster = useToaster();
  const action = useCanvaAction();
  const { mutate } = useSWRConfig();
  const [clientId, setClientId] = useState(data.clientId);
  const [clientSecret, setClientSecret] = useState('');
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState('');
  // the saved secret belongs to the saved app
  const keeps = data.configured && clientId.trim() === data.clientId;
  const ready = !!clientId.trim() && (!!clientSecret.trim() || keeps);

  const save = useCallback(async () => {
    setSaving(true);
    setProblem('');
    try {
      const saved = await action<CanvaSettings>('PUT', '/settings', {
        clientId,
        clientSecret,
      });
      toaster.show(
        t('canva_saved', 'Saved. Everyone can connect their Canva account now')
      );
      mutate('/canva');
      onSaved();
      await mutate('/canva/settings', saved, false);
    } catch (err: any) {
      setProblem(err.message);
    }
    setSaving(false);
  }, [clientId, clientSecret, action, mutate, onSaved, t]);

  // the settings page is one form, enter would save the profile
  const onEnter = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (ready && !saving) save();
      }
    },
    [ready, saving, save]
  );

  return (
    <div className="flex flex-col gap-[24px]">
      <Step number={1} title={t('canva_step_app', 'Create an app at Canva')}>
        <ol className={list}>
          <li>
            {t(
              'canva_step_mfa',
              'Turn on MFA in your Canva account first (the account needs a password). Without it, Canva does not let you go on in step 2.'
            )}
          </li>
          <li>
            {t('canva_step_open', 'Open')}{' '}
            <a
              href={APPS_URL}
              target="_blank"
              rel="noreferrer"
              className="text-newTableTextFocused underline underline-offset-2 hover:no-underline [overflow-wrap:anywhere]"
            >
              {APPS_URL.replace('https://', '')}
            </a>{' '}
            {t('canva_step_create', 'and click')}{' '}
            <span className={strong}>Create an app</span>.
          </li>
          <li>
            {t(
              'canva_step_name',
              'Give it a name of at most 18 characters, for example your company name. It must not look like it is made by Canva.'
            )}
          </li>
          <li>
            {t('canva_step_who', 'Who can use your app? Choose')}{' '}
            <span className={strong}>Anyone on Canva</span>.{' '}
            {t(
              'canva_step_who_hint',
              '"Only your organization" needs Canva Enterprise.'
            )}
          </li>
          <li>
            {t('canva_step_choose', 'Choose')}{' '}
            <span className={strong}>Users sign in with Canva</span>.
          </li>
        </ol>
      </Step>
      <Step
        number={2}
        title={t('canva_step_settings', 'Turn on what QueueUp needs')}
      >
        <ol className={list}>
          <li>
            {t('canva_step_outside', 'In your app, open')}{' '}
            <span className={strong}>Outside Canva</span>{' '}
            {t('canva_step_and_click', 'and click')}{' '}
            <span className={strong}>Start integrating</span>.
          </li>
          <li>
            {t('canva_step_rest', 'Under Configuration, check that')}{' '}
            <span className={strong}>Canva REST APIs</span>{' '}
            {t('canva_step_rest_on', 'is turned on.')}
          </li>
          <li>
            {t('canva_step_scopes', 'Under Scopes, tick:')}{' '}
            {SCOPES.map((scope, index) => (
              <React.Fragment key={scope}>
                {!!index && ', '}
                <span className={strong}>{scope}</span>
              </React.Fragment>
            ))}
            .
          </li>
          <li>
            {t(
              'canva_step_redirect',
              'Under Redirect URLs, paste this address as URL 1:'
            )}
          </li>
        </ol>
        <div className="flex gap-[8px] mobile:flex-col">
          <input
            readOnly={true}
            value={data.redirectUrl}
            aria-label={t('canva_redirect_url', 'Redirect URL')}
            onFocus={(e) => e.currentTarget.select()}
            className="flex-1 min-w-0 h-[40px] rounded-[10px] border border-newBorder bg-newBgColorInner px-[12px] text-[14px] text-newTextColor outline-none focus:border-btnPrimary mobile:flex-none"
          />
          <Button
            type="button"
            secondary={true}
            onClick={() => {
              copy(data.redirectUrl);
              toaster.show(t('copied_to_clipboard', 'Copied to clipboard'));
            }}
          >
            {t('copy', 'Copy')}
          </Button>
        </div>
      </Step>
      <Step
        number={3}
        title={t('canva_step_keys', 'Paste the Client ID and secret')}
      >
        <div className={hint}>
          {t(
            'canva_step_keys_hint',
            'Both are under Configuration, Credentials. Click "Generate secret" and copy it at once, Canva shows it only one time.'
          )}
        </div>
        <Input
          label={t('canva_client_id', 'Client ID')}
          name="canvaClientId"
          autoComplete="off"
          disableForm={true}
          removeError={true}
          value={clientId}
          placeholder="OC-..."
          onChange={(e) => setClientId(e.target.value)}
          onKeyDown={onEnter}
        />
        <Input
          label={t('canva_client_secret', 'Client secret')}
          name="canvaClientSecret"
          type="password"
          autoComplete="new-password"
          disableForm={true}
          removeError={true}
          value={clientSecret}
          placeholder={
            keeps
              ? t('canva_secret_keep', 'Saved. Leave empty to keep it')
              : t('canva_secret_paste', 'Paste the secret')
          }
          onChange={(e) => setClientSecret(e.target.value)}
          onKeyDown={onEnter}
        />
        {!!problem && (
          <div
            role="alert"
            className="text-[13px] leading-[19px] text-red-600 dark:text-red-400"
          >
            {problem}
          </div>
        )}
        <div className="flex">
          <Button
            type="button"
            disabled={!ready}
            loading={saving}
            onClick={save}
          >
            {t('save', 'Save')}
          </Button>
        </div>
      </Step>
      <Step
        number={4}
        title={t('canva_step_review', 'Let Canva review it, for your team')}
      >
        <div className={hint}>
          {t(
            'canva_step_review_hint',
            'You can try it right away with the Canva account that made the app. Before everyone else can use it, Canva has to review the app: submit it in the Developer Portal. Canva does not say whether team mates can use it before that.'
          )}
        </div>
      </Step>
    </div>
  );
};

export const CanvaSettingsComponent: FC = () => {
  const t = useT();
  const toaster = useToaster();
  const action = useCanvaAction();
  const { mutate: mutateAll } = useSWRConfig();
  const { data, error, mutate } = useCanvaSettings();
  const [edit, setEdit] = useState(false);
  const close = useCallback(() => setEdit(false), []);

  const remove = useCallback(async () => {
    if (
      !(await deleteDialog(
        t(
          'canva_remove_confirm',
          'The Canva button disappears for everyone, and everyone has to connect again if you set it up later. Files that were added stay.'
        ),
        t('remove', 'Remove'),
        t('canva_remove_title', 'Remove Canva?')
      ))
    ) {
      return;
    }
    try {
      await mutate(await action<CanvaSettings>('DELETE', '/settings'), false);
      setEdit(false);
      mutateAll('/canva');
    } catch (err: any) {
      toaster.show(err.message, 'warning');
    }
  }, [action, mutate, mutateAll, t]);

  return (
    <SettingsSection>
      <SettingsItem
        leading={
          <div className="w-[32px] h-[32px] rounded-[8px] bg-newBgLineColor text-newTextColor flex items-center justify-center">
            <SettingsIcon name="canva" />
          </div>
        }
        title="Canva"
        meta={
          data?.configured && (
            <SettingsBadge tone="success">{t('ai_ready', 'Ready')}</SettingsBadge>
          )
        }
        description={
          error ? (
            t(
              'canva_settings_error',
              'The settings could not be loaded, try again later.'
            )
          ) : data?.configured ? (
            <>
              {t('canva_client_id', 'Client ID')}: {data.clientId}
              <br />
              {t(
                'canva_ready_hint',
                'Everyone finds the Canva button where they add images and videos. If Canva refuses other people, the app still has to be reviewed by Canva.'
              )}
            </>
          ) : (
            <>
              {t(
                'canva_settings_description',
                'Your team takes designs from Canva straight into posts and creatives. You set it up once, then everyone connects their own Canva account.'
              )}{' '}
              {t(
                'canva_set_up_hint',
                'About ten minutes. You need a Canva account.'
              )}
            </>
          )
        }
        actions={
          !!data && (
            <>
              <Button
                type="button"
                secondary={true}
                className={smallButton}
                aria-expanded={edit}
                onClick={() => setEdit(!edit)}
              >
                {edit
                  ? t('close', 'Close')
                  : data.configured
                    ? t('change', 'Change')
                    : t('set_up', 'Set up')}
              </Button>
              {data.configured && (
                <Button
                  type="button"
                  secondary={true}
                  className={`${smallButton} ${dangerButton}`}
                  onClick={remove}
                >
                  {t('remove', 'Remove')}
                </Button>
              )}
            </>
          )
        }
      />
      {edit && !!data && (
        <div className="py-[20px]">
          <CanvaForm data={data} onSaved={close} />
        </div>
      )}
    </SettingsSection>
  );
};
