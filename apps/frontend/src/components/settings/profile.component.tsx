'use client';

import React, { FC, useCallback, useRef, useState } from 'react';
import clsx from 'clsx';
import useSWR, { useSWRConfig } from 'swr';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { Button } from '@gitroom/react/form/button';
import { Input } from '@gitroom/react/form/input';
import { useToaster } from '@gitroom/react/toaster/toaster';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { PersonAvatar } from '@gitroom/frontend/components/creatives/creatives.ui';
import { useSettingsRequest } from '@gitroom/frontend/components/settings/use.settings.request';
import {
  SettingsRow,
  SettingsSection,
  dangerButton,
  smallButton,
} from '@gitroom/frontend/components/settings/settings.ui';

interface Personal {
  id: string;
  name: string | null;
  bio: string | null;
  picture: { id: string; path: string } | null;
}

const usePersonal = () => {
  const fetch = useFetch();
  const load = useCallback(async () => {
    const response = await fetch('/user/personal');
    if (!response.ok) {
      throw new Error('Could not load the profile');
    }
    return response.json();
  }, []);
  return useSWR<Personal>('/user/personal', load, {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
  });
};

const ProfileComponent: FC = () => {
  const t = useT();
  const toaster = useToaster();
  const request = useSettingsRequest();
  const { mutate: mutateAll } = useSWRConfig();
  const { data, mutate } = usePersonal();
  // nothing typed yet: the saved name
  const [typed, setTyped] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const name = typed ?? data?.name ?? '';
  const changed = !!data && name.trim() !== (data.name || '');
  const tooShort = name.trim().length < 3;

  // the other places that show the name and the picture
  const refresh = useCallback(() => {
    mutateAll('/user/self');
    mutateAll('/api/teams');
    mutateAll('/creatives/people');
  }, [mutateAll]);

  // the picture is saved at once, with the saved name: a typed one waits for
  // its own Save
  const savePicture = useCallback(
    async (picture: Personal['picture']) => {
      const saved = await request(
        '/user/personal',
        {
          method: 'POST',
          body: JSON.stringify({
            fullname: data?.name || '',
            bio: data?.bio || '',
            picture: picture || undefined,
          }),
        },
        t('could_not_save_picture', 'Could not save your picture')
      );
      if (saved) {
        await mutate({ ...data!, picture }, false);
        refresh();
        toaster.show(
          picture
            ? t('picture_saved', 'Your picture is saved')
            : t('picture_removed', 'Your picture is removed'),
          'success'
        );
      }
    },
    [data, t]
  );

  const upload = useCallback(
    async (file: File) => {
      setUploading(true);
      const formData = new FormData();
      formData.append('file', file);
      const media = await request(
        '/media/upload-simple',
        { method: 'POST', body: formData },
        t('could_not_upload_picture', 'Could not upload this picture')
      );
      if (media) {
        await savePicture({ id: media.id, path: media.path });
      }
      setUploading(false);
    },
    [savePicture, t]
  );

  const save = useCallback(async () => {
    if (!data || saving || !changed || tooShort) {
      return;
    }
    setSaving(true);
    const saved = await request(
      '/user/personal',
      {
        method: 'POST',
        body: JSON.stringify({
          fullname: name.trim(),
          bio: data.bio || '',
          picture: data.picture || undefined,
        }),
      },
      t('could_not_save_name', 'Could not save your name')
    );
    setSaving(false);
    if (!saved) {
      return;
    }
    await mutate({ ...data, name: name.trim() }, false);
    setTyped(null);
    refresh();
    toaster.show(t('name_saved', 'Your name is saved'), 'success');
  }, [data, name, saving, changed, tooShort, t]);

  return (
    <SettingsSection title={t('your_profile', 'Your profile')}>
      <SettingsRow
        label={t('your_picture', 'Your picture')}
        description={t(
          'your_picture_description',
          'Shown next to your name. A square photo works best.'
        )}
      >
        <PersonAvatar
          key={data?.picture?.path}
          size={40}
          person={{
            id: data?.id || '',
            name: data?.name || '',
            picture: data?.picture?.path,
            teamRoles: [],
          }}
        />
        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.[0]) {
              upload(e.target.files[0]);
            }
            e.target.value = '';
          }}
        />
        <Button
          secondary={true}
          className={smallButton}
          loading={uploading}
          disabled={!data?.name || data.name.length < 3}
          onClick={() => fileRef.current?.click()}
        >
          {data?.picture
            ? t('change', 'Change')
            : t('upload_picture', 'Upload a picture')}
        </Button>
        {!!data?.picture && (
          <Button
            secondary={true}
            className={clsx(smallButton, dangerButton)}
            onClick={() => savePicture(null)}
          >
            {t('remove', 'Remove')}
          </Button>
        )}
      </SettingsRow>
      <SettingsRow
        label={t('your_name', 'Your name')}
        description={
          changed && tooShort
            ? t('name_too_short', 'Enter at least 3 letters.')
            : t(
                'your_name_description',
                'Your team sees it, for example next to your comments.'
              )
        }
      >
        <div className="w-[280px] mobile:w-auto mobile:flex-1">
          <Input
            label=""
            name="profileName"
            aria-label={t('your_name', 'Your name')}
            disableForm={true}
            removeError={true}
            maxLength={100}
            disabled={!data}
            value={name}
            onChange={(e) => setTyped(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && save()}
          />
        </div>
        {changed && (
          <Button loading={saving} disabled={tooShort} onClick={save}>
            {t('save', 'Save')}
          </Button>
        )}
      </SettingsRow>
    </SettingsSection>
  );
};

export default ProfileComponent;
