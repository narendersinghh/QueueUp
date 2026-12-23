import { internalFetch } from '@gitroom/helpers/utils/internal.fetch';
export const dynamic = 'force-dynamic';
import { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import clsx from 'clsx';
import {
  DataDeletionTemplate,
  LEGAL_PAGES,
  LegalCustomText,
  LegalPageKey,
  LegalPages,
  PrivacyTemplate,
  TermsTemplate,
} from '@gitroom/frontend/components/legal/legal.templates';

const loadPages = async (): Promise<LegalPages> => {
  try {
    const res = await internalFetch('/public/legal');
    return res.ok ? await res.json() : { companyName: '', contactEmail: '' };
  } catch {
    return { companyName: '', contactEmail: '' };
  }
};

const appUrl = () => process.env.FRONTEND_URL || process.env.MAIN_URL || '';
const companyOf = (s: LegalPages) => s.companyName || new URL(appUrl() || 'https://localhost').host;

export async function generateMetadata(props: { params: Promise<{ page: string }> }): Promise<Metadata> {
  const { page } = await props.params;
  const item = LEGAL_PAGES.find((p) => p.key === page);
  const s = await loadPages();
  return { title: item ? `${item.title} · ${companyOf(s)}` : 'Not found', description: '' };
}

export default async function LegalPage(props: { params: Promise<{ page: string }> }) {
  const { page } = await props.params;
  const item = LEGAL_PAGES.find((p) => p.key === page);
  if (!item) notFound();
  const s = await loadPages();
  const company = companyOf(s);
  const url = appUrl();
  const custom = s[item.field];
  const Template = { privacy: PrivacyTemplate, terms: TermsTemplate, 'data-deletion': DataDeletionTemplate }[page as LegalPageKey];
  const effective = s.effectiveDate
    ? new Date(s.effectiveDate + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
    : '';
  return (
    <div className="mx-auto w-full max-w-[860px] px-[20px] py-[32px] mobile:py-[16px]">
      <nav aria-label="Legal" className="flex flex-wrap gap-[8px] mb-[24px]">
        {LEGAL_PAGES.map((p) => (
          <Link
            key={p.key}
            href={`/legal/${p.key}`}
            aria-current={p.key === page ? 'page' : undefined}
            className={clsx(
              'h-[36px] px-[14px] rounded-[10px] text-[14px] font-[600] flex items-center',
              p.key === page ? 'border border-btnPrimary dark:border-newTableTextFocused bg-boxFocused text-textItemFocused' : 'border border-btnBorder bg-btnSimple hover:bg-btnHover text-textItemBlur hover:text-newTextColor'
            )}
          >
            {p.title}
          </Link>
        ))}
      </nav>
      <article className="bg-newBgColorInner rounded-[16px] p-[32px] mobile:p-[20px] text-[15px]">
        <h1 className="font-heading text-[32px] mobile:text-[26px] font-[700]">{item.title}</h1>
        <div className="text-textItemBlur text-[14px] mt-[4px] mb-[20px]">
          {company}
          {effective ? ` · Effective ${effective}` : ''}
        </div>
        {custom ? <LegalCustomText text={custom} /> : <Template s={s} company={company} appUrl={url} />}
      </article>
    </div>
  );
}
