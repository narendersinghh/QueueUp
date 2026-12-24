import { FC } from 'react';
import Link from 'next/link';
import clsx from 'clsx';
import {
  DOCS_PAGES,
  GUIDE_PAGES,
} from '@gitroom/frontend/components/legal/docs/docs.ui';

const groups = [
  { name: 'Use QueueUp', pages: GUIDE_PAGES },
  { name: 'Connect other tools', pages: DOCS_PAGES },
];

const Links: FC<{ page: string }> = ({ page }) => (
  <>
    {groups.map((group) => (
      <div key={group.name} className="flex flex-col gap-[2px]">
        <div className="px-[12px] mb-[4px] text-[13px] font-[600] text-textItemBlur">
          {group.name}
        </div>
        {group.pages.map((p) => (
          <Link
            key={p.key}
            href={`/docs/${p.key}`}
            aria-current={p.key === page ? 'page' : undefined}
            className={clsx(
              'min-h-[36px] mobile:min-h-[44px] px-[12px] rounded-[10px] text-[14px] font-[500] flex items-center transition-colors',
              p.key === page
                ? 'bg-boxFocused text-textItemFocused'
                : 'hover:bg-boxHover'
            )}
          >
            {p.title}
          </Link>
        ))}
      </div>
    ))}
  </>
);

// all guides in a side menu, folded together on phones
export const DocsMenu: FC<{ page: string }> = ({ page }) => (
  <>
    <nav
      aria-label="Documentation"
      className="w-[230px] shrink-0 sticky top-[32px] flex flex-col gap-[20px] mobile:hidden"
    >
      <Links page={page} />
    </nav>
    <details className="hidden mobile:block w-full rounded-[12px] border border-btnBorder bg-newBgColorInner">
      <summary className="min-h-[44px] px-[14px] flex items-center text-[14px] font-[600] cursor-pointer">
        All guides
      </summary>
      <nav
        aria-label="Documentation"
        className="p-[8px] flex flex-col gap-[16px]"
      >
        <Links page={page} />
      </nav>
    </details>
  </>
);
