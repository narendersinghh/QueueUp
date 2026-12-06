'use client';

import { useCallback } from 'react';
import useSWR from 'swr';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';

export const LOG_RETENTION_MIN = 7;
export const LOG_RETENTION_MAX = 365;
export const LOG_RETENTION_PRESETS = [30, 60, 90, 180, 365];

export const ACTIVITY_CATEGORIES = [
  'auth',
  'post',
  'channel',
  'team',
  'settings',
  'media',
  'billing',
  'api',
] as const;

export const ERROR_SOURCES = [
  'frontend',
  'backend',
  'worker',
  'integration',
  'database',
] as const;

export type ActivityCategory = (typeof ACTIVITY_CATEGORIES)[number] | 'other';
export type ErrorSource = (typeof ERROR_SOURCES)[number];
export type ErrorStatus = 'open' | 'resolved' | 'all';
export type ErrorBulkAction = 'resolve' | 'reopen' | 'delete';

export interface LogSettings {
  activityRetentionDays: number;
  errorRetentionDays: number;
}

export interface ActivityItem {
  id: string;
  createdAt: string;
  user: { id: string; name: string; email: string; picture?: string } | null;
  category: ActivityCategory;
  action: string;
  summary: string;
  method?: string;
  path?: string;
  statusCode?: number;
  entityType?: string;
  entityId?: string;
  ip?: string;
  userAgent?: string;
}

export interface ActivityResponse {
  items: ActivityItem[];
  total: number;
  page: number;
  pageSize: number;
  users: { id: string; name: string; email: string }[];
}

export interface ActivityFilters {
  page: number;
  pageSize: number;
  userId: string;
  category: string;
  q: string;
  from: string;
  to: string;
}

export interface ErrorItem {
  id: string;
  source: ErrorSource;
  level: 'error' | 'warning';
  message: string;
  stack?: string;
  url?: string;
  method?: string;
  statusCode?: number;
  platform?: string;
  fingerprint: string;
  count: number;
  firstSeen: string;
  lastSeen: string;
  resolved: boolean;
  resolvedAt?: string;
  resolvedBy?: { id: string; name: string } | null;
  user?: { id: string; name: string; email: string } | null;
  organization?: { id: string; name: string } | null;
  extra?: Record<string, any>;
}

export interface ErrorResponse {
  items: ErrorItem[];
  total: number;
  page: number;
  pageSize: number;
  counts: {
    open: number;
    resolved: number;
    bySource: Record<string, number>;
  };
}

export interface ErrorFilters {
  status: ErrorStatus;
  source: string;
  level: string;
  q: string;
  page: number;
  pageSize: number;
  scope: 'org' | 'all';
}

// keeps the status, so the page can tell "only admins" (403) from a failure
export class LogsFetchError extends Error {
  constructor(public status: number) {
    super(`Logs request failed (${status})`);
  }
}

// the filters as a query string, empty values left out
export const logsQuery = (params: Record<string, string | number | undefined>) => {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== '') {
      query.set(key, String(value));
    }
  });
  return query.toString();
};

const swrOptions = {
  keepPreviousData: true,
  revalidateOnFocus: false,
  // a 403 won't change by asking again
  shouldRetryOnError: false,
};

export const useLogSettings = () => {
  const fetch = useFetch();
  const load = useCallback(async () => {
    const res = await fetch('/logs/settings');
    if (!res.ok) {
      throw new LogsFetchError(res.status);
    }
    return res.json();
  }, []);

  return useSWR<LogSettings, LogsFetchError>('logs-settings', load, swrOptions);
};

export const useActivityLog = (filters: ActivityFilters) => {
  const fetch = useFetch();
  const path = `/logs/activity?${logsQuery({ ...filters })}`;
  const load = useCallback(async () => {
    const res = await fetch(path);
    if (!res.ok) {
      throw new LogsFetchError(res.status);
    }
    return res.json();
  }, [path]);

  return useSWR<ActivityResponse, LogsFetchError>(path, load, swrOptions);
};

export const useErrorLog = (filters: ErrorFilters) => {
  const fetch = useFetch();
  const path = `/logs/errors?${logsQuery({ ...filters })}`;
  const load = useCallback(async () => {
    const res = await fetch(path);
    if (!res.ok) {
      throw new LogsFetchError(res.status);
    }
    return res.json();
  }, [path]);

  return useSWR<ErrorResponse, LogsFetchError>(path, load, swrOptions);
};

// The exports are authenticated like every other request (cookie or auth
// header), so a plain link would not carry the auth: fetch them and save the
// blob, with the name the backend gives the attachment
export const useDownloadLog = () => {
  const fetch = useFetch();
  return useCallback(async (path: string, fallbackName: string) => {
    const res = await fetch(path, {
      headers: { Accept: 'text/plain' },
    });
    if (!res.ok) {
      throw new LogsFetchError(res.status);
    }
    const name =
      res.headers
        .get('content-disposition')
        ?.match(/filename\*?=(?:UTF-8'')?"?([^";]+)"?/i)?.[1] || fallbackName;
    const url = URL.createObjectURL(await res.blob());
    const link = document.createElement('a');
    link.href = url;
    link.download = decodeURIComponent(name);
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, []);
};
