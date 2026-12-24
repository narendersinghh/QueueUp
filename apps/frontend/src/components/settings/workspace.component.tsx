'use client';

import React, { FC, useCallback, useEffect, useState } from 'react';
import useSWR from 'swr';
import clsx from 'clsx';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { useToaster } from '@gitroom/react/toaster/toaster';
import { deleteDialog } from '@gitroom/react/helpers/delete.dialog';
import { Button } from '@gitroom/react/form/button';
import { Input } from '@gitroom/react/form/input';
import { useUser } from '@gitroom/frontend/components/layout/user.context';
import { useModals } from '@gitroom/frontend/components/layout/new-modal';
import {
  MediaBox,
  mediaLibrarySize,
} from '@gitroom/frontend/components/media/media.component';
import { AgencyBrand } from '@gitroom/frontend/components/ui/agency.brand';
import {
  useOpenWorkspace,
  useWorkspaces,
  Workspace,
} from '@gitroom/frontend/components/layout/organization.selector';
import { TeamsComponent } from '@gitroom/frontend/components/settings/teams.component';
import { useSettingsRequest } from '@gitroom/frontend/components/settings/use.settings.request';
import {
  SettingsBadge,
  SettingsHeader,
  SettingsIcon,
  SettingsItem,
  SettingsRow,
  SettingsSection,
  dangerButton,
  smallButton,
} from '@gitroom/frontend/components/settings/settings.ui';

const MAX_NAME = 100;

const WorkspaceName: FC<{ workspace?: Workspace; onSaved: () => void }> = ({
  workspace,
  onSaved,
}) => {
  const t = useT();
  const toaster = useToaster();
  const request = useSettingsRequest();
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    setName(workspace?.name || '');
  }, [workspace?.name]);
  const changed = !!name.trim() && name.trim() !== workspace?.name;

  const save = useCallback(async () => {
    if (!changed || saving) {
      return;
    }
    setSaving(true);
    const saved = await request(
      '/user/organizations/current',
      { method: 'PUT', body: JSON.stringify({ name: name.trim() }) },
      t('could_not_save', 'It could not be saved, try again')
    );
    setSaving(false);
    if (saved) {
      toaster.show(t('saved', 'Saved'));
      onSaved();
    }
  }, [changed, saving, name, onSaved, t]);

  return (
    <SettingsRow
      htmlFor="workspace-name"
      label={t('workspace_name', 'Workspace name')}
      description={t(
        'workspace_name_description',
        'Your team sees it in invitations and at the top of the page.'
      )}
    >
      <div className="w-[260px] mobile:w-auto mobile:flex-1">
        <Input
          id="workspace-name"
          name="workspace-name"
          label=""
          disableForm={true}
          removeError={true}
          maxLength={MAX_NAME}
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              save();
            }
          }}
        />
      </div>
      <Button onClick={save} loading={saving} disabled={!changed}>
        {t('save', 'Save')}
      </Button>
    </SettingsRow>
  );
};

const useWorkspaceLogo = () => {
  const fetch = useFetch();
  const load = useCallback(
    async (
      path: string
    ): Promise<{ logo: { id: string; path: string } | null }> => {
      const response = await fetch(path);
      if (!response.ok) {
        throw new Error('Could not load the logo');
      }
      return response.json();
    },
    []
  );
  return useSWR('/user/organizations/current/logo', load, {
    revalidateOnFocus: false,
  });
};

const WorkspaceLogo: FC = () => {
  const t = useT();
  const modals = useModals();
  const toaster = useToaster();
  const request = useSettingsRequest();
  const { data, error, mutate } = useWorkspaceLogo();
  const [saving, setSaving] = useState(false);
  const logo = data?.logo;

  const save = useCallback(
    async (mediaId: string | null) => {
      setSaving(true);
      const saved = await request(
        '/user/organizations/current/logo',
        { method: 'PUT', body: JSON.stringify({ mediaId }) },
        t('could_not_save', 'It could not be saved, try again')
      );
      setSaving(false);
      if (saved) {
        toaster.show(t('saved', 'Saved'));
        mutate({ logo: saved.logo }, { revalidate: false });
      }
    },
    [mutate, t]
  );

  const choose = useCallback(() => {
    modals.openModal({
      title: t('media_library', 'Media library'),
      closeOnEscape: true,
      fullScreen: true,
      size: mediaLibrarySize(),
      height: mediaLibrarySize(),
      children: (close: () => void) => (
        <MediaBox
          type="image"
          setMedia={(media) => media[0] && save(media[0].id)}
          closeModal={close}
        />
      ),
    });
  }, [modals, save, t]);

  return (
    <SettingsRow
      label={t('workspace_logo', 'Logo')}
      description={t(
        'workspace_logo_description',
        'Your clients see it in reports and on the pages you send them. Without a logo they see the workspace name.'
      )}
    >
      {logo && (
        <AgencyBrand
          name={t('workspace_logo', 'Logo')}
          logo={logo.path}
          className="text-[13px]"
        />
      )}
      <Button
        className={smallButton}
        secondary={true}
        onClick={choose}
        loading={saving}
        disabled={!data && !error}
      >
        {logo
          ? t('change', 'Change')
          : t('choose_a_picture', 'Choose a picture')}
      </Button>
      {logo && (
        <Button
          className={clsx(smallButton, dangerButton)}
          secondary={true}
          onClick={() => save(null)}
          disabled={saving}
        >
          {t('remove', 'Remove')}
        </Button>
      )}
    </SettingsRow>
  );
};

const NewWorkspace: FC = () => {
  const t = useT();
  const modals = useModals();
  const request = useSettingsRequest();
  const openWorkspace = useOpenWorkspace();
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);

  const create = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!name.trim() || saving) {
        return;
      }
      setSaving(true);
      const created = await request(
        '/user/organizations',
        { method: 'POST', body: JSON.stringify({ name: name.trim() }) },
        t('could_not_create_workspace', 'The workspace could not be created')
      );
      if (!created) {
        setSaving(false);
        return;
      }
      // this page again, now in the new workspace
      openWorkspace(created.id);
    },
    [name, saving, openWorkspace, t]
  );

  return (
    <form onSubmit={create} className="flex flex-col gap-[16px]">
      <div className="text-[14px] leading-[20px] text-textItemBlur">
        {t(
          'new_workspace_explained',
          'It starts empty: no clients, channels, posts or files. Only you are in it. It opens right away, then invite people with "Invite someone". They see nothing of your other workspaces.'
        )}
      </div>
      <Input
        id="new-workspace-name"
        name="new-workspace-name"
        label={t('workspace_name', 'Workspace name')}
        disableForm={true}
        removeError={true}
        maxLength={MAX_NAME}
        placeholder={t(
          'new_workspace_placeholder',
          'e.g. Demo for app reviews'
        )}
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <div className="flex justify-end gap-[8px]">
        <Button secondary={true} onClick={() => modals.closeCurrent()}>
          {t('cancel', 'Cancel')}
        </Button>
        <Button type="submit" loading={saving} disabled={!name.trim()}>
          {t('create_and_open', 'Create and open')}
        </Button>
      </div>
    </form>
  );
};

// The workspaces of this person: open or delete one
const Workspaces: FC<{
  list: Workspace[];
  canCreate: boolean;
  onChanged: () => void;
}> = ({ list, canCreate, onChanged }) => {
  const t = useT();
  const user = useUser();
  const toaster = useToaster();
  const request = useSettingsRequest();
  const openWorkspace = useOpenWorkspace();

  const remove = useCallback(
    (workspace: Workspace) => async () => {
      if (
        !(await deleteDialog(
          t(
            'delete_workspace_confirm',
            'Everyone in "{{name}}" loses access to it, and its posts and files can no longer be opened. This cannot be undone.',
            { name: workspace.name, interpolation: { escapeValue: false } }
          ),
          t('delete', 'Delete')
        ))
      ) {
        return;
      }
      const removed = await request(
        `/user/organizations/${workspace.id}`,
        { method: 'DELETE' },
        t('could_not_delete', 'It could not be deleted, try again')
      );
      if (removed) {
        toaster.show(t('workspace_deleted', 'Workspace deleted'));
        onChanged();
      }
    },
    [onChanged, t]
  );

  return (
    <SettingsSection
      title={t('your_workspaces', 'Your workspaces')}
      description={t(
        'your_workspaces_description',
        'Each workspace is closed off from the others, with its own clients, channels, posts, files and team. Use a separate one for a demo or for the reviewer of an app.'
      )}
    >
      {list.map((workspace) => (
        <SettingsItem
          key={workspace.id}
          title={workspace.name}
          description={
            !!workspace.channels &&
            canCreate &&
            workspace.id !== user?.orgId &&
            t(
              'workspace_has_channels',
              'Has channels. Remove them first to delete it.'
            )
          }
          meta={
            workspace.id === user?.orgId && (
              <SettingsBadge tone="brand">
                {t('workspace_open_now', 'Open now')}
              </SettingsBadge>
            )
          }
          actions={
            workspace.id !== user?.orgId && (
              <>
                <Button
                  className={smallButton}
                  secondary={true}
                  onClick={() => openWorkspace(workspace.id)}
                >
                  {t('open', 'Open')}
                </Button>
                {canCreate &&
                  !workspace.channels &&
                  workspace.users[0]?.role === 'SUPERADMIN' && (
                    <Button
                      className={clsx(smallButton, dangerButton)}
                      secondary={true}
                      onClick={remove(workspace)}
                    >
                      {t('delete', 'Delete')}
                    </Button>
                  )}
              </>
            )
          }
        />
      ))}
    </SettingsSection>
  );
};

// One page for the workspace and the people in it
export const WorkspaceSettings: FC<{ canCreate: boolean }> = ({
  canCreate,
}) => {
  const t = useT();
  const user = useUser();
  const modals = useModals();
  const { data, mutate } = useWorkspaces();
  const refresh = useCallback(() => {
    mutate();
  }, [mutate]);
  const create = useCallback(() => {
    modals.openModal({
      title: t('new_workspace', 'New workspace'),
      withCloseButton: true,
      size: 480,
      children: <NewWorkspace />,
    });
  }, [modals, t]);

  return (
    <div className="flex flex-col gap-[16px]">
      <SettingsHeader
        title={t('workspace_and_team', 'Workspace & team')}
        help={{ guide: 'team' }}
        description={t(
          'workspace_and_team_description',
          'A workspace holds your clients, channels, posts and files. Everyone below can work in it, each with their own role.'
        )}
        action={
          canCreate && (
            <Button className={smallButton} secondary={true} onClick={create}>
              <span className="flex items-center gap-[6px]">
                <SettingsIcon name="plus" size={16} />
                {t('new_workspace', 'New workspace')}
              </span>
            </Button>
          )
        }
      />
      <SettingsSection>
        <WorkspaceName
          workspace={data?.find((p) => p.id === user?.orgId)}
          onSaved={refresh}
        />
        <WorkspaceLogo />
      </SettingsSection>
      <TeamsComponent />
      {(data?.length || 0) > 1 && (
        <Workspaces list={data!} canCreate={canCreate} onChanged={refresh} />
      )}
    </div>
  );
};
