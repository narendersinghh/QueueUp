'use client';

import { FC, useCallback, useState } from 'react';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import useSWR from 'swr';
import { useToaster } from '@gitroom/react/toaster/toaster';
import {
  useDecisionModal,
  useModals,
} from '@gitroom/frontend/components/layout/new-modal';
import {
  MediaBox,
  mediaLibrarySize,
} from '@gitroom/frontend/components/media/media.component';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { Button } from '@gitroom/react/form/button';
import { Input } from '@gitroom/react/form/input';
import {
  CopyButton,
  DocsLink,
} from '@gitroom/frontend/components/public-api/copy.code.component';
import { useSettingsRequest } from '@gitroom/frontend/components/settings/use.settings.request';
import {
  dangerButton,
  SettingsRow,
  SettingsSection,
  smallButton,
} from '@gitroom/frontend/components/settings/settings.ui';

const useOAuthApp = () => {
  const fetch = useFetch();
  const load = useCallback(async () => {
    const res = await fetch('/user/oauth-app');
    const text = await res.text();
    if (!text || text === 'null' || text === 'false') {
      return null;
    }
    return JSON.parse(text);
  }, []);
  return useSWR('oauth-app', load, {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    revalidateIfStale: false,
  });
};

export const DeveloperComponent: FC = () => {
  const request = useSettingsRequest();
  const toaster = useToaster();
  const decision = useDecisionModal();
  const modals = useModals();
  const t = useT();
  const { data: app, mutate } = useOAuthApp();
  const [plaintextSecret, setPlaintextSecret] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState(false);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [redirectUrl, setRedirectUrl] = useState('');
  const [pictureId, setPictureId] = useState<string | undefined>(undefined);
  const [picturePath, setPicturePath] = useState<string | undefined>(undefined);

  const startEditing = useCallback(() => {
    if (!app) return;
    setName(app.name || '');
    setDescription(app.description || '');
    setRedirectUrl(app.redirectUrl || '');
    setPictureId(app.pictureId || undefined);
    setPicturePath(app.picture?.path || undefined);
    setEditing(true);
  }, [app]);

  const changeMedia = useCallback(
    (selected: { id: string; path: string }[]) => {
      const media = Array.isArray(selected) ? selected[0] : selected;
      if (media) {
        setPictureId(media.id);
        setPicturePath(media.path);
      }
    },
    []
  );

  const openMedia = useCallback(() => {
    modals.openModal({
      title: t('media_library', 'Media Library'),
      askClose: false,
      closeOnEscape: true,
      fullScreen: true,
      size: mediaLibrarySize(),
      height: mediaLibrarySize(),
      children: (close: () => void) => (
        <MediaBox type="image" setMedia={changeMedia} closeModal={close} />
      ),
    });
  }, [modals, t, changeMedia]);

  const createApp = useCallback(async () => {
    if (!name || !redirectUrl) {
      toaster.show(
        t('name_and_redirect_required', 'Name and Redirect URL are required'),
        'warning'
      );
      return;
    }
    const result = await request(
      '/user/oauth-app',
      {
        method: 'POST',
        body: JSON.stringify({
          name,
          description,
          redirectUrl,
          pictureId,
        }),
      },
      'Failed to create app'
    );
    if (!result) {
      return;
    }
    if (result.clientSecret) {
      setPlaintextSecret(result.clientSecret);
      toaster.show(
        t(
          'oauth_app_created',
          'App created! Copy your client secret now - it will only be shown once.'
        ),
        'success'
      );
    }
    setCreating(false);
    mutate();
  }, [name, description, redirectUrl, pictureId]);

  const updateApp = useCallback(async () => {
    const saved = await request(
      '/user/oauth-app',
      {
        method: 'PUT',
        body: JSON.stringify({
          name,
          description,
          redirectUrl,
          pictureId,
        }),
      },
      'Failed to update app'
    );
    if (!saved) {
      return;
    }
    toaster.show(t('oauth_app_updated', 'App updated'), 'success');
    setEditing(false);
    mutate();
  }, [name, description, redirectUrl, pictureId]);

  const rotateSecret = useCallback(async () => {
    const approved = await decision.open({
      title: 'Rotate Client Secret?',
      description:
        'This will generate a new client secret and invalidate the current one. Any integrations using the old secret will stop working.',
      approveLabel: 'Rotate',
      cancelLabel: 'Cancel',
    });
    if (!approved) return;
    const result = await request(
      '/user/oauth-app/rotate-secret',
      { method: 'POST' },
      'Failed to make a new secret'
    );
    if (result?.clientSecret) {
      setPlaintextSecret(result.clientSecret);
      toaster.show(
        t('copy_new_secret', 'Copy your new client secret now.'),
        'success'
      );
      mutate();
    }
  }, [decision]);

  const deleteApp = useCallback(async () => {
    const approved = await decision.open({
      title: 'Delete OAuth App?',
      description:
        'This will delete the OAuth application and revoke all user authorizations. This action cannot be undone.',
      approveLabel: 'Delete',
      cancelLabel: 'Cancel',
    });
    if (!approved) return;
    const deleted = await request(
      '/user/oauth-app',
      { method: 'DELETE' },
      'Failed to delete app'
    );
    if (!deleted) {
      return;
    }
    toaster.show(t('oauth_app_deleted', 'OAuth app deleted'), 'success');
    setPlaintextSecret(null);
    mutate();
  }, [decision]);

  if (app === undefined) {
    return null;
  }

  const form = (
    <div className="py-[20px] mobile:py-[16px] flex flex-col gap-[16px]">
      <Input
        label={t('oauth_app_name', 'Name of the app')}
        name="oauthAppName"
        disableForm={true}
        removeError={true}
        value={name}
        onChange={(e) => setName(e.target.value)}
        maxLength={100}
      />
      <label className="flex flex-col gap-[6px]">
        <span className="text-[14px]">
          {t('oauth_app_description', 'What it does (optional)')}
        </span>
        <textarea
          className="w-full bg-newBgColorInner border border-newBorder rounded-[10px] px-[12px] py-[10px] text-[14px] text-newTextColor outline-none min-h-[80px] focus-visible:border-btnPrimary"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={500}
        />
      </label>
      <div className="flex items-center gap-[12px]">
        {!!picturePath && (
          <img
            src={picturePath}
            alt=""
            className="w-[48px] h-[48px] rounded-full object-cover"
          />
        )}
        <Button secondary={true} className={smallButton} onClick={openMedia}>
          {t('choose_logo', 'Choose a logo')}
        </Button>
      </div>
      <Input
        label={t(
          'oauth_app_redirect_url',
          'Redirect URL (where people return after they approve)'
        )}
        name="oauthAppRedirectUrl"
        disableForm={true}
        removeError={true}
        value={redirectUrl}
        onChange={(e) => setRedirectUrl(e.target.value)}
        placeholder="https://yourapp.com/callback"
      />
      <div className="flex flex-wrap gap-[8px]">
        <Button onClick={app ? updateApp : createApp}>
          {app ? t('save', 'Save') : t('create', 'Create')}
        </Button>
        <Button
          secondary={true}
          onClick={() => (app ? setEditing(false) : setCreating(false))}
        >
          {t('cancel', 'Cancel')}
        </Button>
      </div>
    </div>
  );

  return (
    <SettingsSection
      title={t('oauth_app', 'OAuth app')}
      description={t(
        'oauth_app_short_description',
        'Lets other people connect their own QueueUp account to a product you build, without giving you their API key. For your own account the API key is enough.'
      )}
      action={<DocsLink page="oauth" />}
    >
      {creating || editing ? (
        form
      ) : !app ? (
        <div className="py-[20px] mobile:py-[16px] flex">
          <Button onClick={() => setCreating(true)}>
            {t('create_an_oauth_app', 'Create an OAuth app')}
          </Button>
        </div>
      ) : (
        <>
          <SettingsRow
            label={
              <span className="flex items-center gap-[10px]">
                {!!app.picture?.path && (
                  <img
                    src={app.picture.path}
                    alt=""
                    className="w-[32px] h-[32px] rounded-full object-cover"
                  />
                )}
                {app.name}
              </span>
            }
            description={
              <span className="[overflow-wrap:anywhere]">
                {!!app.description && <>{app.description} · </>}
                {t('redirects_to', 'Redirects to')} {app.redirectUrl}
              </span>
            }
          >
            <Button
              secondary={true}
              className={smallButton}
              onClick={startEditing}
            >
              {t('edit', 'Edit')}
            </Button>
          </SettingsRow>
          <SettingsRow
            label={t('client_id', 'Client ID')}
            description={
              <code className="[overflow-wrap:anywhere]">{app.clientId}</code>
            }
          >
            <CopyButton text={app.clientId} />
          </SettingsRow>
          <SettingsRow
            label={t('client_secret', 'Client Secret')}
            description={
              plaintextSecret ? (
                <>
                  <code className="[overflow-wrap:anywhere]">
                    {plaintextSecret}
                  </code>
                  <div className="mt-[4px]">
                    {t(
                      'client_secret_shown_once',
                      'Copy it now, it is not shown again.'
                    )}
                  </div>
                </>
              ) : (
                t(
                  'client_secret_hidden',
                  'It was shown once, when it was made. If you lost it, make a new one.'
                )
              )
            }
          >
            {!!plaintextSecret && <CopyButton text={plaintextSecret} />}
            <Button
              secondary={true}
              className={smallButton}
              onClick={rotateSecret}
            >
              {t('new_client_secret', 'New secret')}
            </Button>
          </SettingsRow>
          <SettingsRow
            label={t('delete_oauth_app', 'Delete this app')}
            description={t(
              'delete_oauth_app_description',
              'Everyone who connected through it is disconnected.'
            )}
          >
            <Button
              secondary={true}
              className={`${smallButton} ${dangerButton}`}
              onClick={deleteApp}
            >
              {t('delete', 'Delete')}
            </Button>
          </SettingsRow>
        </>
      )}
    </SettingsSection>
  );
};
