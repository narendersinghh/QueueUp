import { ReactNode } from 'react';

export default async function DocsLayout({ children }: { children: ReactNode }) {
  return <div className="bg-newBgColor min-h-screen text-newTextColor">{children}</div>;
}
