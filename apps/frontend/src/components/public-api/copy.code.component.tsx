'use client';

import { FC, useCallback, useState } from 'react';
import copy from 'copy-to-clipboard';
import { useT } from '@gitroom/react/translation/get.transation.service.client';

const smallAction =
  'cursor-pointer h-[32px] px-[12px] rounded-[8px] bg-btnSimple border border-newBorder hover:bg-btnHover text-newTextColor transition-colors text-[13px] font-[500] inline-flex items-center justify-center shrink-0';

export const CopyButton: FC<{ text: string; label?: string }> = ({
  text,
  label,
}) => {
  const t = useT();
  const [copied, setCopied] = useState(false);

  const copyText = useCallback(() => {
    copy(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }, [text]);

  return (
    <button type="button" onClick={copyText} className={smallAction}>
      <span aria-live="polite">
        {copied ? t('copied', 'Copied') : label || t('copy', 'Copy')}
      </span>
    </button>
  );
};

// A text to copy. `secret` is the part that stays hidden until "Show" is used,
// copying always gives the real text.
export const CopyCode: FC<{ text: string; secret?: string }> = ({
  text,
  secret,
}) => {
  const t = useT();
  const [revealed, setRevealed] = useState(false);
  const hasSecret = !!secret && text.includes(secret);

  return (
    <div className="flex flex-col gap-[8px] min-w-0">
      <pre
        tabIndex={0}
        className="bg-newBgColor border border-newBorder rounded-[8px] p-[12px] text-[13px] leading-[1.6] text-newTextColor whitespace-pre-wrap [overflow-wrap:anywhere] max-h-[420px] overflow-y-auto"
      >
        {hasSecret && !revealed
          ? text.split(secret!).join('•'.repeat(16))
          : text}
      </pre>
      <div className="flex flex-wrap gap-[8px]">
        <CopyButton text={text} />
        {hasSecret && (
          <button
            type="button"
            onClick={() => setRevealed(!revealed)}
            className={smallAction}
          >
            {revealed ? t('hide', 'Hide') : t('show_key', 'Show key')}
          </button>
        )}
      </div>
    </div>
  );
};

export const DocsLink: FC<{ page: string; label?: string }> = ({
  page,
  label,
}) => {
  const t = useT();
  return (
    <a
      href={`/docs/${page}`}
      target="_blank"
      rel="noreferrer"
      className={smallAction}
    >
      {label || t('read_the_guide', 'Read the guide')}
    </a>
  );
};
