'use client';

import React, { FC, useCallback, useMemo, useState } from 'react';
import useSWR from 'swr';
import copy from 'copy-to-clipboard';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { useUser } from '@gitroom/frontend/components/layout/user.context';
import { useToaster } from '@gitroom/react/toaster/toaster';
import { useModals } from '@gitroom/frontend/components/layout/new-modal';
import { Button } from '@gitroom/react/form/button';
import { LoadingComponent } from '@gitroom/frontend/components/layout/loading';

interface ErrorRow {
  id: string;
  message: string;
  body: string;
  platform: string;
  postId: string;
  createdAt: string;
  organization: {
    id: string;
    name: string;
    users: { user: { id: string; email: string; name: string | null } }[];
  };
  post: { id: string; content: string | null };
}

interface ErrorsResponse {
  items: ErrorRow[];
  total: number;
  page: number;
  limit: number;
  hasMore: boolean;
}

const safeParse = (value: string) => {
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
};

const ErrorDetailsModal: FC<{ row: ErrorRow }> = ({ row }) => {
  const modal = useModals();
  const toaster = useToaster();
  const parsedMessage = useMemo(() => safeParse(row.message), [row.message]);
  const parsedBody = useMemo(() => safeParse(row.body), [row.body]);

  const copyAll = useCallback(() => {
    copy(
      JSON.stringify(
        { message: parsedMessage, body: parsedBody, meta: row },
        null,
        2
      )
    );
    toaster.show('Debug code copied to clipboard', 'success');
  }, [parsedMessage, parsedBody, row, toaster]);

  return (
    <div className="rounded-[12px] border border-newBorder bg-newBgColorInner text-newTextColor px-[20px] pb-[20px] relative w-full max-h-[80vh] overflow-auto">
      <div className="sticky top-0 bg-newBgColorInner py-[16px] flex items-center justify-between gap-[12px] z-10 border-b border-newTableBorder mb-[16px]">
        <div className="font-heading text-[16px] font-[600]">Error Details</div>
        <div className="flex gap-[8px] items-center">
          <Button onClick={copyAll}>Copy Debug Code</Button>
          <button
            className="outline-none w-[36px] h-[36px] flex items-center justify-center rounded-[10px] text-textItemBlur hover:text-newTextColor hover:bg-boxHover cursor-pointer"
            type="button"
            onClick={() => modal.closeAll()}
          >
            <svg
              viewBox="0 0 15 15"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              width="16"
              height="16"
            >
              <path
                d="M11.7816 4.03157C12.0062 3.80702 12.0062 3.44295 11.7816 3.2184C11.5571 2.99385 11.193 2.99385 10.9685 3.2184L7.50005 6.68682L4.03164 3.2184C3.80708 2.99385 3.44301 2.99385 3.21846 3.2184C2.99391 3.44295 2.99391 3.80702 3.21846 4.03157L6.68688 7.49999L3.21846 10.9684C2.99391 11.193 2.99391 11.557 3.21846 11.7816C3.44301 12.0061 3.80708 12.0061 4.03164 11.7816L7.50005 8.31316L10.9685 11.7816C11.193 12.0061 11.5571 12.0061 11.7816 11.7816C12.0062 11.557 12.0062 11.193 11.7816 10.9684L8.31322 7.49999L11.7816 4.03157Z"
                fill="currentColor"
                fillRule="evenodd"
                clipRule="evenodd"
              />
            </svg>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 mobile:grid-cols-1 gap-[12px] text-[13px] mb-[16px]">
        <div>
          <div className="text-textItemBlur">Platform</div>
          <div>{row.platform}</div>
        </div>
        <div>
          <div className="text-textItemBlur">Created</div>
          <div>{new Date(row.createdAt).toLocaleString()}</div>
        </div>
        <div>
          <div className="text-textItemBlur">Organization</div>
          <div>
            {row.organization?.name}{' '}
            <span className="text-textItemBlur">({row.organization?.id})</span>
          </div>
        </div>
        <div>
          <div className="text-textItemBlur">Users</div>
          <div className="break-all">
            {row.organization?.users
              ?.map((u) => u.user?.email)
              .filter(Boolean)
              .join(', ') || '—'}
          </div>
        </div>
        <div className="col-span-2 mobile:col-span-1">
          <div className="text-textItemBlur">Post ID</div>
          <div>{row.postId}</div>
        </div>
      </div>

      <div className="text-[12px] uppercase tracking-[0.04em] text-textItemBlur font-[500] mb-[6px]">message</div>
      <pre className="text-[12px] bg-newBgLineColor border border-newTableBorder p-[12px] rounded-[10px] overflow-auto max-h-[40vh] whitespace-pre-wrap break-all">
        {typeof parsedMessage === 'string'
          ? parsedMessage
          : JSON.stringify(parsedMessage, null, 2)}
      </pre>

      <div className="text-[12px] uppercase tracking-[0.04em] text-textItemBlur font-[500] mb-[6px] mt-[16px]">body</div>
      <pre className="text-[12px] bg-newBgLineColor border border-newTableBorder p-[12px] rounded-[10px] overflow-auto max-h-[40vh] whitespace-pre-wrap break-all">
        {typeof parsedBody === 'string'
          ? parsedBody
          : JSON.stringify(parsedBody, null, 2)}
      </pre>
    </div>
  );
};

const usePlatformsList = () => {
  const fetch = useFetch();
  return useSWR<string[]>('/admin/errors/platforms', async (url: string) => {
    const res = await fetch(url);
    if (!res.ok) return [];
    return res.json();
  });
};

const useErrorsList = (params: {
  page: number;
  limit: number;
  platform: string;
  email: string;
  unknownFirst: boolean;
}) => {
  const fetch = useFetch();
  const query = new URLSearchParams({
    page: String(params.page),
    limit: String(params.limit),
    ...(params.platform ? { platform: params.platform } : {}),
    ...(params.email ? { email: params.email } : {}),
    unknownFirst: params.unknownFirst ? 'true' : 'false',
  });
  const key = `/admin/errors?${query.toString()}`;
  return useSWR<ErrorsResponse>(key, async (url: string) => {
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error('Failed to load errors');
    }
    return res.json();
  });
};

export const AdminErrorsComponent: FC = () => {
  const user = useUser();
  const modal = useModals();
  const toaster = useToaster();

  const [page, setPage] = useState(0);
  const [limit, setLimit] = useState(20);
  const [platform, setPlatform] = useState('');
  const [email, setEmail] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [unknownFirst, setUnknownFirst] = useState(true);

  const { data: platforms } = usePlatformsList();
  const { data, isLoading, error } = useErrorsList({
    page,
    limit,
    platform,
    email,
    unknownFirst,
  });

  const onApplyEmail = useCallback(() => {
    setPage(0);
    setEmail(emailInput.trim());
  }, [emailInput]);

  const onClear = useCallback(() => {
    setPage(0);
    setEmail('');
    setEmailInput('');
    setPlatform('');
  }, []);

  const openDetails = useCallback(
    (row: ErrorRow) => {
      modal.openModal({
        closeOnClickOutside: true,
        withCloseButton: false,
        classNames: {
          modal: 'w-[100%] max-w-[1100px] text-textColor',
        },
        children: <ErrorDetailsModal row={row} />,
      });
    },
    [modal]
  );

  const copyRow = useCallback(
    (row: ErrorRow) => {
      copy(
        JSON.stringify(
          { message: safeParse(row.message), body: safeParse(row.body), meta: row },
          null,
          2
        )
      );
      toaster.show('Debug code copied to clipboard', 'success');
    },
    [toaster]
  );

  if (!user?.isSuperAdmin) {
    return (
      <div className="text-[14px] text-textItemBlur">
        You do not have access to this page.
      </div>
    );
  }

  const totalPages = data ? Math.max(1, Math.ceil(data.total / limit)) : 1;
  const card =
    'bg-newBgColorInner border border-newBorder rounded-[12px] shadow-[0_1px_2px_rgba(16,24,40,0.04)]';
  const fieldClass =
    'h-[40px] bg-newBgColorInner border border-newBorder rounded-[10px] px-[12px] text-[14px] text-newTextColor placeholder:text-textItemBlur outline-none transition-shadow focus:border-btnPrimary focus:ring-[3px] focus:ring-brand-blue/15';
  const smallButton =
    'h-[32px] px-[12px] rounded-[8px] text-[13px] font-[500] border border-newBorder bg-btnSimple hover:bg-boxHover transition-colors whitespace-nowrap';
  const columns =
    'grid grid-cols-[170px_110px_200px_minmax(240px,1fr)_140px] gap-[16px]';

  return (
    <div className="flex flex-col gap-[20px] text-newTextColor w-full max-w-[1280px] mx-auto min-w-0">
      <div className="flex items-center justify-between gap-[12px]">
        <div className="font-heading text-[16px] font-[600]">Errors</div>
        <div className="text-[13px] text-textItemBlur tabular-nums">
          {data ? `${data.total} total` : ''}
        </div>
      </div>

      <div className={`${card} flex flex-wrap gap-[12px] items-end p-[16px]`}>
        <label className="flex flex-col gap-[6px] mobile:w-full">
          <span className="text-[13px] font-[500] text-textItemBlur">Platform</span>
          <select
            value={platform}
            onChange={(e) => {
              setPage(0);
              setPlatform(e.target.value);
            }}
            className={`${fieldClass} min-w-[180px]`}
          >
            <option value="">All platforms</option>
            {(platforms || []).map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </label>

        <div className="flex flex-col gap-[6px] mobile:w-full">
          <div className="text-[13px] font-[500] text-textItemBlur">Email contains</div>
          <div className="flex gap-[8px]">
            <input
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') onApplyEmail();
              }}
              placeholder="user@example.com"
              className={`${fieldClass} min-w-[240px] mobile:min-w-0 mobile:flex-1`}
            />
            <Button onClick={onApplyEmail}>Apply</Button>
          </div>
        </div>

        <label className="flex flex-col gap-[6px]">
          <span className="text-[13px] font-[500] text-textItemBlur">Per page</span>
          <select
            value={limit}
            onChange={(e) => {
              setPage(0);
              setLimit(parseInt(e.target.value, 10));
            }}
            className={fieldClass}
          >
            {[10, 20, 50, 100].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>

        <label className="flex items-center gap-[8px] text-[14px] cursor-pointer h-[40px]">
          <input
            type="checkbox"
            checked={unknownFirst}
            onChange={(e) => {
              setPage(0);
              setUnknownFirst(e.target.checked);
            }}
            className="w-[16px] h-[16px] accent-btnPrimary dark:[color-scheme:dark]"
          />
          Unknown Error first
        </label>

        <div className="flex-1" />
        <Button secondary onClick={onClear}>
          Clear filters
        </Button>
      </div>

      {isLoading ? (
        <LoadingComponent />
      ) : error ? (
        <div className={`${card} p-[16px] text-[14px] text-red-600 dark:text-red-400`}>
          Failed to load errors.
        </div>
      ) : !data || data.items.length === 0 ? (
        <div className={`${card} py-[48px] px-[24px] flex flex-col items-center gap-[8px] text-center`}>
          <div className="w-[40px] h-[40px] mb-[8px] rounded-[10px] bg-boxFocused text-textItemFocused flex items-center justify-center">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M20 6L9 17l-5-5" />
            </svg>
          </div>
          <div className="font-heading text-[16px] font-[600]">No errors found.</div>
        </div>
      ) : (
        <div className={`${card} overflow-x-auto`}>
          <div className="min-w-[880px]">
            <div className={`${columns} px-[16px] h-[40px] items-center bg-newTableHeader text-[12px] uppercase tracking-[0.04em] text-textItemBlur border-b border-newTableBorder rounded-t-[12px]`}>
              <div>Created</div>
              <div>Platform</div>
              <div>User / Org</div>
              <div>Message</div>
              <div className="text-end">Actions</div>
            </div>
            {data.items.map((row) => {
              const isUnknown = (row.message || '').includes('Unknown Error');
              const emails =
                row.organization?.users
                  ?.map((u) => u.user?.email)
                  .filter(Boolean)
                  .join(', ') || '—';
              const preview =
                (row.message || '').length > 280
                  ? row.message.slice(0, 280) + '…'
                  : row.message;
              return (
                <div
                  key={row.id}
                  className={`${columns} px-[16px] py-[12px] text-[13px] border-b border-newTableBorder last:border-b-0 items-start hover:bg-boxHover transition-colors`}
                >
                  <div className="text-textItemBlur tabular-nums">
                    {new Date(row.createdAt).toLocaleString()}
                  </div>
                  <div>
                    <span
                      className={
                        isUnknown
                          ? 'inline-flex h-[22px] px-[8px] items-center rounded-full bg-red-500/10 text-red-600 dark:text-red-400 font-[600] capitalize'
                          : 'inline-flex h-[22px] px-[8px] items-center rounded-full bg-newBgLineColor capitalize'
                      }
                    >
                      {row.platform}
                    </span>
                  </div>
                  <div className="[overflow-wrap:anywhere] min-w-0">
                    <div>{emails}</div>
                    <div className="text-textItemBlur text-[12px]">
                      {row.organization?.name}
                    </div>
                  </div>
                  <div className="[overflow-wrap:anywhere] whitespace-pre-wrap font-mono text-[12px] leading-[18px] line-clamp-4 min-w-0">
                    {preview}
                  </div>
                  <div className="flex gap-[6px] justify-end">
                    <button
                      type="button"
                      className={smallButton}
                      onClick={() => openDetails(row)}
                    >
                      View
                    </button>
                    <button
                      type="button"
                      className={smallButton}
                      onClick={() => copyRow(row)}
                    >
                      Copy
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="flex items-center justify-between gap-[12px]">
        <div className="text-[13px] text-textItemBlur tabular-nums">
          Page {page + 1} of {totalPages}
        </div>
        <div className="flex gap-[8px]">
          <Button
            secondary
            disabled={page === 0}
            onClick={() => setPage((p) => Math.max(0, p - 1))}
          >
            Previous
          </Button>
          <Button
            secondary
            disabled={!data?.hasMore}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </Button>
        </div>
      </div>
    </div>
  );
};
