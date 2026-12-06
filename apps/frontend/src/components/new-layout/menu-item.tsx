'use client';
import { FC, ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import clsx from 'clsx';
import Link from 'next/link';

export const MenuItem: FC<{ label: string; icon: ReactNode; path: string; onClick?: () => void }> = ({
  label,
  icon,
  path,
  onClick,
}) => {
  const currentPath = usePathname();
  const isActive = currentPath.indexOf(path) === 0;

  const className = clsx(
    'group w-full min-w-0 minCustom:h-[54px] custom:h-[44px] minCustom:py-[8px] custom:py-[4px] px-0 minCustom:gap-[4px] custom:gap-[2px] flex flex-col font-[600] items-center justify-center rounded-[14px] transition-colors',
    isActive
      ? 'text-textItemFocused bg-boxFocused dark:shadow-[0_6px_18px_-8px_rgba(245,215,8,0.55)]'
      : 'text-textItemBlur hover:text-newTextColor hover:bg-boxHover'
  );

  const inner = (
    <>
      <div className="custom:scale-90 transition-transform">{icon}</div>
      {/* one line, a long label (a translation) ends with … rather than
          widening the menu, the full name is in the title. shrink-0: the
          truncate overflow would otherwise let flex squash it on short screens */}
      <div className="w-full shrink-0 truncate custom:text-[9px] minCustom:text-[10px] leading-[1.1] text-center">
        {label}
      </div>
    </>
  );

  if (onClick) {
    return (
      <button onClick={onClick} title={label} className={className}>
        {inner}
      </button>
    );
  }

  return (
    <Link
      prefetch={true}
      href={path}
      title={label}
      {...path.indexOf('http') === 0 && { target: '_blank' }}
      className={className}
    >
      {inner}
    </Link>
  );
};
