'use client';

import { useCallback } from 'react';
import useSWR, { useSWRConfig } from 'swr';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { useToaster } from '@gitroom/react/toaster/toaster';

// the client filter for the files that belong to no client
export const NO_CLIENT = 'none';

export type MediaTypeFilter = 'image' | 'image-static' | 'video' | 'document';

export interface MediaFilters {
  customer?: string;
  integration?: string;
  type?: MediaTypeFilter;
  search?: string;
}

export interface LibraryMedia {
  id: string;
  name: string;
  originalName?: string | null;
  path: string;
  thumbnail?: string | null;
  alt?: string | null;
  thumbnailTimestamp?: number | null;
  createdAt: string;
  customerId?: string | null;
}

export interface MediaClient {
  id: string;
  name: string;
}

export interface MediaDetailsResponse {
  id: string;
  path: string;
  alt?: string | null;
  fileSize: number;
  width?: number;
  height?: number;
  customerId?: string | null;
  posts: {
    id: string;
    publishDate: string;
    state: 'QUEUE' | 'PUBLISHED' | 'ERROR' | 'DRAFT';
    channel: {
      id: string;
      name: string;
      picture?: string | null;
      identifier: string;
    };
  }[];
  creatives: { id: string; title: string }[];
}

const useLoadMedia = () => {
  const fetch = useFetch();
  return useCallback(
    async (path: string) => {
      const response = await fetch(path);
      if (!response.ok) {
        throw new Error(`${response.status}`);
      }
      return response.json();
    },
    [fetch]
  );
};

export const useMediaLibrary = (
  { customer, integration, type, search }: MediaFilters,
  page: number
) => {
  const load = useLoadMedia();
  const query = new URLSearchParams({
    page: String(page + 1),
    ...(customer ? { customer } : {}),
    ...(integration ? { integration } : {}),
    ...(type ? { type } : {}),
    ...(search ? { search } : {}),
  });
  return useSWR<{ pages: number; total: number; results: LibraryMedia[] }>(
    `/media?${query.toString()}`,
    load,
    { keepPreviousData: true }
  );
};

export const useMediaDetails = (id: string) => {
  const load = useLoadMedia();
  return useSWR<MediaDetailsResponse>(`/media/${id}/details`, load, {
    revalidateOnFocus: false,
  });
};

export const useMediaClients = () => {
  const load = useLoadMedia();
  const loadClients = useCallback(
    () => load('/integrations/customers'),
    [load]
  );
  return useSWR<MediaClient[]>('/customers', loadClients);
};

// every page of the library, whatever its filters are
export const useRefreshMedia = () => {
  const { mutate } = useSWRConfig();
  return useCallback(
    () =>
      mutate((key) => typeof key === 'string' && key.startsWith('/media?')),
    [mutate]
  );
};

// puts files in the folder of a client, null takes them out of it
export const useMoveMedia = () => {
  const fetch = useFetch();
  const toaster = useToaster();
  const t = useT();

  return useCallback(
    async (ids: string[], customerId: string | null) => {
      const response = await fetch('/media/customer', {
        method: 'POST',
        body: JSON.stringify({ ids, customerId }),
      });
      if (!response.ok) {
        toaster.show(
          t(
            'media_move_failed',
            'Could not move the files to the client, please try again'
          ),
          'warning'
        );
      }
      return response.ok;
    },
    [fetch, toaster, t]
  );
};

// false when one of them could not be deleted
export const useDeleteMedia = () => {
  const fetch = useFetch();
  const toaster = useToaster();
  const t = useT();

  return useCallback(
    async (ids: string[]) => {
      const results = await Promise.all(
        ids.map((id) =>
          fetch(`/media/${id}`, { method: 'DELETE' })
            .then((response) => response.ok)
            .catch(() => false)
        )
      );
      if (results.includes(false)) {
        toaster.show(
          t(
            'media_delete_failed',
            'Some files could not be deleted, please try again'
          ),
          'warning'
        );
        return false;
      }
      return true;
    },
    [fetch, toaster, t]
  );
};
