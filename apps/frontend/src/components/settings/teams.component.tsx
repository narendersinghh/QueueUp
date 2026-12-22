'use client';

import { Button } from '@gitroom/react/form/button';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import useSWR from 'swr';
import React, { FC, useCallback, useMemo, useState } from 'react';
import { useUser } from '@gitroom/frontend/components/layout/user.context';
import { capitalize } from 'lodash';
import { useModals } from '@gitroom/frontend/components/layout/new-modal';
import { Input } from '@gitroom/react/form/input';
import { useForm, FormProvider, useWatch } from 'react-hook-form';
import { Checkbox } from '@gitroom/react/form/checkbox';
import { classValidatorResolver } from '@hookform/resolvers/class-validator';
import { AddTeamMemberDto } from '@gitroom/nestjs-libraries/dtos/settings/add.team.member.dto';
import { useToaster } from '@gitroom/react/toaster/toaster';
import { deleteDialog } from '@gitroom/react/helpers/delete.dialog';
import copy from 'copy-to-clipboard';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import clsx from 'clsx';
import { useCreativeClients } from '@gitroom/frontend/components/creatives/use.creatives';
import { CreativeIcon } from '@gitroom/frontend/components/creatives/creatives.ui';
import {
  SettingsBadge,
  SettingsHeader,
  SettingsIcon,
  SettingsItem,
  SettingsSection,
  dangerButton,
  smallButton,
} from '@gitroom/frontend/components/settings/settings.ui';

type TeamRole = 'DESIGNER' | 'CONTENT_CREATOR';

interface TeamMember {
  id: string;
  role: 'SUPERADMIN' | 'ADMIN' | 'USER';
  teamRoles?: TeamRole[];
  customerIds?: string[];
  user: {
    email: string;
    id: string;
  };
}

interface MemberAccess {
  role: string;
  teamRoles: TeamRole[];
  customerIds: string[];
  // only some clients, at least one has to be ticked then
  limited: boolean;
}

// the invitation link carries them, see AddTeamMemberDto
const MAX_INVITE_CLIENTS = 50;

// an empty list of clients means all of them, never save that by accident
const isComplete = (access: MemberAccess) =>
  !!access.role && (!access.limited || !!access.customerIds.length);

const useTeamRoles = () => {
  const t = useT();
  return useMemo(
    () => ({
      ADMIN: {
        label: t('admin', 'Admin'),
        description: t(
          'role_admin_description',
          'Does everything, also invites people and changes the settings.'
        ),
      },
      USER: {
        label: t('social_media_manager', 'Social media manager'),
        description: t(
          'role_manager_description',
          'Plans and posts for every client, and approves creatives.'
        ),
      },
      DESIGNER: {
        label: t('graphic_designer', 'Graphic designer'),
        description: t(
          'role_designer_description',
          'Uploads images and videos for approval, posts nothing.'
        ),
      },
      CONTENT_CREATOR: {
        label: t('content_creator', 'Content creator'),
        description: t(
          'role_content_creator_description',
          'Uploads captions and videos for approval, posts nothing.'
        ),
      },
    }),
    [t]
  );
};

const AccessOption: FC<{
  title: string;
  description?: string;
  checked: boolean;
  // more than one can be ticked
  multiple?: boolean;
  onClick: () => void;
}> = ({ title, description, checked, multiple, onClick }) => (
  <button
    type="button"
    role={multiple ? 'checkbox' : 'radio'}
    aria-checked={checked}
    onClick={onClick}
    className={clsx(
      'w-full rounded-[10px] border px-[14px] py-[10px] flex items-center gap-[12px] text-start transition-colors outline-none focus-visible:ring-2 focus-visible:ring-btnPrimary',
      checked
        ? 'border-btnPrimary dark:border-newTableTextFocused bg-boxFocused'
        : 'border-newBorder hover:bg-boxHover'
    )}
  >
    <span
      className={clsx(
        'w-[18px] h-[18px] shrink-0 border flex items-center justify-center text-white',
        multiple ? 'rounded-[5px]' : 'rounded-full',
        checked ? 'border-btnPrimary bg-btnPrimary' : 'border-newSep'
      )}
    >
      {checked &&
        (multiple ? (
          <CreativeIcon name="check" size={13} />
        ) : (
          <span className="w-[7px] h-[7px] rounded-full bg-white" />
        ))}
    </span>
    <span className="min-w-0">
      <span className="block text-[14px] leading-[20px] font-[600] text-newTextColor">
        {title}
      </span>
      {!!description && (
        <span className="block text-[13px] leading-[18px] text-textItemBlur">
          {description}
        </span>
      )}
    </span>
  </button>
);

// What someone can do, and for designers and content creators for which clients
const MemberAccessFields: FC<{
  value: MemberAccess;
  onChange: (value: MemberAccess) => void;
}> = ({ value, onChange }) => {
  const t = useT();
  const roles = useTeamRoles();
  const { data } = useCreativeClients();
  const clients = data?.clients || [];
  const creative = !!value.teamRoles.length;

  return (
    <div className="flex flex-col gap-[18px]">
      <div className="flex flex-col gap-[8px]">
        <div className="text-[13px] font-[600] text-newTextColor">
          {t('what_can_they_do', 'What can they do?')}
        </div>
        {(['ADMIN', 'USER'] as const).map((role) => (
          <AccessOption
            key={role}
            title={roles[role].label}
            description={roles[role].description}
            checked={!creative && value.role === role}
            onClick={() => onChange({
                role,
                teamRoles: [],
                customerIds: [],
                limited: false,
              })}
          />
        ))}
        {(['DESIGNER', 'CONTENT_CREATOR'] as const).map((role) => (
          <AccessOption
            key={role}
            multiple={true}
            title={roles[role].label}
            description={roles[role].description}
            checked={value.teamRoles.includes(role)}
            onClick={() => {
              const teamRoles = value.teamRoles.includes(role)
                ? value.teamRoles.filter((p) => p !== role)
                : [...value.teamRoles, role];
              onChange({
                ...value,
                // without any of the two nothing is chosen anymore, never
                // silently a full member
                role: teamRoles.length ? 'USER' : '',
                teamRoles,
                ...(teamRoles.length
                  ? {}
                  : { customerIds: [], limited: false }),
              });
            }}
          />
        ))}
        <div className="text-[12px] text-textItemBlur">
          {t(
            'creative_roles_both',
            'Someone can be both a graphic designer and a content creator.'
          )}
        </div>
      </div>
      {creative && !!clients.length && (
        <div className="flex flex-col gap-[8px]">
          <div className="text-[13px] font-[600] text-newTextColor">
            {t('which_clients', 'Which clients do they work for?')}
          </div>
          <div className="grid grid-cols-2 gap-[8px]">
            <AccessOption
              title={t('all_clients', 'All clients')}
              checked={!value.limited}
              onClick={() =>
                onChange({ ...value, customerIds: [], limited: false })
              }
            />
            <AccessOption
              title={t('only_these', 'Only some')}
              checked={value.limited}
              onClick={() => onChange({ ...value, limited: true })}
            />
          </div>
          {value.limited && (
            <>
              <div className="max-h-[200px] overflow-y-auto rounded-[10px] border border-newBorder px-[14px]">
                {clients.map((client) => {
                  const checked = value.customerIds.includes(client.id);
                  const toggle = () =>
                    onChange({
                      ...value,
                      customerIds: checked
                        ? value.customerIds.filter((id) => id !== client.id)
                        : [...value.customerIds, client.id],
                    });
                  return (
                    <div
                      key={client.id}
                      className="flex items-center gap-[10px] py-[9px] border-b border-newTableBorder last:border-b-0"
                    >
                      <Checkbox
                        disableForm={true}
                        checked={checked}
                        onChange={toggle}
                      />
                      <button
                        type="button"
                        tabIndex={-1}
                        onClick={toggle}
                        className="flex-1 min-w-0 text-start text-[14px] text-newTextColor truncate"
                      >
                        {client.name}
                      </button>
                    </div>
                  );
                })}
              </div>
              {!value.customerIds.length && (
                <div className="text-[12px] text-textItemBlur">
                  {t('choose_clients_hint', 'Tick at least one client.')}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};

export const AddMember = () => {
  const modals = useModals();
  const fetch = useFetch();
  const toast = useToaster();
  const t = useT();
  const resolver = useMemo(() => {
    return classValidatorResolver(AddTeamMemberDto);
  }, []);
  const [access, setAccess] = useState<MemberAccess>({
    role: '',
    teamRoles: [],
    customerIds: [],
    limited: false,
  });
  const form = useForm({
    defaultValues: {
      email: '',
      sendEmail: true,
      role: '',
      teamRoles: [] as TeamRole[],
      customerIds: [] as string[],
    },
    resolver,
    mode: 'onChange',
  });
  const changeAccess = useCallback((value: MemberAccess) => {
    setAccess(value);
    form.setValue('role', value.role);
    form.setValue('teamRoles', value.teamRoles);
    form.setValue('customerIds', value.customerIds);
  }, []);
  const sendEmail = useWatch({
    control: form.control,
    name: 'sendEmail',
  });
  const submit = useCallback(
    async (values: { sendEmail: boolean }) => {
      const response = await fetch('/settings/team', {
        method: 'POST',
        body: JSON.stringify(values),
      });
      if (!response.ok) {
        const { message } = await response.json().catch(() => ({} as any));
        toast.show(
          (Array.isArray(message) ? message[0] : message) ||
            t('could_not_send_invitation', 'Could not send the invitation'),
          'warning'
        );
        return;
      }
      const { url } = await response.json();
      if (values.sendEmail) {
        modals.closeAll();
        toast.show(t('invitation_link_sent', 'Invitation link sent'));
        return;
      }
      copy(url);
      modals.closeAll();
      toast.show(t('link_copied_to_clipboard', 'Link copied to clipboard'));
    },
    []
  );

  return (
    <FormProvider {...form}>
      <form onSubmit={form.handleSubmit(submit)}>
        <div className="relative flex gap-[12px] flex-col flex-1">
          {sendEmail && (
            <Input
              label="Email"
              placeholder={t('enter_email', 'Enter email')}
              name="email"
            />
          )}
          <MemberAccessFields value={access} onChange={changeAccess} />
          <div className="flex items-center gap-[10px] text-[14px]">
            <div>
              <Checkbox name="sendEmail" />
            </div>
            <div>
              {t('send_invitation_via_email', 'Send invitation via email?')}
            </div>
          </div>
          {access.customerIds.length > MAX_INVITE_CLIENTS && (
            <div className="text-[13px] text-red-500">
              {t(
                'too_many_invite_clients',
                'An invitation takes up to 50 clients. Choose fewer now and add the rest once they joined.'
              )}
            </div>
          )}
          <Button
            type="submit"
            className="mt-[8px]"
            disabled={
              !isComplete(access) ||
              access.customerIds.length > MAX_INVITE_CLIENTS
            }
            loading={form.formState.isSubmitting}
          >
            {sendEmail
              ? t('send_invitation_link', 'Send Invitation Link')
              : t('copy_link', 'Copy Link')}
          </Button>
        </div>
      </form>
    </FormProvider>
  );
};

const EditMember: FC<{ member: TeamMember; onSaved: () => void }> = ({
  member,
  onSaved,
}) => {
  const modals = useModals();
  const fetch = useFetch();
  const toast = useToaster();
  const t = useT();
  const [saving, setSaving] = useState(false);
  const [access, setAccess] = useState<MemberAccess>({
    role: member.role,
    teamRoles: member.teamRoles || [],
    customerIds: member.customerIds || [],
    limited: !!member.customerIds?.length,
  });

  const save = useCallback(async () => {
    setSaving(true);
    const response = await fetch(`/settings/team/${member.user.id}`, {
      method: 'PUT',
      body: JSON.stringify({
        role: access.role,
        teamRoles: access.teamRoles,
        customerIds: access.customerIds,
      }),
    });
    setSaving(false);
    if (!response.ok) {
      const { message } = await response.json().catch(() => ({} as any));
      toast.show(
        (Array.isArray(message) ? message[0] : message) ||
          t('could_not_save_member', 'Could not save the changes'),
        'warning'
      );
      return;
    }
    onSaved();
    modals.closeAll();
    toast.show(t('member_saved', 'Saved'));
  }, [access, member]);

  return (
    <div className="flex flex-col gap-[20px]">
      <MemberAccessFields value={access} onChange={setAccess} />
      <Button onClick={save} loading={saving} disabled={!isComplete(access)}>
        {t('save', 'Save')}
      </Button>
    </div>
  );
};

export const TeamsComponent = () => {
  const fetch = useFetch();
  const user = useUser();
  const modals = useModals();
  const t = useT();
  const roles = useTeamRoles();
  const { data: clients } = useCreativeClients();
  const myLevel = user?.role === 'USER' ? 0 : user?.role === 'ADMIN' ? 1 : 2;
  const getLevel = useCallback(
    (role: 'USER' | 'ADMIN' | 'SUPERADMIN') =>
      role === 'USER' ? 0 : role === 'ADMIN' ? 1 : 2,
    []
  );
  const loadTeam = useCallback(async () => {
    return (await (await fetch('/settings/team')).json())
      .users as TeamMember[];
  }, []);
  const addMember = useCallback(() => {
    modals.openModal({
      classNames: {
        modal: 'bg-transparent text-textColor',
      },
      title: t('top_title_add_member', 'Add Member'),
      withCloseButton: true,
      size: 520,
      children: <AddMember />,
    });
  }, [t]);
  const { data, mutate } = useSWR('/api/teams', loadTeam, {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    revalidateIfStale: false,
  });
  const edit = useCallback(
    (member: TeamMember) => () => {
      modals.openModal({
        title: member.user.email,
        withCloseButton: true,
        size: 520,
        children: <EditMember member={member} onSaved={() => mutate()} />,
      });
    },
    [mutate]
  );
  // the clients a designer or content creator is limited to
  const limitedTo = (member: TeamMember) =>
    member.teamRoles?.length && member.customerIds?.length
      ? (clients?.clients || [])
          .filter((client) => member.customerIds!.includes(client.id))
          .map((client) => client.name)
          .join(', ')
      : '';
  const remove = useCallback(
    (toRemove: {
        user: {
          id: string;
        };
      }) =>
      async () => {
        if (
          !(await deleteDialog(
            t('are_you_sure_remove_team_member', 'Are you sure you want to remove this team member?')
          ))
        ) {
          return;
        }
        await fetch(`/settings/team/${toRemove.user.id}`, {
          method: 'DELETE',
        });
        await mutate();
      },
    [t]
  );

  return (
    <div className="flex flex-col gap-[16px]">
      <SettingsHeader
        title={t('team_members', 'Team Members')}
        description={t(
          'invite_your_assistant_or_team_member_to_manage_your_account',
          'Invite your assistant or team member to manage your account'
        )}
      />
      <SettingsSection
        title={t('members', 'Members')}
        action={
          <Button className={smallButton} onClick={addMember}>
            <span className="flex items-center gap-[6px]">
              <SettingsIcon name="plus" size={16} />
              {t('add_another_member', 'Add another member')}
            </span>
          </Button>
        }
      >
        {(data || []).map((p) => (
          <SettingsItem
            key={p.user.id}
            leading={
              <div className="w-[32px] h-[32px] rounded-full bg-boxFocused text-textItemFocused flex items-center justify-center text-[13px] font-[600] uppercase">
                {p.user.email.slice(0, 1)}
              </div>
            }
            title={capitalize(p.user.email.split('@')[0]).split('.')[0]}
            meta={
              p.role === 'USER' && p.teamRoles?.length ? (
                p.teamRoles.map((role) => (
                  <SettingsBadge key={role} tone="warning">
                    {roles[role].label}
                  </SettingsBadge>
                ))
              ) : (
                <SettingsBadge tone={p.role === 'USER' ? 'neutral' : 'brand'}>
                  {p.role === 'SUPERADMIN'
                    ? t('super_admin', 'Super Admin')
                    : roles[p.role].label}
                </SettingsBadge>
              )
            }
            description={
              <>
                {p.user.email}
                {!!limitedTo(p) && (
                  <>
                    <br />
                    {t('clients', 'Clients')}: {limitedTo(p)}
                  </>
                )}
              </>
            }
            actions={
              +myLevel > +getLevel(p.role) ? (
                <>
                  <Button
                    className={smallButton}
                    onClick={edit(p)}
                    secondary={true}
                  >
                    {t('edit', 'Edit')}
                  </Button>
                  <Button
                    className={clsx(smallButton, dangerButton)}
                    onClick={remove(p)}
                    secondary={true}
                  >
                    {t('remove', 'Remove')}
                  </Button>
                </>
              ) : undefined
            }
          />
        ))}
        {!data && (
          <div className="py-[16px] flex flex-col gap-[12px]" aria-busy="true">
            {[0, 1].map((p) => (
              <div key={p} className="flex items-center gap-[14px]">
                <div className="w-[32px] h-[32px] rounded-full bg-newBgLineColor animate-pulse" />
                <div className="flex-1 flex flex-col gap-[6px]">
                  <div className="h-[12px] w-[25%] rounded-[6px] bg-newBgLineColor animate-pulse" />
                  <div className="h-[10px] w-[40%] rounded-[6px] bg-newBgLineColor animate-pulse" />
                </div>
              </div>
            ))}
          </div>
        )}
      </SettingsSection>
    </div>
  );
};
