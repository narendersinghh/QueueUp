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

// a few posts waiting in the queue, drawn on the brand panel
const queue = [
  { time: '09:30', channel: 'instagram', text: 'Meet Bruno, ready for adoption', status: 'scheduled' },
  { time: '11:00', channel: 'linkedin', text: '5 lessons from running social for 9 brands', status: 'scheduled' },
  { time: '14:15', channel: 'facebook', text: 'Rooftop solar in 30 days', status: 'draft' },
  { time: '18:00', channel: 'x', text: 'Weekend offer: free website audit', status: 'scheduled' },
];

export default async function AuthLayout({ children }: { children: ReactNode }) {
  const t = await getT();
  return (
    <MantineWrapper>
      <Toaster />
      <div className="bg-newBgColorInner text-newTextColor flex min-h-screen w-full">
        <ReturnUrlComponent />
        <AttributionComponent />
        <div className="flex flex-col flex-1 min-w-0 lg:flex-none lg:w-[540px] px-[40px] py-[32px] mobile:px-[20px] mobile:py-[24px]">
          <LogoTextComponent className="[&>span]:text-[21px] [&>svg]:w-[32px] [&>svg]:h-[32px]" />
          <div className="flex-1 flex items-center py-[40px] mobile:py-[32px]">
            <div className="w-full max-w-[400px] mx-auto flex">{children}</div>
          </div>
          <div className="text-[13px] text-textItemBlur flex flex-wrap gap-x-[16px] gap-y-[4px]">
            <span>{t('auth_footer', 'QueueUp, open-source social scheduling')}</span>
            <a href="/legal/privacy" className="hover:text-newTextColor underline underline-offset-2">
              {t('privacy_policy', 'Privacy Policy')}
            </a>
            <a href="/legal/terms" className="hover:text-newTextColor underline underline-offset-2">
              {t('terms_of_service', 'Terms of Service')}
            </a>
          </div>
        </div>
        <div className="relative hidden lg:flex flex-1 min-w-0 m-[12px] ms-0 rounded-[20px] bg-[#0a0a0f] bg-[radial-gradient(ellipse_720px_520px_at_0_0,rgb(16_30_197/0.42),rgb(16_30_197/0.23)_30%,rgb(16_30_197/0.07)_62%,rgb(16_30_197/0))] text-white overflow-hidden">
          <div className="relative flex flex-col justify-center gap-[40px] w-full max-w-[620px] mx-auto px-[56px] py-[48px]">
            <div>
              <h2 className="font-heading text-[40px] leading-[1.08] font-[700]">
                {t('auth_headline_1', "Every client's social,")}{' '}
                <span className="block text-brand-yellow">{t('auth_headline_2', 'queued up.')}</span>
              </h2>
              <p className="mt-[14px] text-[16px] leading-[1.55] text-white/70 max-w-[480px]">
                {t('auth_subline', 'Plan, schedule and publish to Facebook, Instagram, YouTube, LinkedIn, X and more, from one place built for agencies.')}
              </p>
            </div>

            <div className="rounded-[16px] bg-white/[0.04] border border-white/10 p-[8px] shadow-[0_24px_48px_-16px_rgba(0,0,0,0.5)]" aria-hidden="true">
              <div className="flex items-center justify-between px-[12px] pt-[8px] pb-[10px] text-[12px] text-white/55">
                <span className="font-[600] uppercase tracking-[0.06em]">{t('auth_up_next', 'Up next')}</span>
                <span>{t('today', 'Today')}</span>
              </div>
              <div className="flex flex-col gap-[2px]">
                {queue.map((post, index) => (
                  <div
                    key={post.time}
                    className={
                      index === 0
                        ? 'flex items-center gap-[12px] h-[52px] px-[12px] rounded-[10px] bg-white/[0.07]'
                        : 'flex items-center gap-[12px] h-[52px] px-[12px] rounded-[10px]'
                    }
                  >
                    <span className="w-[44px] text-[13px] tabular-nums text-white/60">{post.time}</span>
                    <img
                      src={`/icons/platforms/${post.channel}.png`}
                      alt=""
                      width={26}
                      height={26}
                      className="w-[26px] h-[26px] rounded-[7px] shrink-0"
                    />
                    <span className="flex-1 min-w-0 truncate text-[14px] text-white/90">{post.text}</span>
                    <span
                      className={
                        post.status === 'draft'
                          ? 'h-[22px] px-[8px] rounded-full text-[12px] font-[500] flex items-center bg-white/10 text-white/70'
                          : 'h-[22px] px-[8px] rounded-full text-[12px] font-[500] flex items-center gap-[6px] bg-brand-blue/40 text-[#c7ccff]'
                      }
                    >
                      {post.status !== 'draft' && <span className="w-[6px] h-[6px] rounded-full bg-brand-yellow" />}
                      {post.status === 'draft' ? t('draft', 'Draft') : t('scheduled', 'Scheduled')}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <ul className="grid grid-cols-2 gap-x-[24px] gap-y-[14px]">
              {features.map(([key, text]) => (
                <li key={key} className="flex items-start gap-[10px] text-[14px] leading-[20px] text-white/80">
                  <span className="mt-[2px] flex items-center justify-center w-[16px] h-[16px] rounded-full bg-white/10 text-brand-yellow shrink-0">
                    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l5 5L20 7" /></svg>
                  </span>
                  {t(key, text)}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </MantineWrapper>
  );
}
