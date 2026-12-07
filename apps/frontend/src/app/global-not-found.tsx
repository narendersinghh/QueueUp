import './global.scss';
import { Metadata } from 'next';
import { cookies } from 'next/headers';
import clsx from 'clsx';
import { brandFonts } from '@gitroom/frontend/fonts/brand.font';
import { bodyThemeClass } from '@gitroom/frontend/components/layout/theme.mode';
import { NotFoundCard } from '@gitroom/frontend/components/layout/not.found.card';

export const metadata: Metadata = {
  title: 'Page not found',
  description: '',
};

// unknown URLs, every route group has its own root layout
export default async function GlobalNotFound() {
  const cookieStore = await cookies();
  return (
    <html lang="en" dir="ltr">
      <head>
        <link rel="icon" href="/favicon.ico" sizes="any" />
      </head>
      <body
        className={clsx(brandFonts, bodyThemeClass(cookieStore.get('mode')?.value), 'text-primary !bg-primary')}
      >
        <NotFoundCard />
      </body>
    </html>
  );
}
