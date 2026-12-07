'use client';

import { Button } from '@gitroom/react/form/button';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import useSWR from 'swr';
import React, { useCallback, useMemo } from 'react';
import { useUser } from '@gitroom/frontend/components/layout/user.context';
import { capitalize } from 'lodash';
import { useModals } from '@gitroom/frontend/components/layout/new-modal';
import { Input } from '@gitroom/react/form/input';
import { useForm, FormProvider, useWatch } from 'react-hook-form';
import { Select } from '@gitroom/react/form/select';
import { Checkbox } from '@gitroom/react/form/checkbox';
import { classValidatorResolver } from '@hookform/resolvers/class-validator';
import { AddTeamMemberDto } from '@gitroom/nestjs-libraries/dtos/settings/add.team.member.dto';
import { useToaster } from '@gitroom/react/toaster/toaster';
import { deleteDialog } from '@gitroom/react/helpers/delete.dialog';
import copy from 'copy-to-clipboard';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import clsx from 'clsx';
import {
  SettingsBadge,
  SettingsHeader,
  SettingsIcon,
  SettingsItem,
  SettingsSection,
  dangerButton,
  smallButton,
} from '@gitroom/frontend/components/settings/settings.ui';

const roles = [
  {
    name: 'User',
    value: 'USER',
  },
  {
    name: 'Admin',
    value: 'ADMIN',
  },
];
export const AddMember = () => {
  const modals = useModals();
  const fetch = useFetch();
  const toast = useToaster();
  const resolver = useMemo(() => {
    return classValidatorResolver(AddTeamMemberDto);
  }, []);
  const form = useForm({
    values: {
      email: '',
      role: '',
      sendEmail: true,
    },
    resolver,
    mode: 'onChange',
  });
  const sendEmail = useWatch({
    control: form.control,
    name: 'sendEmail',
  });
  const submit = useCallback(
    async (values: { email: string; role: string; sendEmail: boolean }) => {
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

  const t = useT();

  return (
    <FormProvider {...form}>
      <form onSubmit={form.handleSubmit(submit)}>
        <div className="relative flex gap-[4px] flex-col flex-1">
          {sendEmail && (
            <Input
              label="Email"
              placeholder={t('enter_email', 'Enter email')}
              name="email"
            />
          )}
          <Select label="Role" name="role">
            <option value="">{t('select_role', 'Select Role')}</option>
            {roles.map((role) => (
              <option key={role.value} value={role.value}>
                {role.name}
              </option>
            ))}
          </Select>
          <div className="flex items-center gap-[10px] text-[14px]">
            <div>
              <Checkbox name="sendEmail" />
            </div>
            <div>
              {t('send_invitation_via_email', 'Send invitation via email?')}
            </div>
          </div>
          <Button type="submit" className="mt-[20px]">
            {sendEmail ? t('send_invitation_link', 'Send Invitation Link') : t('copy_link', 'Copy Link')}
          </Button>
        </div>
      </form>
    </FormProvider>
  );
};
export const TeamsComponent = () => {
  const fetch = useFetch();
  const user = useUser();
  const modals = useModals();
  const t = useT();
  const myLevel = user?.role === 'USER' ? 0 : user?.role === 'ADMIN' ? 1 : 2;
  const getLevel = useCallback(
    (role: 'USER' | 'ADMIN' | 'SUPERADMIN') =>
      role === 'USER' ? 0 : role === 'ADMIN' ? 1 : 2,
    []
  );
  const loadTeam = useCallback(async () => {
    return (await (await fetch('/settings/team')).json()).users as Array<{
      id: string;
      role: 'SUPERADMIN' | 'ADMIN' | 'USER';
      user: {
        email: string;
        id: string;
      };
    }>;
  }, []);
  const addMember = useCallback(() => {
    modals.openModal({
      classNames: {
        modal: 'bg-transparent text-textColor',
      },
      title: t('top_title_add_member', 'Add Member'),
      withCloseButton: true,
      children: <AddMember />,
    });
  }, [t]);
  const { data, mutate } = useSWR('/api/teams', loadTeam, {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    revalidateIfStale: false,
  });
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
              <SettingsBadge tone={p.role === 'USER' ? 'neutral' : 'brand'}>
                {p.role === 'USER'
                  ? t('user', 'User')
                  : p.role === 'ADMIN'
                  ? t('admin', 'Admin')
                  : t('super_admin', 'Super Admin')}
              </SettingsBadge>
            }
            description={p.user.email}
            actions={
              +myLevel > +getLevel(p.role) ? (
                <Button
                  className={clsx(smallButton, dangerButton)}
                  onClick={remove(p)}
                  secondary={true}
                >
                  {t('remove', 'Remove')}
                </Button>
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
