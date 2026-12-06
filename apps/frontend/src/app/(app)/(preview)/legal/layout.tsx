import { ReactNode } from 'react';

export default async function LegalLayout({ children }: { children: ReactNode }) {
  return <div className="bg-newBgColor min-h-screen text-newTextColor">{children}</div>;
}
