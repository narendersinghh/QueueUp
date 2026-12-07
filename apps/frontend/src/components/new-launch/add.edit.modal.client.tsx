'use client';

import dynamic from 'next/dynamic';
import type { AddEditModalProps } from '@gitroom/frontend/components/new-launch/add.edit.modal';

// The post editor (its text editor, media uploader and AI assistant) is only
// downloaded when a post is opened, not with the calendar
const loadAddEditModal = () =>
  import('@gitroom/frontend/components/new-launch/add.edit.modal').then(
    (mod) => mod.AddEditModal
  );

export const AddEditModal = dynamic<AddEditModalProps>(loadAddEditModal, {
  ssr: false,
});

// downloads the editor ahead, once the page around it is ready, so opening a
// post doesn't wait for it
export const preloadAddEditModal = () => {
  loadAddEditModal().catch(() => {
    /** loaded again when a post is opened **/
  });
};
