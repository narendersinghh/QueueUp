import './global.scss';
import { Metadata } from 'next';
import { cookies } from 'next/headers';
import clsx from 'clsx';
import { brandFonts } from '@gitroom/frontend/fonts/brand.font';
import { bodyThemeClass } from '@gitroom/frontend/components/layout/theme.mode';
import { LogoMark } from '@gitroom/frontend/components/new-layout/logo';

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
        <main className="bg-newBgColor min-h-screen flex items-center justify-center p-[24px] mobile:p-[16px]">
          <div className="w-full max-w-[460px] flex flex-col items-center text-center gap-[8px] px-[24px] py-[40px] bg-newBgColorInner border border-newBorder rounded-[12px] shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
            <LogoMark size={44} className="mb-[8px]" />
            <div className="font-heading text-[40px] leading-none font-[700] tracking-[-0.02em] text-newTextColor">
              404
            </div>
            <h1 className="font-heading text-[18px] font-[600] text-newTextColor">
              Page not found
            </h1>
            <p className="text-[14px] text-textItemBlur max-w-[320px]">
              The page you are looking for does not exist or was moved.
            </p>
            <a
              href="/"
              className="mt-[16px] h-[40px] px-[18px] inline-flex items-center rounded-[8px] bg-btnPrimary text-white text-[14px] font-[600] hover:brightness-[1.15] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-boxFocused"
            >
              Back to QueueUp
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}
