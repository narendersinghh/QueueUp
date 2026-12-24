'use client';

import React, { FC, useEffect, useRef, useState } from 'react';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { Button } from '@gitroom/react/form/button';
import {
  CANVA_CHANNEL,
  useCanvaAction,
} from '@gitroom/frontend/components/canva/use.canva';

// Canva sends the user back here after the sign-in, in the window that the
// Canva button opened
export const CanvaCallback: FC<{
  code: string;
  state: string;
  error: string;
}> = ({ code, state, error }) => {
  const t = useT();
  const action = useCanvaAction();
  const [connected, setConnected] = useState(false);
  const [problem, setProblem] = useState('');
  // the code works once
  const sent = useRef(false);

  useEffect(() => {
    if (sent.current) {
      return;
    }
    sent.current = true;
    if (error || !code || !state) {
      setProblem(
        error === 'access_denied'
          ? t(
              'canva_access_denied',
              'Canva was not connected, because the access was not allowed.'
            )
          : error === 'invalid_scope'
          ? t(
              'canva_invalid_scope',
              'The Canva app misses a permission. Ask your admin to check the scopes in Settings → Design & media tools.'
            )
          : t('canva_refused', 'Canva refused the connection.')
      );
      return;
    }
    action('POST', '/callback', { code, state })
      .then(() => {
        setConnected(true);
        if (typeof BroadcastChannel !== 'undefined') {
          const channel = new BroadcastChannel(CANVA_CHANNEL);
          channel.postMessage('connected');
          channel.close();
        }
        setTimeout(() => window.close(), 1200);
      })
      .catch((err) => setProblem(err.message));
  }, []);

  return (
    <div className="bg-newBgColor text-newTextColor flex flex-1 min-h-screen w-full items-center justify-center p-[16px]">
      <div className="w-full max-w-[440px] flex flex-col items-center text-center gap-[12px] rounded-[16px] border border-newBorder bg-newBgColorInner p-[28px]">
        <h1 className="font-heading text-[18px] leading-[24px] font-[600]">
          {connected
            ? t('canva_is_connected', 'Canva is connected')
            : problem
            ? t('canva_not_connected', 'Canva is not connected')
            : t('canva_connecting', 'Connecting Canva…')}
        </h1>
        <div
          role={problem ? 'alert' : 'status'}
          className="text-[14px] leading-[21px] text-textItemBlur"
        >
          {connected
            ? t(
                'canva_close_window',
                'You can close this window and go on in QueueUp.'
              )
            : problem || t('canva_one_moment', 'One moment.')}
        </div>
        {!!problem && !!error && (
          <div className="text-[13px] leading-[19px] text-textItemBlur">
            {t(
              'canva_review_hint',
              'If you did allow it: until Canva has reviewed the app of your team, it may only work for the person who made it.'
            )}
          </div>
        )}
        {(connected || !!problem) && (
          <Button secondary={true} onClick={() => window.close()}>
            {t('close_window', 'Close this window')}
          </Button>
        )}
      </div>
    </div>
  );
};
