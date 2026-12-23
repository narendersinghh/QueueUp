'use client';
import * as Sentry from '@sentry/nextjs';
import { useEffect } from 'react';
import { LogoMark } from '@gitroom/frontend/components/new-layout/logo';
import { reportError } from '@gitroom/frontend/components/logs/error.reporter';

export default function GlobalError({
  error,
}: {
  error: Error & { digest?: string };
}) {
  useEffect(() => {
    // The variables context is not mounted here (this replaces the root
    // layout), so don't gate on its DSN. Without a client this is a no-op, and
    // beforeSend already opens the report dialog for captured exceptions
    Sentry.captureException(error);
    // and to the Error Logs of the app
    reportError(error, {
      boundary: 'global-error',
      ...(error.digest ? { digest: error.digest } : {}),
    });
  }, [error]);
  return (
    <html lang="en">
      {/* the styles of the app may be what failed, so it brings its own */}
      <body
        style={{
          margin: 0,
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#f3f4f9',
          color: '#161925',
          fontFamily: 'Inter, system-ui, sans-serif',
        }}
      >
        <title>QueueUp</title>
        <main style={{ maxWidth: 420, padding: 24, textAlign: 'center' }}>
          <LogoMark size={44} />
          <h1 style={{ fontSize: 20, margin: '16px 0 8px' }}>
            Something went wrong
          </h1>
          <p style={{ fontSize: 14, lineHeight: 1.5, margin: '0 0 24px' }}>
            The error was reported. Reload the page to go on. If it comes back,
            open Home.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            style={{
              height: 40,
              padding: '0 18px',
              border: 0,
              borderRadius: 10,
              background: '#101ec5',
              color: '#ffffff',
              fontSize: 14,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Reload
          </button>
          <a
            href="/"
            style={{ marginInlineStart: 16, fontSize: 14, color: '#101ec5' }}
          >
            Home
          </a>
        </main>
      </body>
    </html>
  );
}
