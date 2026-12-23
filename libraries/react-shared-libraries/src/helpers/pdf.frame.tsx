'use client';

import { FC, useEffect, useState } from 'react';
import { clsx } from 'clsx';
import { useT } from '@gitroom/react/translation/get.transation.service.client';

// a small still of a PDF, fills its box
export const PdfTile: FC<{ className?: string }> = ({ className }) => (
  <span
    className={clsx(
      'w-full h-full flex flex-col items-center justify-center gap-[2px] bg-red-500/10 text-red-600 dark:text-red-400 text-[11px] leading-[14px] font-[700]',
      className
    )}
  >
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M13.5 3.5H8a3 3 0 0 0-3 3v11a3 3 0 0 0 3 3h8a3 3 0 0 0 3-3V9l-5.5-5.5ZM13.5 3.5V9H19M9 13h6M9 16.5h4" />
    </svg>
    PDF
  </span>
);

// The pages of a PDF, as high as its box or as className says. iPhones show only
// the first one, and browsers without a PDF viewer (Android) none
export const PdfFrame: FC<{ url: string; className?: string }> = ({
  url,
  className,
}) => {
  const t = useT();
  const [viewer, setViewer] = useState(true);
  useEffect(() => {
    setViewer(navigator.pdfViewerEnabled !== false);
  }, []);
  return (
    <div className={clsx('w-full flex flex-col', className || 'h-full')}>
      {viewer ? (
        <iframe
          src={`${url}#toolbar=0&navpanes=0&view=FitH`}
          title="PDF"
          className="w-full flex-1 min-h-0 border-0 bg-white"
        />
      ) : (
        <PdfTile className="flex-1 min-h-0" />
      )}
      <a
        href={url}
        target="_blank"
        rel="noreferrer"
        className="shrink-0 h-[40px] flex items-center justify-center text-[13px] font-[500] text-newTableTextFocused hover:underline"
      >
        {t('open_pdf', 'Open the PDF')}
      </a>
    </div>
  );
};
