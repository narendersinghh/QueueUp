'use client';

export const LogoMark = ({ size = 44, className = '' }: { size?: number; className?: string }) => (
  <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
    <rect width="48" height="48" rx="12" fill="#101EC5" />
    <rect x="11" y="12.5" width="26" height="5.5" rx="2.75" fill="#F5D708" />
    <rect x="11" y="21.25" width="20" height="5.5" rx="2.75" fill="#FFFFFF" />
    <rect x="11" y="30" width="13" height="5.5" rx="2.75" fill="#FFFFFF" fillOpacity="0.55" />
    <path d="M33.5 31.5l3-3.25 3 3.25" stroke="#F5D708" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);


export const Logo = ({ collapsed }: { collapsed?: boolean }) => (
  <div className="flex items-center gap-[10px] min-w-0" title="QueueUp">
    <LogoMark size={34} className="shrink-0" />
    {!collapsed && (
      <span className="font-heading text-[19px] font-[700] tracking-[-0.02em] truncate">
        Queue<span className="text-btnPrimary dark:text-brand-yellow">Up</span>
      </span>
    )}
  </div>
);
