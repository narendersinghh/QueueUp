'use client';

import { FC, useCallback, useState } from 'react';
import useSWR from 'swr';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { useUser } from '@gitroom/frontend/components/layout/user.context';
import { useModals } from '@gitroom/frontend/components/layout/new-modal';
import { useToaster } from '@gitroom/react/toaster/toaster';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { Button } from '@gitroom/react/form/button';
import { deleteDialog } from '@gitroom/react/helpers/delete.dialog';
import { getTimezone } from '@gitroom/frontend/components/layout/set.timezone';

type AnnouncementColor = 'INFO' | 'WARNING' | 'ERROR';

interface Announcement {
  id: string;
  title: string;
  description: string;
  color: AnnouncementColor;
  createdAt: string;
}

const colorStyles: Record<AnnouncementColor, { bg: string; hover: string }> = {
  INFO: { bg: 'bg-btnPrimary', hover: 'hover:brightness-[1.15]' },
  WARNING: { bg: 'bg-amber-600', hover: 'hover:bg-amber-500' },
  ERROR: { bg: 'bg-red-600', hover: 'hover:bg-red-500' },
};

const useAnnouncements = () => {
  const fetch = useFetch();
  return useSWR<Announcement[]>('/announcements', async () => {
    return (await fetch('/announcements')).json();
  }, {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    revalidateIfStale: false,
  });
};

const AnnouncementDetailModal: FC<{
  announcement: Announcement;
  close: () => void;
  isAdmin: boolean;
  onDelete: (id: string) => Promise<void>;
}> = ({ announcement, close, isAdmin, onDelete }) => {
  const t = useT();
  const [deleting, setDeleting] = useState(false);

  const handleDelete = useCallback(async () => {
    if (
      !(await deleteDialog(
        t(
          'delete_announcement_confirm',
          'Are you sure you want to delete this announcement?'
        ),
        t('yes_delete', 'Yes, delete'),
        t('confirm_delete', 'Confirm Delete'),
        t('no_cancel', 'No, cancel'),
        true
      ))
    ) {
      return;
    }
    setDeleting(true);
    try {
      await onDelete(announcement.id);
      close();
    } finally {
      setDeleting(false);
    }
  }, [announcement.id, onDelete]);

  return (
    <div className="flex flex-col gap-[16px] min-w-[500px] mobile:min-w-0">
      <div className="text-newTextColor/60 text-[13px]">
        {new Date(announcement.createdAt).toLocaleDateString(undefined, {
          timeZone: getTimezone(),
        })}
      </div>
      <div className="whitespace-pre-wrap text-newTextColor">
        {announcement.description}
      </div>
      {isAdmin && (
        <div className="flex justify-end">
          <Button
            onClick={handleDelete}
            loading={deleting}
            className="!bg-red-600 !shadow-none"
          >
            {t('delete_announcement', 'Delete Announcement')}
          </Button>
        </div>
      )}
    </div>
  );
};

export const AnnouncementBanner: FC = () => {
  const { data: announcements, mutate } = useAnnouncements();
  const user = useUser();
  const fetch = useFetch();
  const { openModal } = useModals();
  const toaster = useToaster();
  const t = useT();

  const handleDelete = useCallback(
    async (id: string) => {
      const response = await fetch(`/announcements/${id}`, {
        method: 'DELETE',
      });
      if (!response.ok) {
        toaster.show(
          t('announcement_delete_failed', 'Could not delete the announcement'),
          'warning'
        );
        return;
      }
      await mutate();
    },
    [fetch, mutate]
  );

  const handleClick = useCallback(
    (announcement: Announcement) => () => {
      openModal({
        title: announcement.title,
        children: (close) => (
          <AnnouncementDetailModal
            announcement={announcement}
            close={close}
            isAdmin={!!user?.isSuperAdmin}
            onDelete={handleDelete}
          />
        ),
      });
    },
    [user?.isSuperAdmin, handleDelete]
  );

  if (!announcements?.length) return null;

  const latest = announcements[0];
  const style = colorStyles[latest.color] || colorStyles.INFO;

  return (
    <button
      type="button"
      className={`w-full ${style.bg} ${style.hover} text-white px-[16px] py-[8px] min-h-[36px] flex items-center justify-center text-center cursor-pointer text-[13px] font-[500] transition-[filter,background-color]`}
      onClick={handleClick(latest)}
    >
      {latest.title}
      {announcements.length > 1 && (
        <span className="ms-[8px] opacity-70 whitespace-nowrap">
          (+{announcements.length - 1} {t('more', 'more')})
        </span>
      )}
    </button>
  );
};
