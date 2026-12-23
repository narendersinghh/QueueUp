import { internalFetch } from '@gitroom/helpers/utils/internal.fetch';
export const dynamic = 'force-dynamic';
import { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import clsx from 'clsx';
import { LegalPages } from '@gitroom/frontend/components/legal/legal.templates';
import {
  DOCS_PAGES,
  DocsServer,
} from '@gitroom/frontend/components/legal/docs/docs.ui';
import { StartDocs } from '@gitroom/frontend/components/legal/docs/start.docs';
import { AssistantDocs } from '@gitroom/frontend/components/legal/docs/assistant.docs';
import { ApiDocs } from '@gitroom/frontend/components/legal/docs/api.docs';
import { AutomationsDocs } from '@gitroom/frontend/components/legal/docs/automations.docs';
import { WebhooksDocs } from '@gitroom/frontend/components/legal/docs/webhooks.docs';
import { OAuthDocs } from '@gitroom/frontend/components/legal/docs/oauth.docs';

// only the public details of Settings > Legal pages, the guides work without them
const loadNotes = async (): Promise<string> => {
  try {
    const res = await internalFetch('/public/legal');
    return res.ok ? ((await res.json()) as LegalPages).docsNotes || '' : '';
  } catch {
    return '';
  }
};

const docsServer = (): DocsServer => {
  const backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL || '';
  return {
    appUrl: process.env.FRONTEND_URL || '',
    backendUrl,
    mcpBase: process.env.MCP_URL || backendUrl,
    apiUrl: `${backendUrl}/public/v1`,
    // same default as the ThrottlerModule of the backend
    postsPerHour: process.env.API_LIMIT ? Number(process.env.API_LIMIT) : 90,
  };
};

export async function generateMetadata(props: { params: Promise<{ page: string }> }): Promise<Metadata> {
  const { page } = await props.params;
  const item = DOCS_PAGES.find((p) => p.key === page);
  return {
    title: item ? `${item.title} · QueueUp documentation` : 'Not found',
    description: item?.description || '',
  };
}

export default async function DocsPage(props: { params: Promise<{ page: string }> }) {
  const { page } = await props.params;
  const item = DOCS_PAGES.find((p) => p.key === page);
  if (!item) notFound();
  const server = docsServer();
  const content = {
    start: async () => <StartDocs server={server} notes={await loadNotes()} />,
    'ai-assistants': async () => <AssistantDocs server={server} />,
    api: async () => <ApiDocs server={server} />,
    automations: async () => <AutomationsDocs server={server} />,
    webhooks: async () => <WebhooksDocs />,
    oauth: async () => <OAuthDocs server={server} />,
  }[item.key];
  return (
    <div className="mx-auto w-full max-w-[860px] px-[20px] mobile:px-[12px] py-[32px] mobile:py-[16px]">
      <nav aria-label="Documentation" className="flex flex-wrap gap-[8px] mb-[24px]">
        {DOCS_PAGES.map((p) => (
          <Link
            key={p.key}
            href={`/docs/${p.key}`}
            aria-current={p.key === page ? 'page' : undefined}
            className={clsx(
              'min-h-[36px] px-[14px] rounded-[10px] text-[14px] font-[600] flex items-center',
              p.key === page ? 'border border-btnPrimary dark:border-newTableTextFocused bg-boxFocused text-textItemFocused' : 'border border-btnBorder bg-btnSimple hover:bg-btnHover text-textItemBlur hover:text-newTextColor'
            )}
          >
            {p.title}
          </Link>
        ))}
      </nav>
      <article className="bg-newBgColorInner rounded-[16px] p-[32px] mobile:p-[16px] text-[15px] min-w-0">
        <h1 className="font-heading text-[32px] mobile:text-[26px] font-[700]">{item.title}</h1>
        <div className="text-textItemBlur text-[14px] mt-[4px] mb-[20px]">{item.description}</div>
        {await content()}
      </article>
    </div>
  );
}
