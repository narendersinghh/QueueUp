import { SentryComponent } from '@gitroom/frontend/components/layout/sentry.component';

export const dynamic = 'force-dynamic';
import '../global.scss';
import 'react-tooltip/dist/react-tooltip.css';
import '@copilotkit/react-ui/styles.css';
import LayoutContext from '@gitroom/frontend/components/layout/layout.context';
import { ReactNode } from 'react';
import { brandFonts } from '@gitroom/frontend/fonts/brand.font';
import PlausibleProvider from 'next-plausible';
import clsx from 'clsx';
import { bodyThemeClass } from '@gitroom/frontend/components/layout/theme.mode';
import { VariableContextComponent } from '@gitroom/react/helpers/variable.context';
import { Fragment } from 'react';
import { ErrorReporter } from '@gitroom/frontend/components/logs/error.reporter';
import UtmSaver from '@gitroom/helpers/utils/utm.saver';
import { DubAnalytics } from '@gitroom/frontend/components/layout/dubAnalytics';
import { FacebookComponent } from '@gitroom/frontend/components/layout/facebook.component';
import { GoogleTagManagerComponent } from '@gitroom/frontend/components/layout/gtm.component';
import { cookies } from 'next/headers';
import { automationsEnabled } from '@gitroom/helpers/utils/automations.enabled';
import { billingEnabled } from '@gitroom/helpers/utils/billing.enabled';
import Script from 'next/script';

export default async function AppLayout({ children }: { children: ReactNode }) {
  const cookieStore = await cookies();
  const Plausible = billingEnabled() ? PlausibleProvider : Fragment;
  return (
    <html lang="en" dir="ltr">
      <head>
        <link rel="icon" href="/favicon.ico" sizes="any" />
        {!!process.env.DATAFAST_WEBSITE_ID && !!process.env.DATAFAST_DOMAIN && (
          <Script
            data-website-id={process.env.DATAFAST_WEBSITE_ID}
            data-domain={process.env.DATAFAST_DOMAIN}
            src="https://datafa.st/js/script.js"
            strategy="afterInteractive"
          />
        )}
      </head>
      <body
        className={clsx(brandFonts, bodyThemeClass(cookieStore.get('mode')?.value), 'text-primary !bg-primary')}
      >
        <VariableContextComponent
          storageProvider={
            process.env.STORAGE_PROVIDER! as 'local' | 'cloudflare'
          }
          environment={process.env.NODE_ENV!}
          backendUrl={process.env.NEXT_PUBLIC_BACKEND_URL!}
          plontoKey={process.env.NEXT_PUBLIC_POLOTNO!}
          stripeClient={
            billingEnabled() ? process.env.STRIPE_PUBLISHABLE_KEY! : ''
          }
          isChatBase={!!process.env.CHATBASE_TOKEN}
          billingEnabled={billingEnabled()}
          discordUrl={process.env.NEXT_PUBLIC_DISCORD_SUPPORT!}
          frontEndUrl={process.env.FRONTEND_URL!}
          isGeneral={!!process.env.IS_GENERAL}
          genericOauth={
            !!(
              process.env.QUEUEUP_GENERIC_OAUTH ||
              process.env.POSTIZ_GENERIC_OAUTH
            )
          }
          oauthLogoUrl={
            (process.env.NEXT_PUBLIC_QUEUEUP_OAUTH_LOGO_URL ||
              process.env.NEXT_PUBLIC_POSTIZ_OAUTH_LOGO_URL)!
          }
          oauthDisplayName={
            (process.env.NEXT_PUBLIC_QUEUEUP_OAUTH_DISPLAY_NAME ||
              process.env.NEXT_PUBLIC_POSTIZ_OAUTH_DISPLAY_NAME)!
          }
          uploadDirectory={process.env.NEXT_PUBLIC_UPLOAD_STATIC_DIRECTORY!}
          cloudflareUrl={process.env.CLOUDFLARE_BUCKET_URL || ''}
          mainUrl={process.env.MAIN_URL || ''}
          mcpUrl={process.env.MCP_URL}
          dub={billingEnabled()}
          facebookPixel={process.env.NEXT_PUBLIC_FACEBOOK_PIXEL!}
          telegramBotName={process.env.TELEGRAM_BOT_NAME!}
          neynarClientId={process.env.NEYNAR_CLIENT_ID!}
          appleClientId={process.env.APPLE_CLIENT_ID!}
          isSecured={!process.env.NOT_SECURED}
          disableImageCompression={!!process.env.DISABLE_IMAGE_COMPRESSION}
          disableXAnalytics={!!process.env.DISABLE_X_ANALYTICS}
          sentryDsn={process.env.NEXT_PUBLIC_SENTRY_DSN!}
          extensionId={process.env.EXTENSION_ID || ''}
          googleAdsId={process.env.NEXT_PUBLIC_GTM_ID}
          googleAdsTrialTracking={process.env.NEXT_PUBLIC_TRACKING_TRIAL}
          language="en"
          recaptchaSiteKey={process.env.RECAPTCHA_SITE_KEY || ''}
          automations={automationsEnabled()}
          mediaProcessing={
            process.env.STORAGE_PROVIDER === 'cloudflare' &&
            !!process.env.RUNPOD_API_KEY &&
            !!process.env.RUNPOD_ENDPOINT_ID
          }
        >
          <SentryComponent>
            <DubAnalytics />
            <FacebookComponent />
            <GoogleTagManagerComponent gtmId={process.env.NEXT_PUBLIC_GTM_ID} />
            <Plausible
              domain={(process.env.FRONTEND_URL || '').replace(/^https?:\/\//, '')}
            >
              <LayoutContext>
                <UtmSaver />
                <ErrorReporter />
                {children}
              </LayoutContext>
            </Plausible>
          </SentryComponent>
        </VariableContextComponent>
      </body>
    </html>
  );
}
