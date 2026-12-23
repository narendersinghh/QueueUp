'use client';
import { FC, ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import clsx from 'clsx';
import Link from 'next/link';

export const MenuItem: FC<{
  label: string;
  icon: ReactNode;
  path: string;
  onClick?: () => void;
}> = ({ label, icon, path, onClick }) => {
  const currentPath = usePathname();
  const isActive = currentPath.indexOf(path) === 0;

  const className = clsx(
    'group relative flex flex-col items-center justify-center gap-[4px] w-full min-w-0 h-[56px] px-[2px] rounded-[12px] font-[500] transition-colors',
    isActive
      ? 'text-textItemFocused bg-boxFocused'
      : 'text-textItemBlur hover:text-newTextColor hover:bg-boxHover'
  );

  const inner = (
    <>
      {isActive && (
        <span className="absolute -start-[10px] top-[14px] bottom-[14px] w-[3px] rounded-e-[3px] bg-brand-yellow" />
      )}
      <span className="w-[20px] h-[20px] shrink-0 flex items-center justify-center [&>svg]:max-w-[20px] [&>svg]:max-h-[20px]">
        {icon}
      </span>
      {/* one line: a long label ends with … rather than widening the rail */}
      <span className="w-full truncate text-center text-[10.5px] leading-[1.15]">
        {label}
      </span>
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
      aria-current={isActive ? 'page' : undefined}
      title={label}
      {...(path.indexOf('http') === 0 && { target: '_blank' })}
      className={className}
    >
      {inner}
    </Link>
  );
};
