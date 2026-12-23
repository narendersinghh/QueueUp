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
import { Button } from '@gitroom/react/form/button';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { MantineWrapper } from '@gitroom/react/helpers/mantine.wrapper';
import { ViewAsBar } from '@gitroom/frontend/components/layout/view.as';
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

// the empty frame of the app while the account loads, so nothing jumps, or what
// to do when it can't be loaded
const LayoutFrame: FC<{ failed: boolean; retry: () => void }> = ({
  failed,
  retry,
}) => {
  const t = useT();
  return (
    <div
      className={clsx('flex min-h-screen min-w-0 text-newTextColor', brandFonts)}
      aria-busy={!failed}
    >
      <div className="mix-dark w-[84px] shrink-0 bg-newBgColorInner border-e border-newBorder mobile:hidden">
        <div className="h-[72px] flex items-center justify-center">
          <Logo collapsed={true} />
        </div>
      </div>
      <div className="flex-1 min-w-0 flex flex-col bg-newBgColor">
        <div className="mix-dark h-[64px] shrink-0 bg-newBgColorInner border-b border-newBorder" />
        {failed && (
          <div className="flex-1 flex items-center justify-center p-[16px]">
            <div
              role="alert"
              className="w-full max-w-[460px] flex flex-col items-center text-center gap-[8px] px-[24px] py-[40px] bg-newBgColorInner border border-newBorder rounded-[12px]"
            >
              <h1 className="font-heading text-[18px] font-[600]">
                {t('app_not_loading', 'QueueUp could not be opened')}
              </h1>
              <p className="text-[14px] text-textItemBlur">
                {t(
                  'app_not_loading_description',
                  'Check your internet connection. If QueueUp is being updated, it is back in a minute and opens by itself.'
                )}
              </p>
              <Button className="mt-[16px]" onClick={retry}>
                {t('try_again', 'Try again')}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export const LayoutComponent = ({ children }: { children: ReactNode }) => {
  const fetch = useFetch();
  const t = useT();

  const { billingEnabled, isGeneral } = useVariables();

  // Feedback icon component attaches Sentry feedback to a top-bar icon when DSN is present
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);
  useEffect(() => {
    if (!menuOpen) return;
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setMenuOpen(false);
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [menuOpen]);
  const load = useCallback(async (path: string) => {
    const response = await fetch(path);
    // signed out or a stale team: the page reloads already (see LayoutContext)
    if (response.status === 401 || response.headers.get('reload')) {
      return undefined;
    }
    if (!response.ok) {
      throw new Error('Could not load the account');
    }
    return response.json();
  }, []);
  const { data: user, error, mutate } = useSWR('/user/self', load, {
    // set before anything renders a date in the user's timezone
    onSuccess: (data) => setUserTimezone(data?.timezoneName),
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    revalidateIfStale: false,
    refreshWhenOffline: false,
    refreshWhenHidden: false,
    // an update of the server takes less than a minute
    errorRetryInterval: 3000,
  });

  useEffect(() => {
    setSentryUser(
      user ? { id: user.id, email: user.email, orgId: user.orgId } : null
    );
  }, [user]);

  // graphic designers and content creators only have Creatives, Agent and Settings
  const creativeOnly = !!user?.creativeOnly;
  const elsewhere =
    creativeOnly && !/^\/(creatives|agents|settings)(\/|$)/.test(pathname);
  useEffect(() => {
    if (elsewhere) {
      router.replace('/creatives');
    }
  }, [elsewhere]);

  if (!user) {
    return <LayoutFrame failed={!!error} retry={() => mutate()} />;
  }

  return (
    <ContextWrapper user={user}>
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
          <ViewAsBar />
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
                    'mix-dark text-newTextColor bg-newBgColorInner border-e border-newBorder shrink-0 z-[24] mobile:fixed mobile:top-0 mobile:h-screen mobile:z-[491] mobile:w-[96px] mobile:overflow-y-auto',
                    'w-[84px]',
                    !menuOpen && 'mobile:hidden'
                  )}
                  onClick={() => setMenuOpen(false)}
                >
                  <div
                    className={clsx(
                      'sticky top-0 flex flex-col mobile:h-full',
                      // the bar of the admins, or of another view, is above it
                      user?.admin || user?.viewedBy
                        ? 'h-[calc(100vh-52px)]'
                        : 'h-screen'
                    )}
                  >
                    <div className="h-[72px] shrink-0 flex items-center justify-center">
                      <Logo collapsed={true} />
                    </div>
                    <nav
                      aria-label={t('main_menu', 'Main menu')}
                      className="flex flex-col flex-1 min-h-0 overflow-y-auto px-[10px] pb-[16px]"
                    >
                      <TopMenu />
                    </nav>
                  </div>
                </aside>
                <div className="flex-1 min-w-0 flex flex-col bg-newBgColor">
                  {!creativeOnly && <AnnouncementBanner />}
                  {/* relative: the notifications popup spans this bar on phones.
                      z-[23]: its menus open over the calendar, whose sticky headers go up to z-[21] */}
                  <header className="mix-dark text-newTextColor sticky top-0 z-[23] relative flex shrink-0 bg-newBgColorInner border-b border-newBorder h-[64px] px-[24px] mobile:px-[12px] gap-[12px] items-center blurMe">
                    <button
                      className="hidden mobile:flex items-center justify-center w-[36px] h-[36px] -ms-[6px] rounded-[8px] text-textItemBlur hover:text-newTextColor hover:bg-boxHover"
                      onClick={() => setMenuOpen(true)}
                      aria-label={t('open_menu', 'Open menu')}
                      aria-expanded={menuOpen}
                      aria-controls="left-menu"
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
                    <div className="font-heading text-[19px] mobile:text-[17px] font-[650] flex flex-1 min-w-0 truncate">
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
    </ContextWrapper>
  );
};
