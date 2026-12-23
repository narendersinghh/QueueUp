'use client';

import { useCallback, useEffect } from 'react';
import useSWR, { useSWRConfig } from 'swr';
import useSWRInfinite from 'swr/infinite';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { useT } from '@gitroom/react/translation/get.transation.service.client';

export interface CanvaStatus {
  configured: boolean;
  connected: boolean;
  name: string | null;
  canManage: boolean;
}

export interface CanvaDesign {
  id: string;
  title: string;
  thumbnail: string | null;
  editUrl: string;
}

export interface CanvaSettings {
  configured: boolean;
  clientId: string;
  redirectUrl: string;
}

export type CanvaFormat = 'png' | 'pdf' | 'mp4';

// what the window of the sign-in tells the others
export const CANVA_CHANNEL = 'canva';

const useLoad = () => {
  const fetch = useFetch();
  return useCallback(async (path: string) => {
    const response = await fetch(path);
    if (!response.ok) {
      throw Object.assign(new Error(String(response.status)), {
        status: response.status,
        reason: [(await response.json().catch(() => ({}))).message].flat()[0],
      });
    }
    return response.json();
  }, []);
};

export const useCanva = () => useSWR<CanvaStatus>('/canva', useLoad());

// only for who can set it up
export const useCanvaSettings = (allowed: boolean) =>
  useSWR<CanvaSettings>(allowed ? '/canva/settings' : null, useLoad(), {
    revalidateOnFocus: false,
  });

// 24 at a time, each page gives the token of the next one
export const useCanvaDesigns = (query: string) =>
  useSWRInfinite<{ designs: CanvaDesign[]; continuation: string | null }>(
    (index, previous) =>
      index && !previous?.continuation
        ? null
        : `/canva/designs?${new URLSearchParams({
            ...(query ? { query } : {}),
            ...(index ? { continuation: previous!.continuation! } : {}),
          })}`,
    useLoad(),
    // changed designs show when they come back from Canva
    { revalidateOnFocus: true, shouldRetryOnError: false }
  );

// the sign-in happens in another window
export const useCanvaConnected = () => {
  const { mutate } = useSWRConfig();
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') {
      return;
    }
    const channel = new BroadcastChannel(CANVA_CHANNEL);
    channel.onmessage = () => mutate('/canva');
    return () => channel.close();
  }, [mutate]);
};

// Throws the reason in words of the user
export const useCanvaAction = () => {
  const t = useT();
  const fetch = useFetch();
  const { mutate } = useSWRConfig();
  return useCallback(
    async <T>(
      method: 'GET' | 'POST' | 'PUT' | 'DELETE',
      path: string,
      body?: object
    ): Promise<T> => {
      const failed = t('canva_failed', 'It did not work, try again');
      const response = await fetch(`/canva${path}`, {
        method,
        ...(body ? { body: JSON.stringify(body) } : {}),
      }).catch((): null => null);
      const answer = await response?.json().catch(() => ({}));
      if (!response?.ok) {
        // the connection is gone, show the button to connect again
        if (response?.status === 409) {
          mutate('/canva');
        }
        throw new Error([answer?.message].flat()[0] || failed);
      }
      return answer;
    },
    [fetch, mutate, t]
  );
};
