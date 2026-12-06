import React from 'react';
import { LogoMark } from '@gitroom/frontend/components/new-layout/logo';

export const LogoTextComponent = ({ className = '' }: { className?: string }) => (
  <div className={`flex items-center gap-[10px] select-none ${className}`} aria-label="QueueUp">
    <LogoMark size={36} />
    <span className="font-heading text-[24px] font-[700] tracking-[-0.03em] leading-none">
      Queue<span className="text-brand-blue dark:text-brand-yellow">Up</span>
    </span>
  </div>
);
