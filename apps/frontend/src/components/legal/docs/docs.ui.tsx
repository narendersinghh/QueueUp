import { FC, ReactNode } from 'react';
import clsx from 'clsx';
import { HELP_GUIDES } from '@gitroom/frontend/components/help/help.guides';
import { CopyCode } from '@gitroom/frontend/components/public-api/copy.code.component';

export type DocsPageKey =
  | 'start'
  | 'ai-assistants'
  | 'api'
  | 'automations'
  | 'webhooks'
  | 'oauth';

export const DOCS_PAGES: {
  key: DocsPageKey;
  title: string;
  description: string;
}[] = [
  {
    key: 'start',
    title: 'Connect other tools',
    description: 'What QueueUp can connect to, and which way you need.',
  },
  {
    key: 'ai-assistants',
    title: 'Connect an AI assistant',
    description: 'Claude, ChatGPT, Cursor and others, step by step.',
  },
  {
    key: 'api',
    title: 'API',
    description: 'For programs: every address, field and error, with examples.',
  },
  {
    key: 'automations',
    title: 'Automations (n8n, Make, Zapier)',
    description: 'Create posts from the automation tool you already use.',
  },
  {
    key: 'webhooks',
    title: 'Webhooks',
    description: 'Get a message in another tool when a post is published.',
  },
  {
    key: 'oauth',
    title: 'OAuth apps',
    description: 'For developers who build a product for other QueueUp users.',
  },
];

// How to use the app: the same texts as the help panel
export const GUIDE_PAGES = HELP_GUIDES.map(({ key, title, summary }) => ({
  key,
  title,
  description: summary,
}));

// The addresses of this server, filled in on every documentation page
export interface DocsServer {
  appUrl: string;
  backendUrl: string;
  mcpBase: string;
  apiUrl: string;
  postsPerHour: number;
}

export const H3: FC<{ children: ReactNode }> = ({ children }) => (
  <h3 className="font-heading text-[16px] font-[700] mt-[20px] mb-[6px]">
    {children}
  </h3>
);

export const OL: FC<{ children: ReactNode }> = ({ children }) => (
  <ol className="list-decimal ps-[22px] mb-[12px] leading-[1.7] flex flex-col gap-[6px]">
    {children}
  </ol>
);

export const A: FC<{ href: string; children: ReactNode }> = ({
  href,
  children,
}) => (
  <a className="underline underline-offset-2" href={href}>
    {children}
  </a>
);

export const Code: FC<{ children: ReactNode }> = ({ children }) => (
  <code className="text-[0.9em] bg-newBgLineColor rounded-[4px] px-[5px] py-[1px] [overflow-wrap:anywhere]">
    {children}
  </code>
);

export const Block: FC<{ children: string }> = ({ children }) => (
  <div className="mb-[16px]">
    <CopyCode text={children} />
  </div>
);

export const Note: FC<{ children: ReactNode }> = ({ children }) => (
  <div className="mb-[16px] rounded-[10px] border border-newBorder bg-newBgColor px-[16px] py-[12px] leading-[1.6]">
    {children}
  </div>
);

export const Table: FC<{ head: string[]; rows: ReactNode[][] }> = ({
  head,
  rows,
}) => (
  <div tabIndex={0} className="mb-[16px] overflow-x-auto rounded-[10px] border border-newBorder">
    <table className="w-full text-start text-[14px] leading-[1.5]">
      <thead className="bg-newTableHeader">
        <tr>
          {head.map((cell) => (
            <th key={cell} className="text-start font-[600] px-[12px] py-[8px]">
              {cell}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, i) => (
          <tr key={i} className="border-t border-newTableBorder align-top">
            {row.map((cell, j) => (
              <td
                key={j}
                className={clsx(
                  'px-[12px] py-[8px]',
                  j === row.length - 1 && 'min-w-[180px]'
                )}
              >
                {cell}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);
