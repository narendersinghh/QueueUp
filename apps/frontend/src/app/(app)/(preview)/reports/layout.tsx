import { Metadata } from 'next';
import { ReactNode } from 'react';
import { Toaster } from '@gitroom/react/toaster/toaster';
import { ToolTip } from '@gitroom/frontend/components/layout/top.tip';

export const metadata: Metadata = {
  title: 'Client report',
  description: '',
};

// A printable page (print / save as PDF from the browser): signed in, but
// without the app's menus
export default async function ReportsLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <div className="min-h-screen w-full">
      <Toaster />
      <ToolTip />
      {children}
    </div>
  );
}
