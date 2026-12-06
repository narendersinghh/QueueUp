'use client';

import { FC, useEffect } from 'react';
import { customFetch } from '@gitroom/helpers/utils/custom.fetch.func';
import { useVariables } from '@gitroom/react/helpers/variable.context';

// Sends the errors people hit in the browser to the Error Logs.
//
// It doesn't use useFetch: its afterRequest sends a 401 to the login page and
// opens dialogs on 402/406, a report must never do that. It tries the
// authenticated route, and once that is refused (signed out, auth pages) it
// uses the public one, which takes the organization from the cookie.

interface ClientErrorReport {
  message: string;
  stack?: string;
  url?: string;
  componentStack?: string;
  level?: 'error' | 'warning';
  source?: 'frontend';
  extra?: Record<string, any>;
}

const DEDUPE_MS = 60_000;
const MAX_PER_MINUTE = 20;
const MAX_MESSAGE = 2000;
const MAX_STACK = 20000;

const IGNORED_MESSAGES = [
  /ResizeObserver loop/i,
  /^Script error\.?$/i,
  /AbortError/i,
  /The (user|operation) (aborted|was aborted)/i,
  /signal is aborted/i,
  /The play\(\) request was interrupted/i,
];

const EXTENSION_URL =
  /(chrome|moz|safari(-web)?|ms-browser)-extension:\/\/|webkit-masked-url:/i;

let send: ((report: ClientErrorReport) => Promise<void>) | null = null;
const lastSent = new Map<string, number>();
let sentTimes: number[] = [];

const shouldSend = (report: ClientErrorReport) => {
  if (!report.message || IGNORED_MESSAGES.some((p) => p.test(report.message))) {
    return false;
  }
  if (EXTENSION_URL.test(report.stack || '')) {
    return false;
  }
  const now = Date.now();
  // the same message once a minute
  const key = report.message;
  if (now - (lastSent.get(key) || 0) < DEDUPE_MS) {
    return false;
  }
  // and not more than 20 a minute in all
  sentTimes = sentTimes.filter((time) => now - time < 60_000);
  if (sentTimes.length >= MAX_PER_MINUTE) {
    return false;
  }
  lastSent.set(key, now);
  sentTimes.push(now);
  if (lastSent.size > 200) {
    lastSent.forEach((time, message) => {
      if (now - time >= DEDUPE_MS) {
        lastSent.delete(message);
      }
    });
  }
  return true;
};

const toReport = (
  error: unknown,
  extra?: Record<string, any>
): ClientErrorReport => {
  const err =
    error instanceof Error
      ? error
      : typeof error === 'object' && error && 'message' in error
      ? (error as Error)
      : null;
  const message = err
    ? `${err.name && err.name !== 'Error' ? `${err.name}: ` : ''}${
        err.message || ''
      }`
    : typeof error === 'string'
    ? error
    : (() => {
        try {
          return JSON.stringify(error);
        } catch {
          return String(error);
        }
      })();
  const { componentStack, ...rest } = extra || {};
  return {
    message: (message || 'Unknown error').slice(0, MAX_MESSAGE),
    stack: err?.stack?.slice(0, MAX_STACK),
    url: typeof window !== 'undefined' ? window.location.href : undefined,
    ...(typeof componentStack === 'string'
      ? { componentStack: componentStack.slice(0, MAX_STACK) }
      : {}),
    level: 'error',
    source: 'frontend',
    ...(Object.keys(rest).length ? { extra: rest } : {}),
  };
};

const isAbort = (error: unknown) =>
  !!error &&
  typeof error === 'object' &&
  (error as Error).name === 'AbortError';

// For error boundaries and catch blocks: reportError(error, { componentStack })
export const reportError = (error: unknown, extra?: Record<string, any>) => {
  try {
    if (isAbort(error)) {
      return;
    }
    const report = toReport(error, extra);
    if (!shouldSend(report)) {
      return;
    }
    if (send) {
      send(report).catch(() => {});
      return;
    }
    // nothing mounted the reporter (the global error page replaces the root
    // layout): the public route, if the backend url is known at build time
    const backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL;
    if (backendUrl) {
      fetch(`${backendUrl}/public/logs/client-error`, {
        method: 'POST',
        credentials: 'include',
        keepalive: true,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(report),
      }).catch(() => {});
    }
  } catch (err) {
    // reporting must never throw
  }
};

export const ErrorReporter: FC = () => {
  const { backendUrl, isSecured } = useVariables();

  useEffect(() => {
    if (!backendUrl) {
      return;
    }
    const request = customFetch({ baseUrl: backendUrl }, undefined, undefined, isSecured);
    let usePublic = false;

    send = async (report) => {
      const body = JSON.stringify(report);
      if (!usePublic) {
        const res = await request('/logs/errors/client', {
          method: 'POST',
          body,
          keepalive: true,
        });
        if (res.ok) {
          return;
        }
        if (res.status !== 401 && res.status !== 403) {
          return;
        }
        usePublic = true;
      }
      await request('/public/logs/client-error', {
        method: 'POST',
        body,
        keepalive: true,
      });
    };

    const onError = (event: ErrorEvent) => {
      // a resource that failed to load (img, script) has no message
      if (!event.message && !event.error) {
        return;
      }
      if (EXTENSION_URL.test(event.filename || '')) {
        return;
      }
      // "Script error." without details comes from another origin
      if (!event.error && /^Script error\.?$/i.test(event.message)) {
        return;
      }
      reportError(event.error || event.message, {
        ...(event.filename
          ? {
              file: `${event.filename}:${event.lineno}:${event.colno}`,
            }
          : {}),
      });
    };

    const onRejection = (event: PromiseRejectionEvent) => {
      reportError(event.reason, { type: 'unhandledrejection' });
    };

    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onRejection);
    return () => {
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onRejection);
      // `send` stays: the global error page replaces the layout this lives
      // in and still reports with it
    };
  }, [backendUrl, isSecured]);

  return null;
};
