'use client';

import React, {
  FC,
  ReactNode,
  useCallback,
  useEffect,
  useState,
} from 'react';
import { Logo } from '@gitroom/frontend/components/new-layout/logo';
import { brandFonts } from '@gitroom/frontend/fonts/brand.font';
const ModeComponent = dynamic(
  () => import('@gitroom/frontend/components/layout/mode.component'),
  {
    ssr: false,
  }
);

import clsx from 'clsx';
import dynamic from 'next/dynamic';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { useVariables } from '@gitroom/react/helpers/variable.context';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import useSWR from 'swr';
import { CheckPayment } from '@gitroom/frontend/components/layout/check.payment';
import { ToolTip } from '@gitroom/frontend/components/layout/top.tip';
// listeners for the media library and the media settings, opened from the
// post editor: their code (with the uploader) loads after the page
const ShowMediaBoxModal = dynamic(
  () =>
    import('@gitroom/frontend/components/media/media.component').then(
      (mod) => mod.ShowMediaBoxModal
    ),
  { ssr: false }
);
import { ShowLinkedinCompany } from '@gitroom/frontend/components/launches/helpers/linkedin.component';
const MediaSettingsLayout = dynamic(
  () =>
    import(
      '@gitroom/frontend/components/launches/helpers/media.settings.component'
    ).then((mod) => mod.MediaSettingsLayout),
  { ssr: false }
);
import { Toaster } from '@gitroom/react/toaster/toaster';
import { ShowPostSelector } from '@gitroom/frontend/components/post-url-selector/post.url.selector';
import { NewSubscription } from '@gitroom/frontend/components/layout/new.subscription';
import { Support } from '@gitroom/frontend/components/layout/support';
import { ContinueProvider } from '@gitroom/frontend/components/layout/continue.provider';
import { ContextWrapper } from '@gitroom/frontend/components/layout/user.context';
import { CopilotKit } from '@copilotkit/react-core';
import { MantineWrapper } from '@gitroom/react/helpers/mantine.wrapper';
import { Impersonate } from '@gitroom/frontend/components/layout/impersonate';
import { AnnouncementBanner } from '@gitroom/frontend/components/layout/announcement.banner';
import { Title } from '@gitroom/frontend/components/layout/title';
import { TopMenu } from '@gitroom/frontend/components/layout/top.menu';
import { ChromeExtensionComponent } from '@gitroom/frontend/components/layout/chrome.extension.component';
import NotificationComponent from '@gitroom/frontend/components/notifications/notification.component';
import { OrganizationSelector } from '@gitroom/frontend/components/layout/organization.selector';
import { StreakComponent } from '@gitroom/frontend/components/layout/streak.component';
import { PreConditionComponent } from '@gitroom/frontend/components/layout/pre-condition.component';
import { AttachToFeedbackIcon } from '@gitroom/frontend/components/new-layout/sentry.feedback.component';
// only shown to accounts without a plan, with Stripe
const FirstBillingComponent = dynamic(
  () =>
    import('@gitroom/frontend/components/billing/first.billing.component').then(
      (mod) => mod.FirstBillingComponent
    ),
  { ssr: false }
);
import { TrialTracker } from '@gitroom/frontend/components/layout/gtm.component';
import { setSentryUser } from '@gitroom/react/sentry/initialize.sentry.client';
import { setUserTimezone } from '@gitroom/frontend/components/layout/set.timezone';
import { CommandPalette } from '@gitroom/frontend/components/layout/command.palette';

// the assistant, which designers and content creators can't use
const Copilot: FC<{ enabled: boolean; children: ReactNode }> = ({
  enabled,
  children,
}) => {
  const { backendUrl } = useVariables();
  if (!enabled) {
    return <>{children}</>;
  }
  return (
    <CopilotKit
      credentials="include"
      runtimeUrl={backendUrl + '/copilot/chat'}
      useSingleEndpoint={true}
      showDevConsole={false}
    >
      {children}
    </CopilotKit>
  );
};

export const LayoutComponent = ({ children }: { children: ReactNode }) => {
  const fetch = useFetch();

  const { billingEnabled, isGeneral } = useVariables();

  // Feedback icon component attaches Sentry feedback to a top-bar icon when DSN is present
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);
  const load = useCallback(async (path: string) => {
    return await (await fetch(path)).json();
  }, []);
  const { data: user, mutate } = useSWR('/user/self', load, {
    // set before anything renders a date in the user's timezone
    onSuccess: (data) => setUserTimezone(data?.timezoneName),
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    revalidateIfStale: false,
    refreshWhenOffline: false,
    refreshWhenHidden: false,
  });

  useEffect(() => {
    setSentryUser(
      user ? { id: user.id, email: user.email, orgId: user.orgId } : null
    );
  }, [user]);

  // graphic designers and content creators only have Creatives and Settings
  const creativeOnly = !!user?.creativeOnly;
  const elsewhere =
    creativeOnly && !/^\/(creatives|settings)(\/|$)/.test(pathname);
  useEffect(() => {
    if (elsewhere) {
      router.replace('/creatives');
    }
  }, [elsewhere]);

  if (!user) return null;

  return (
    <ContextWrapper user={user}>
      <Copilot enabled={!creativeOnly}>
        <MantineWrapper>
          <ToolTip />
          <Toaster />
          <TrialTracker />
          <CheckPayment check={searchParams.get('check') || ''} mutate={mutate}>
            <ShowMediaBoxModal />
            <ShowLinkedinCompany />
            <MediaSettingsLayout />
            <ShowPostSelector />
            <PreConditionComponent />
            <NewSubscription />
            {!creativeOnly && <ContinueProvider />}
            {user?.admin ? (
              <Impersonate />
            ) : null}
            <div className={clsx('flex min-h-screen min-w-0 text-newTextColor', brandFonts)}>
              {user.tier === 'FREE' &&
              isGeneral &&
              billingEnabled &&
              !creativeOnly ? (
                <div className="flex-1 p-[12px]">
                  <FirstBillingComponent />
                </div>
              ) : (
                <>
                  <Support />
                  {menuOpen && (
                    <div
                      className="hidden mobile:block fixed inset-0 bg-newBackdrop opacity-60 z-[490]"
                      onClick={() => setMenuOpen(false)}
                    />
                  )}
                  <aside
                    id="left-menu"
                    className={clsx(
                      'mix-dark text-newTextColor bg-newBgColorInner border-e border-newBorder flex flex-col shrink-0 sticky top-0 h-screen z-[24] transition-[width] duration-200 mobile:fixed mobile:z-[491] mobile:w-[96px] mobile:overflow-y-auto',
                      'w-[84px]',
                      !menuOpen && 'mobile:hidden'
                    )}
                    onClick={() => setMenuOpen(false)}
                  >
                    <div className="h-[72px] shrink-0 flex items-center justify-center">
                      <Logo collapsed={true} />
                    </div>
                    <nav className="flex flex-col flex-1 min-h-0 overflow-y-auto px-[10px] pb-[16px]">
                      <TopMenu />
                    </nav>
                  </aside>
                  <div className="flex-1 min-w-0 flex flex-col bg-newBgColor">
                    {!creativeOnly && <AnnouncementBanner />}
                    {/* relative: the notifications popup spans this bar on phones.
                        z-[23]: its menus open over the calendar, whose sticky headers go up to z-[21] */}
                    <header className="mix-dark text-newTextColor sticky top-0 z-[23] relative flex shrink-0 bg-newBgColorInner border-b border-newBorder h-[64px] px-[24px] mobile:px-[12px] gap-[12px] items-center blurMe">
                      <button
                        className="hidden mobile:flex items-center justify-center w-[36px] h-[36px] -ms-[6px] rounded-[8px] text-textItemBlur hover:text-newTextColor hover:bg-boxHover"
                        onClick={() => setMenuOpen(true)}
                        aria-label="Open menu"
                      >
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          width="22"
                          height="22"
                          viewBox="0 0 24 24"
                          fill="none"
                        >
                          <path
                            d="M3 6H21M3 12H21M3 18H21"
                            stroke="currentColor"
                            strokeWidth="1.8"
                            strokeLinecap="round"
                          />
                        </svg>
                      </button>
                      <div className="font-heading text-[19px] mobile:text-[17px] font-[650] tracking-[-0.015em] flex flex-1 min-w-0 truncate">
                        <Title />
                      </div>
                      <div className="flex gap-[6px] items-center text-textItemBlur [&>*]:shrink-0">
                        {!creativeOnly && (
                          <>
                            <CommandPalette />
                            <StreakComponent />
                          </>
                        )}
                        <OrganizationSelector />
                        <div className="w-[36px] h-[36px] rounded-[10px] flex items-center justify-center hover:bg-boxHover hover:text-newTextColor transition-colors">
                          <ModeComponent />
                        </div>
                        <div className="contents mobile:hidden">
                          <ChromeExtensionComponent />
                        </div>
                        <div className="contents mobile:hidden">
                          <AttachToFeedbackIcon />
                        </div>
                        <div className="w-[36px] h-[36px] rounded-[10px] flex items-center justify-center hover:bg-boxHover hover:text-newTextColor transition-colors">
                          <NotificationComponent />
                        </div>
                      </div>
                    </header>
                    <main className="flex flex-1 min-w-0 min-h-0 gap-[1px] bg-newBgLineColor mobile:flex-col">
                      {!elsewhere && children}
                      {/* phone: bottom breathing room in the page colour, not the divider colour */}
                      <div className="hidden mobile:block h-[72px] shrink-0 bg-newBgColor" />
                    </main>
                  </div>
                </>
              )}
            </div>
          </CheckPayment>
        </MantineWrapper>
      </Copilot>
    </ContextWrapper>
  );
};
