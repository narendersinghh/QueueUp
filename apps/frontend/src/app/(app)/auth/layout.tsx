import { getT } from '@gitroom/react/translation/get.translation.service.backend';

export const dynamic = 'force-dynamic';
import { ReactNode } from 'react';
import loadDynamic from 'next/dynamic';
import { AttributionComponent } from '@gitroom/frontend/components/auth/attribution.component';
import { LogoTextComponent } from '@gitroom/frontend/components/ui/logo-text.component';
import { MantineWrapper } from '@gitroom/react/helpers/mantine.wrapper';
import { Toaster } from '@gitroom/react/toaster/toaster';
const ReturnUrlComponent = loadDynamic(() => import('./return.url.component'));

const features = [
  ['auth_feature_calendar', 'One calendar for every client and channel'],
  ['auth_feature_invite', 'Clients connect their own accounts with a link'],
  ['auth_feature_hashtags', 'Saved hashtag groups, location and people tags'],
  ['auth_feature_team', 'Team roles, previews and comments before publishing'],
];

export default async function AuthLayout({ children }: { children: ReactNode }) {
  const t = await getT();
  return (
    <MantineWrapper>
      <Toaster />
      <div className="dark bg-[#050506] flex flex-1 p-[12px] gap-[12px] min-h-screen w-screen text-white">
        <ReturnUrlComponent />
        <AttributionComponent />
        <div className="flex flex-col py-[40px] px-[20px] flex-1 lg:w-[560px] lg:flex-none rounded-[20px] bg-[#111114] border border-[#232328]">
          <div className="w-full max-w-[420px] mx-auto justify-center gap-[28px] h-full flex flex-col">
            <LogoTextComponent />
            <div className="flex">{children}</div>
          </div>
        </div>
        <div className="relative flex-1 hidden lg:flex flex-col justify-between overflow-hidden rounded-[20px] bg-brand-blue p-[56px]">
          <div className="pointer-events-none absolute -top-[120px] -end-[120px] w-[420px] h-[420px] rounded-full bg-brand-yellow opacity-[0.18] blur-[90px]" />
          <div className="pointer-events-none absolute -bottom-[160px] -start-[80px] w-[480px] h-[480px] rounded-full bg-black opacity-[0.35] blur-[100px]" />
          <div className="relative flex flex-col gap-[14px] self-start">
            {[100, 76, 52].map((w, i) => (
              <div key={w} className={i === 0 ? 'h-[14px] rounded-full bg-brand-yellow' : 'h-[14px] rounded-full bg-white'} style={{ width: w * 2, opacity: i === 2 ? 0.5 : 1 }} />
            ))}
          </div>
          <div className="relative max-w-[560px]">
            <h2 className="font-heading text-[52px] leading-[1.02] font-[700] tracking-[-0.035em]">
              {t('auth_headline_1', "Every client's social,")}{' '}
              <span className="text-brand-yellow">{t('auth_headline_2', 'queued up.')}</span>
            </h2>
            <p className="mt-[18px] text-[17px] leading-[1.55] text-white/80 max-w-[480px]">
              {t('auth_subline', 'Plan, schedule and publish to Facebook, Instagram, YouTube, LinkedIn, X and more, from one place built for agencies.')}
            </p>
            <ul className="mt-[32px] flex flex-col gap-[14px]">
              {features.map(([key, text]) => (
                <li key={key} className="flex items-center gap-[12px] text-[15px]">
                  <span className="flex items-center justify-center w-[22px] h-[22px] rounded-full bg-brand-yellow text-black shrink-0">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l5 5L20 7" /></svg>
                  </span>
                  {t(key, text)}
                </li>
              ))}
            </ul>
          </div>
          <div className="relative text-[13px] text-white/60 flex flex-wrap gap-x-[16px] gap-y-[4px]">
            <span>{t('auth_footer', 'QueueUp, open-source social scheduling')}</span>
            <a href="/legal/privacy" className="hover:text-white underline">{t('privacy_policy', 'Privacy Policy')}</a>
            <a href="/legal/terms" className="hover:text-white underline">{t('terms_of_service', 'Terms of Service')}</a>
          </div>
        </div>
      </div>
    </MantineWrapper>
  );
}
