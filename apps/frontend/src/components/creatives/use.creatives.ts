'use client';

import { useCallback } from 'react';
import useSWR, { useSWRConfig } from 'swr';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { useToaster } from '@gitroom/react/toaster/toaster';

export type CreativeStatus =
  | 'REQUESTED'
  | 'IN_REVIEW'
  | 'CHANGES_REQUESTED'
  | 'APPROVED'
  | 'SCHEDULED';

export type TeamRole = 'DESIGNER' | 'CONTENT_CREATOR';

export interface CreativePerson {
  id: string;
  name: string;
  picture?: string | null;
  teamRoles: TeamRole[];
}

export interface CreativeTeamMember extends CreativePerson {
  manager: boolean;
  // the clients a designer or content creator works for, empty = all of them
  customerIds: string[];
}

// the same check as on the server, which refuses anyone else
export const worksForClient = (
  { manager, customerIds }: CreativeTeamMember,
  client?: string
) =>
  manager || !customerIds?.length || (!!client && customerIds.includes(client));

export interface CreativeChannel {
  id: string;
  name: string;
  picture?: string | null;
  identifier: string;
  customerId?: string | null;
}

export interface CreativeMedia {
  id: string;
  path: string;
  thumbnail?: string | null;
  alt?: string | null;
}

export interface CreativeSummary {
  id: string;
  title: string;
  brief?: string | null;
  status: CreativeStatus;
  dueDate?: string | null;
  publishDate?: string | null;
  filesRemovedAt?: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
  postGroup?: string | null;
  client: { id: string; name: string } | null;
  channels: CreativeChannel[];
  createdBy: CreativePerson;
  assignees: CreativePerson[];
  content?: string | null;
  media: CreativeMedia[];
  openNotes: number;
  // the current version, on the page of the client
  clientApproved: boolean;
  canSendToClient: boolean;
  waitingForClient: boolean;
}

export interface CreativeVersion {
  number: number;
  content?: string | null;
  media: CreativeMedia[];
  note?: string | null;
  restoredFrom?: number | null;
  createdBy: CreativePerson;
  createdAt: string;
}

export interface CreativeEvent {
  id: string;
  version: number;
  type:
    | 'COMMENT'
    | 'SUBMITTED'
    | 'RESTORED'
    | 'CHANGES_REQUESTED'
    | 'APPROVED'
    | 'SCHEDULED'
    | 'REOPENED'
    | 'CLIENT_APPROVED'
    | 'SENT_TO_CLIENT';
  message?: string | null;
  mediaIndex?: number | null;
  x?: number | null;
  y?: number | null;
  createdBy: CreativePerson;
  createdAt: string;
  resolvedAt?: string | null;
}

// the post of a creative on one channel
export interface CreativePost {
  id: string;
  state: 'QUEUE' | 'PUBLISHED' | 'ERROR' | 'DRAFT';
  publishDate: string;
  releaseURL?: string | null;
  channel: CreativeChannel;
}

export interface CreativeDetail extends CreativeSummary {
  postDeleted?: boolean;
  posts?: CreativePost[];
  versions: CreativeVersion[];
  events: CreativeEvent[];
}

export interface CreativeClient {
  id: string;
  name: string;
  website?: string | null;
  about?: string | null;
  brandNotes?: string | null;
  channels: CreativeChannel[];
  open: number;
}

export interface CreativesFilters {
  customer?: string;
  mine?: boolean;
  // with mine: also the requests nobody has yet
  unassigned?: boolean;
  search?: string;
  overdue?: boolean;
  sort?: string;
}

const useLoadCreatives = () => {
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

// one page of one stage of the board, with the counts of every stage
export const useCreatives = (
  status: CreativeStatus,
  { customer, mine, unassigned, search, overdue, sort }: CreativesFilters,
  page = 0
) => {
  const load = useLoadCreatives();
  const query = new URLSearchParams({
    status,
    page: String(page),
    ...(customer ? { customer } : {}),
    ...(mine ? { mine: '1' } : {}),
    ...(mine && unassigned ? { unassigned: '1' } : {}),
    ...(search ? { search } : {}),
    ...(overdue ? { overdue: '1' } : {}),
    ...(sort ? { sort } : {}),
  });
  return useSWR<{
    creatives: CreativeSummary[];
    counts: Record<CreativeStatus, number>;
    total: number;
    page: number;
    hasMore: boolean;
  }>(`/creatives?${query.toString()}`, load, {
    keepPreviousData: true,
    refreshInterval: 60000,
  });
};

export const useCreative = (id: string) => {
  const load = useLoadCreatives();
  return useSWR<CreativeDetail>(`/creatives/${id}`, load, {
    refreshInterval: 30000,
    shouldRetryOnError: false,
  });
};

export const useCreativeClients = () => {
  const load = useLoadCreatives();
  return useSWR<{ clients: CreativeClient[]; unassigned: CreativeChannel[] }>(
    '/creatives/clients',
    load,
    { revalidateOnFocus: false }
  );
};

// the page where the client approves, null = there is no link
export const useCreativeClientLink = (id: string) => {
  const load = useLoadCreatives();
  return useSWR<{ token: string | null }>(
    `/creatives/clients/${id}/link`,
    load,
    { revalidateOnFocus: false }
  );
};

// what designs made with AI follow
export interface ClientBrand {
  logo: CreativeMedia | null;
  // for dark backgrounds
  logoDark: CreativeMedia | null;
  colors: string[];
  headingFont: string | null;
  textFont: string | null;
  fonts: { id: string; family: string; weight: string; italic: boolean }[];
  // the ones every client can use
  defaultFonts: string[];
}

export const useClientBrand = (id: string) => {
  const load = useLoadCreatives();
  return useSWR<ClientBrand>(
    id ? `/creatives/clients/${id}/brand` : null,
    load,
    { revalidateOnFocus: false }
  );
};

export interface CreativeDesign {
  id: string;
  customerId: string | null;
  prompt: string;
  width: number;
  height: number;
  status: 'working' | 'ready' | 'failed';
  path: string | null;
  mediaId: string | null;
  error: string | null;
  layoutName: string | null;
  // what can be written into it without AI
  texts: DesignText[];
}

export interface DesignText {
  name: string;
  text: string;
}

export interface DesignLayout {
  id: string;
  customerId: string | null;
  name: string;
  width: number;
  height: number;
  path: string;
  canDelete: boolean;
}

// the designs that were kept for a client, and the ones for everyone
export const useDesignLayouts = (customerId?: string) => {
  const load = useLoadCreatives();
  return useSWR<DesignLayout[]>(
    `/creatives/layouts${customerId ? `?customer=${customerId}` : ''}`,
    load,
    { revalidateOnFocus: false }
  );
};

export const useCreativeDesign = (id: string) => {
  const load = useLoadCreatives();
  return useSWR<CreativeDesign>(id ? `/creatives/designs/${id}` : null, load, {
    revalidateOnFocus: false,
    shouldRetryOnError: false,
    refreshInterval: (design) => (design?.status === 'working' ? 2000 : 0),
  });
};

// what this server can make
export const useDesignSetup = () => {
  const load = useLoadCreatives();
  return useSWR<{
    configured: boolean;
    design: boolean;
    picture: boolean;
    name: string | null;
  }>('/creatives/designs/setup', load, { revalidateOnFocus: false });
};

// what a client sees of a creative, without an account
export interface ClientCreative {
  id: string;
  title: string;
  version: number;
  // scheduled = without an answer of the client
  status: 'waiting' | 'approved' | 'changes' | 'scheduled';
  scheduled: boolean;
  canAsk: boolean;
  publishDate: string | null;
  answeredAt: string | null;
  content: string | null;
  media: CreativeMedia[];
  channels: { name: string; picture: string | null; identifier: string }[];
  notes: {
    id: string;
    message: string | null;
    mediaIndex: number | null;
    x: number | null;
    y: number | null;
  }[];
  // what the client asked for on the version before this one
  previousNotes?: { id: string; message: string | null }[];
}

export const useClientPage = (token: string) => {
  const load = useLoadCreatives();
  return useSWR<{
    active: boolean;
    organizationName: string;
    organizationLogo: string | null;
    clientName: string | null;
    creatives: ClientCreative[];
  }>(`/public/creatives-review/${token}`, load, {
    refreshInterval: 60000,
    shouldRetryOnError: false,
  });
};

export const useCreativePeople = () => {
  const load = useLoadCreatives();
  return useSWR<{ people: CreativeTeamMember[] }>('/creatives/people', load, {
    revalidateOnFocus: false,
  });
};

// days without a change until the files of a creative are deleted, 0 = never
export const useCreativesSettings = () => {
  const load = useLoadCreatives();
  return useSWR<{ retentionDays: number }>('/creatives/settings', load, {
    revalidateOnFocus: false,
  });
};

// saves a change, then refreshes the board and the creative in view
export const useCreativeAction = () => {
  const fetch = useFetch();
  const toaster = useToaster();
  const { mutate } = useSWRConfig();
  const t = useT();

  return useCallback(
    async <T = any>(
      method: 'POST' | 'PUT' | 'DELETE',
      path: string,
      body?: object
    ): Promise<T | undefined> => {
      // without a connection there is no response at all
      const response = await fetch(`/creatives${path}`, {
        method,
        ...(body ? { body: JSON.stringify(body) } : {}),
      }).catch((): undefined => undefined);
      if (!response) {
        toaster.show(
          t('creative_save_failed', 'Could not save, please try again'),
          'warning'
        );
        return undefined;
      }
      const refresh = () =>
        mutate(
          (key) =>
            typeof key === 'string' &&
            key.startsWith('/creatives') &&
            // it's gone, its page closes
            (method !== 'DELETE' || key !== `/creatives${path}`)
        );

      if (!response.ok) {
        const { message } = await response.json().catch(() => ({} as any));
        toaster.show(
          response.status === 409
            ? t(
                'creative_newer_version',
                'A newer version just came in. Have a look at it first.'
              )
            : (Array.isArray(message) ? message[0] : message) ||
                t('creative_save_failed', 'Could not save, please try again'),
          'warning'
        );
        if (response.status === 409) {
          refresh();
        }
        return undefined;
      }

      const result = await response.json().catch(() => ({}));
      await refresh();
      return result;
    },
    [fetch, toaster, mutate, t]
  );
};
