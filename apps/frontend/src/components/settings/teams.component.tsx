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
import { newDayjs } from '@gitroom/frontend/components/layout/set.timezone';
import { CreativeIcon } from '@gitroom/frontend/components/creatives/creatives.ui';
import { useWorkspaces } from '@gitroom/frontend/components/layout/organization.selector';
import { useViewAs } from '@gitroom/frontend/components/layout/view.as';
import { useSettingsRequest } from '@gitroom/frontend/components/settings/use.settings.request';
import {
  SettingsBadge,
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
    name?: string | null;
    activated: boolean;
    lastOnline: string;
  };
}

interface TeamInvite {
  id: string;
  // without it anyone with the link can join
  email: string | null;
  role: 'ADMIN' | 'USER';
  teamRoles?: TeamRole[];
  customerIds?: string[];
  createdAt: string;
  expiresAt: string;
  expired: boolean;
  emailed: boolean;
  invitedBy: string | null;
  url: string;
}

interface MemberAccess {
  role: string;
  teamRoles: TeamRole[];
  customerIds: string[];
  // only some clients, at least one has to be ticked then
  limited: boolean;
}

// names and emails are shown as they are, React escapes them
const plain = { interpolation: { escapeValue: false } };

const missingClass =
  'text-red-600 dark:text-red-400 text-[12px] leading-[16px]';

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
          'Uploads images, videos and PDFs for approval, posts nothing.'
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

const useTeam = () => {
  const fetch = useFetch();
  const load = useCallback(async () => {
    const response = await fetch('/settings/team');
    if (!response.ok) {
      throw new Error('Could not load the team');
    }
    return (await response.json()).users as TeamMember[];
  }, []);
  return useSWR('/api/teams', load, {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
  });
};

const useTeamInvites = (isAdmin: boolean) => {
  const fetch = useFetch();
  const load = useCallback(async () => {
    const response = await fetch('/settings/team/invites');
    if (!response.ok) {
      throw new Error('Could not load the invitations');
    }
    return (await response.json()) as TeamInvite[];
  }, []);
  return useSWR(isAdmin ? '/api/teams/invites' : null, load, {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
  });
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
  // after the first try to save, what is still missing is an error
  showMissing: boolean;
}> = ({ value, onChange, showMissing }) => {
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
        {showMissing && !value.role && (
          <div role="alert" className={missingClass}>
            {t('choose_role_missing', 'Choose what they can do.')}
          </div>
        )}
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
                        aria-label={client.name}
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
                <div
                  role={showMissing ? 'alert' : undefined}
                  className={
                    showMissing ? missingClass : 'text-[12px] text-textItemBlur'
                  }
                >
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

export const AddMember: FC<{ onSaved?: () => void }> = ({ onSaved }) => {
  const modals = useModals();
  const request = useSettingsRequest();
  const [link, setLink] = useState('');
  const [notSent, setNotSent] = useState(false);
  const [tried, setTried] = useState(false);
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
    mode: 'onTouched',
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
    async (values: { email: string; sendEmail: boolean }) => {
      if (!isComplete(access)) {
        return;
      }
      const invite = await request(
        '/settings/team',
        {
          method: 'POST',
          body: JSON.stringify({
            ...values,
            email: values.email || undefined,
          }),
        },
        t('could_not_send_invitation', 'Could not send the invitation')
      );
      if (!invite) {
        return;
      }
      onSaved?.();
      if (invite.emailed) {
        modals.closeAll();
        toast.show(
          t('invitation_sent_to', 'Invitation sent to {{email}}', {
            email: values.email,
            ...plain,
          })
        );
        return;
      }
      setNotSent(values.sendEmail);
      setLink(invite.url);
    },
    [onSaved, access]
  );
  const copyLink = useCallback(() => {
    copy(link);
    toast.show(t('link_copied_to_clipboard', 'Link copied to clipboard'));
  }, [link]);

  if (link) {
    return (
      <div className="flex flex-col gap-[16px]">
        <div className="text-[14px] leading-[20px] text-newTextColor" role="status">
          {notSent
            ? t(
                'invitation_not_sent_copy_link',
                'The email could not be sent. Send this link to {{email}} yourself. It works for 7 days.',
                { email: form.getValues('email'), ...plain }
              )
            : form.getValues('email')
            ? t(
                'invitation_link_ready_for',
                'The invitation is ready. Send this link to {{email}}. It works for 7 days.',
                { email: form.getValues('email'), ...plain }
              )
            : t(
                'invitation_link_ready',
                'The invitation is ready. Send this link to the person you want to invite. It works once, for 7 days.'
              )}
        </div>
        <Input
          label="Invitation link"
          translationKey="label_invitation_link"
          aria-label={t('label_invitation_link', 'Invitation link')}
          name="link"
          disableForm={true}
          removeError={true}
          readOnly={true}
          value={link}
          onFocus={(e) => e.target.select()}
        />
        <div className="flex gap-[8px] [&>*]:flex-1">
          <Button onClick={copyLink}>{t('copy_link', 'Copy link')}</Button>
          <Button secondary={true} onClick={modals.closeAll}>
            {t('done', 'Done')}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <FormProvider {...form}>
      <form
        noValidate={true}
        onSubmit={(e) => {
          setTried(true);
          return form.handleSubmit(submit)(e);
        }}
      >
        <div className="relative flex gap-[12px] flex-col flex-1">
          <div className="flex flex-col">
            <Input
              label={sendEmail ? 'Email' : 'Email (optional)'}
              translationKey={sendEmail ? 'label_email' : 'label_email_optional'}
              aria-label={
                sendEmail
                  ? t('label_email', 'Email')
                  : t('label_email_optional', 'Email (optional)')
              }
              placeholder={t('enter_email', 'Enter email')}
              name="email"
              type="email"
            />
            {!sendEmail && (
              <div className="text-[12px] text-textItemBlur">
                {t(
                  'invite_email_optional_hint',
                  'With an email only this person can use the link. Without it anyone with the link can join, once.'
                )}
              </div>
            )}
          </div>
          <MemberAccessFields
            value={access}
            onChange={changeAccess}
            showMissing={tried}
          />
          <div className="flex items-center gap-[10px] text-[14px]">
            <div>
              <Checkbox
                name="sendEmail"
                aria-label={t(
                  'send_invitation_via_email',
                  'Send invitation via email?'
                )}
              />
            </div>
            <div>
              {t('send_invitation_via_email', 'Send invitation via email?')}
            </div>
          </div>
          <Button
            type="submit"
            className="mt-[8px]"
            loading={form.formState.isSubmitting}
          >
            {sendEmail
              ? t('send_invitation_link', 'Send invitation link')
              : t('create_invitation_link', 'Create invitation link')}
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
  const request = useSettingsRequest();
  const toast = useToaster();
  const t = useT();
  const [saving, setSaving] = useState(false);
  const [tried, setTried] = useState(false);
  const [access, setAccess] = useState<MemberAccess>({
    role: member.role,
    teamRoles: member.teamRoles || [],
    customerIds: member.customerIds || [],
    limited: !!member.customerIds?.length,
  });

  const save = useCallback(async () => {
    setTried(true);
    if (!isComplete(access)) {
      return;
    }
    setSaving(true);
    const saved = await request(
      `/settings/team/${member.user.id}`,
      {
        method: 'PUT',
        body: JSON.stringify({
          role: access.role,
          teamRoles: access.teamRoles,
          customerIds: access.customerIds,
        }),
      },
      t('could_not_save_member', 'Could not save the changes')
    );
    setSaving(false);
    if (!saved) {
      return;
    }
    onSaved();
    modals.closeAll();
    toast.show(t('member_saved', 'Saved'));
  }, [access, member]);

  return (
    <div className="flex flex-col gap-[20px]">
      <MemberAccessFields
        value={access}
        onChange={setAccess}
        showMissing={tried}
      />
      <Button onClick={save} loading={saving}>
        {t('save', 'Save')}
      </Button>
    </div>
  );
};

const RoleBadges: FC<{
  role: TeamMember['role'];
  teamRoles?: TeamRole[];
}> = ({ role, teamRoles }) => {
  const t = useT();
  const roles = useTeamRoles();
  if (role === 'USER' && teamRoles?.length) {
    return (
      <>
        {teamRoles.map((p) => (
          <SettingsBadge key={p} tone="warning">
            {roles[p].label}
          </SettingsBadge>
        ))}
      </>
    );
  }
  return (
    <SettingsBadge tone={role === 'USER' ? 'neutral' : 'brand'}>
      {role === 'SUPERADMIN'
        ? t('super_admin', 'Super Admin')
        : roles[role].label}
    </SettingsBadge>
  );
};

// The clients a designer or content creator is limited to
const LimitedTo: FC<{ teamRoles?: TeamRole[]; customerIds?: string[] }> = ({
  teamRoles,
  customerIds,
}) => {
  const t = useT();
  const { data } = useCreativeClients();
  const names =
    teamRoles?.length && customerIds?.length
      ? (data?.clients || [])
          .filter((client) => customerIds.includes(client.id))
          .map((client) => client.name)
          .join(', ')
      : '';
  if (!names) {
    return null;
  }
  return (
    <div>
      {t('clients', 'Clients')}: {names}
    </div>
  );
};

const LoadError: FC<{ message: string; retry: () => void }> = ({
  message,
  retry,
}) => {
  const t = useT();
  return (
    <div
      role="alert"
      className="py-[14px] flex flex-wrap items-center justify-between gap-[12px] text-[13px] text-textItemBlur"
    >
      {message}
      <Button className={smallButton} onClick={retry} secondary={true}>
        {t('try_again', 'Try again')}
      </Button>
    </div>
  );
};

const PendingInvite: FC<{ invite: TeamInvite; onChanged: () => void }> = ({
  invite,
  onChanged,
}) => {
  const request = useSettingsRequest();
  const toast = useToaster();
  const t = useT();
  const [loading, setLoading] = useState(false);

  const copyLink = useCallback(() => {
    copy(invite.url);
    toast.show(t('link_copied_to_clipboard', 'Link copied to clipboard'));
  }, [invite.url]);

  const resend = useCallback(async () => {
    setLoading(true);
    const sent = await request(
      `/settings/team/invites/${invite.id}/resend`,
      { method: 'POST' },
      t('could_not_send_invitation', 'Could not send the invitation')
    );
    setLoading(false);
    if (!sent) {
      return;
    }
    onChanged();
    if (invite.email && !sent.emailed) {
      toast.show(
        t(
          'invitation_not_sent',
          'The email could not be sent. Copy the link and send it yourself'
        ),
        'warning'
      );
      return;
    }
    toast.show(
      invite.email
        ? t('invitation_sent_to', 'Invitation sent to {{email}}', {
            email: invite.email,
            ...plain,
          })
        : t('invitation_renewed', 'The link works for 7 more days')
    );
  }, [invite, onChanged]);

  const cancel = useCallback(async () => {
    if (
      !(await deleteDialog(
        t(
          'cancel_invitation_confirm',
          'The link stops working and this person cannot join anymore.'
        ),
        t('yes_cancel_invitation', 'Yes, cancel it'),
        t('cancel_invitation_title', 'Cancel this invitation?'),
        t('keep_invitation', 'Keep it'),
        true
      ))
    ) {
      return;
    }
    setLoading(true);
    const cancelled = await request(
      `/settings/team/invites/${invite.id}`,
      { method: 'DELETE' },
      t('could_not_cancel_invitation', 'Could not cancel the invitation')
    );
    setLoading(false);
    if (cancelled) {
      toast.show(t('invitation_cancelled', 'Invitation cancelled'));
    }
    // also when it failed: they may have joined in the meantime
    onChanged();
  }, [invite, onChanged]);

  const time = newDayjs(invite.createdAt).fromNow();
  return (
    <SettingsItem
      leading={
        <div className="w-[32px] h-[32px] rounded-full border border-dashed border-newSep text-textItemBlur flex items-center justify-center text-[13px] font-[600] uppercase">
          {invite.email ? (
            invite.email.slice(0, 1)
          ) : (
            <SettingsIcon name="webhooks" size={15} />
          )}
        </div>
      }
      title={
        invite.email || t('anyone_with_the_link', 'Anyone with the link')
      }
      meta={
        <>
          <RoleBadges role={invite.role} teamRoles={invite.teamRoles} />
          {invite.expired && (
            <SettingsBadge tone="danger">
              {t('invitation_expired', 'Expired')}
            </SettingsBadge>
          )}
        </>
      }
      description={
        <>
          <div>
            {invite.invitedBy
              ? t('invited_when_by', 'Invited {{time}} by {{name}}', {
                  time,
                  name: invite.invitedBy,
                  ...plain,
                })
              : t('invited_when', 'Invited {{time}}', { time })}
            {!invite.expired && (
              <>
                {' · '}
                {t('invitation_works_until', 'link works until {{date}}', {
                  date: newDayjs(invite.expiresAt).format('D MMM'),
                })}
              </>
            )}
            {' · '}
            {invite.emailed
              ? t('invitation_emailed', 'sent by email')
              : t('invitation_not_emailed', 'not emailed, share the link')}
          </div>
          <LimitedTo
            teamRoles={invite.teamRoles}
            customerIds={invite.customerIds}
          />
        </>
      }
      actions={
        <>
          {!invite.expired && (
            <Button
              className={smallButton}
              onClick={copyLink}
              secondary={true}
            >
              {t('copy_invitation_link', 'Copy link')}
            </Button>
          )}
          <Button
            className={smallButton}
            onClick={resend}
            disabled={loading}
            secondary={true}
          >
            {!invite.email
              ? t('renew_invitation', 'Renew')
              : invite.emailed
              ? t('send_invitation_again', 'Send again')
              : t('email_invitation', 'Send by email')}
          </Button>
          <Button
            className={clsx(smallButton, dangerButton)}
            onClick={cancel}
            disabled={loading}
            secondary={true}
          >
            {t('cancel', 'Cancel')}
          </Button>
        </>
      }
    />
  );
};

const memberName = ({ user }: TeamMember) =>
  user.name || capitalize(user.email.split('@')[0]).split('.')[0];

export const TeamsComponent = () => {
  const request = useSettingsRequest();
  const user = useUser();
  const modals = useModals();
  const toast = useToaster();
  const viewAs = useViewAs();
  const t = useT();
  const myLevel = user?.role === 'USER' ? 0 : user?.role === 'ADMIN' ? 1 : 2;
  const isAdmin = !!user?.role && user.role !== 'USER';
  const getLevel = useCallback(
    (role: 'USER' | 'ADMIN' | 'SUPERADMIN') =>
      role === 'USER' ? 0 : role === 'ADMIN' ? 1 : 2,
    []
  );
  const { data, error, mutate } = useTeam();
  const { data: workspaces } = useWorkspaces();
  const workspace = workspaces?.find((p) => p.id === user?.orgId)?.name;
  const {
    data: invites,
    error: invitesError,
    mutate: mutateInvites,
  } = useTeamInvites(isAdmin);
  // someone may have joined in the meantime, so always both
  const refresh = useCallback(() => {
    mutate();
    mutateInvites();
  }, [mutate, mutateInvites]);
  const addMember = useCallback(() => {
    modals.openModal({
      classNames: {
        modal: 'bg-transparent text-textColor',
      },
      title: t('invite_someone', 'Invite someone'),
      withCloseButton: true,
      size: 520,
      children: <AddMember onSaved={refresh} />,
    });
  }, [t, refresh]);
  const edit = useCallback(
    (member: TeamMember) => () => {
      modals.openModal({
        title: member.user.name || member.user.email,
        withCloseButton: true,
        size: 520,
        children: <EditMember member={member} onSaved={refresh} />,
      });
    },
    [refresh]
  );
  const remove = useCallback(
    (toRemove: TeamMember) => async () => {
      if (
        !(await deleteDialog(
          t(
            'remove_member_result',
            '{{email}} can no longer open this workspace. You can invite them again.',
            { email: toRemove.user.email, ...plain }
          ),
          t('remove_member_button', 'Remove {{name}}', {
            name: memberName(toRemove),
            ...plain,
          }),
          workspace
            ? t(
                'remove_member_question',
                'Remove {{name}} from {{workspace}}?',
                { name: memberName(toRemove), workspace, ...plain }
              )
            : t('remove_member_question_short', 'Remove {{name}}?', {
                name: memberName(toRemove),
                ...plain,
              }),
          t('keep_member', 'Keep'),
          true
        ))
      ) {
        return;
      }
      const removed = await request(
        `/settings/team/${toRemove.user.id}`,
        { method: 'DELETE' },
        t('could_not_remove_member', 'Could not remove the member')
      );
      if (removed) {
        toast.show(t('member_removed', 'Member removed'));
      }
      refresh();
    },
    [t, refresh, workspace]
  );

  return (
    <>
      {isAdmin && (!!invites?.length || (!invites && !!invitesError)) && (
        <SettingsSection
          title={`${t('waiting_to_join', 'Waiting to join')}${
            invites?.length ? ` (${invites.length})` : ''
          }`}
          description={t(
            'waiting_to_join_description',
            'You invited them, they did not join yet.'
          )}
        >
          {invites ? (
            invites.map((invite) => (
              <PendingInvite
                key={invite.id}
                invite={invite}
                onChanged={refresh}
              />
            ))
          ) : (
            <LoadError
              message={t(
                'could_not_load_invitations',
                'Could not load the invitations.'
              )}
              retry={() => mutateInvites()}
            />
          )}
        </SettingsSection>
      )}
      <SettingsSection
        title={`${t('members', 'Members')}${data ? ` (${data.length})` : ''}`}
        action={
          isAdmin && (
            <Button className={smallButton} onClick={addMember}>
              <span className="flex items-center gap-[6px]">
                <SettingsIcon name="plus" size={16} />
                {t('invite_someone', 'Invite someone')}
              </span>
            </Button>
          )
        }
      >
        {(data || []).map((p) => (
          <SettingsItem
            key={p.user.id}
            leading={
              <div className="w-[32px] h-[32px] rounded-full bg-boxFocused text-textItemFocused flex items-center justify-center text-[13px] font-[600] uppercase">
                {(p.user.name || p.user.email).slice(0, 1)}
              </div>
            }
            title={
              <>
                {memberName(p)}
                {p.user.id === user?.id && (
                  <span className="text-textItemBlur font-[400]">
                    {' '}
                    {t('member_is_you', '(you)')}
                  </span>
                )}
              </>
            }
            meta={
              <>
                <RoleBadges role={p.role} teamRoles={p.teamRoles} />
                {p.user.activated === false && (
                  <SettingsBadge tone="danger">
                    {t('member_not_activated', 'Not activated')}
                  </SettingsBadge>
                )}
              </>
            }
            description={
              <>
                <div>
                  {p.user.email}
                  {p.user.activated !== false && !!p.user.lastOnline && (
                    <>
                      {' · '}
                      {t('member_last_active', 'Last active {{time}}', {
                        time: newDayjs(p.user.lastOnline).fromNow(),
                      })}
                    </>
                  )}
                </div>
                {p.user.activated === false && (
                  <div>
                    {t(
                      'member_not_activated_hint',
                      'They still have to open the link in the email we sent them.'
                    )}
                  </div>
                )}
                <LimitedTo
                  teamRoles={p.teamRoles}
                  customerIds={p.customerIds}
                />
              </>
            }
            actions={
              isAdmin && +myLevel > +getLevel(p.role) ? (
                <>
                  {user?.role === 'SUPERADMIN' &&
                    !user.impersonate &&
                    p.user.activated !== false && (
                      <Button
                        className={smallButton}
                        onClick={() => viewAs(p.id)}
                        secondary={true}
                      >
                        {t('view_as_member', 'View as {{name}}', {
                          name: memberName(p).split(' ')[0],
                          interpolation: { escapeValue: false },
                        })}
                      </Button>
                    )}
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
        {!data && !!error && (
          <LoadError
            message={t('could_not_load_members', 'Could not load the members.')}
            retry={() => mutate()}
          />
        )}
        {!data && !error && (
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
    </>
  );
};
