import { Metadata } from 'next';
import { ReactNode } from 'react';
import { Toaster } from '@gitroom/react/toaster/toaster';
import { ToolTip } from '@gitroom/frontend/components/layout/top.tip';

export const metadata: Metadata = {
  title: 'Review posts',
  description: '',
};

// Opened by the clients of the agency, who have no account: no session, no
// user context (see /p/:id for the preview of a single post)
export default async function ReviewLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <div className="bg-newBgColor min-h-screen w-full text-newTextColor">
      <Toaster />
      <ToolTip />
      {children}
    </div>
  );
}
