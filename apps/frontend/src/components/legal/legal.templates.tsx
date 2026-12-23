import { FC, ReactNode } from 'react';

export interface LegalPages {
  companyName: string;
  contactEmail: string;
  address?: string;
  website?: string;
  effectiveDate?: string;
  privacy?: string;
  terms?: string;
  dataDeletion?: string;
  // shown on /docs/start
  docsNotes?: string;
}

export type LegalPageKey = 'privacy' | 'terms' | 'data-deletion';

export const LEGAL_PAGES: { key: LegalPageKey; field: 'privacy' | 'terms' | 'dataDeletion'; title: string }[] = [
  { key: 'privacy', field: 'privacy', title: 'Privacy Policy' },
  { key: 'terms', field: 'terms', title: 'Terms of Service' },
  { key: 'data-deletion', field: 'dataDeletion', title: 'Data Deletion Instructions' },
];

export const H: FC<{ children: ReactNode }> = ({ children }) => (
  <h2 className="font-heading text-[20px] font-[700] mt-[28px] mb-[8px]">{children}</h2>
);
export const P: FC<{ children: ReactNode }> = ({ children }) => <p className="mb-[12px] leading-[1.7]">{children}</p>;
export const UL: FC<{ children: ReactNode }> = ({ children }) => (
  <ul className="list-disc ps-[22px] mb-[12px] leading-[1.7] flex flex-col gap-[4px]">{children}</ul>
);

// Own text from Settings > Legal pages: "## " starts a heading, "- " a list
// item, a blank line a new paragraph. Rendered as text, never as HTML.
export const LegalCustomText: FC<{ text: string }> = ({ text }) => {
  const blocks = text.replace(/\r/g, '').split(/\n{2,}/);
  return (
    <>
      {blocks.map((block, i) => {
        const lines = block.split('\n').filter((l) => l.trim());
        if (!lines.length) return null;
        if (lines.every((l) => /^\s*[-*] /.test(l))) {
          return <UL key={i}>{lines.map((l, j) => <li key={j}>{l.replace(/^\s*[-*] /, '')}</li>)}</UL>;
        }
        if (lines.length === 1 && /^#{1,3} /.test(lines[0])) {
          return <H key={i}>{lines[0].replace(/^#{1,3} /, '')}</H>;
        }
        return <P key={i}>{lines.join(' ')}</P>;
      })}
    </>
  );
};

const Contact: FC<{ s: LegalPages; company: string }> = ({ s, company }) => (
  <UL>
    <li>{company}</li>
    {!!s.address && <li>{s.address}</li>}
    {!!s.contactEmail && (
      <li>
        Email: <a className="underline" href={`mailto:${s.contactEmail}`}>{s.contactEmail}</a>
      </li>
    )}
    {!!s.website && (
      <li>
        Website: <a className="underline" href={s.website}>{s.website}</a>
      </li>
    )}
  </UL>
);

const email = (s: LegalPages) =>
  s.contactEmail ? (
    <a className="underline" href={`mailto:${s.contactEmail}`}>{s.contactEmail}</a>
  ) : (
    'the contact details below'
  );

export const PrivacyTemplate: FC<{ s: LegalPages; company: string; appUrl: string }> = ({ s, company, appUrl }) => (
  <>
    <P>
      This policy explains how {company} (&quot;we&quot;) collects, uses and protects information when you use our social
      media scheduling service at {appUrl} (the &quot;Service&quot;), including when you connect accounts from Facebook,
      Instagram, Threads, X, LinkedIn, YouTube, TikTok, Pinterest and other platforms.
    </P>
    <H>Information we collect</H>
    <UL>
      <li>Account details you give us: name, email address and password (stored hashed).</li>
      <li>
        Data from social accounts you connect, through each platform&apos;s official login (OAuth): your account or Page
        name, profile picture, account ID and the access tokens needed to publish on your behalf. We never see or store
        your social media passwords.
      </li>
      <li>Content you create in the Service: posts, captions, images, videos, comments, schedules and settings.</li>
      <li>Post statistics the platforms return for content published through the Service.</li>
      <li>Technical data: IP address, browser type, sign-in times and error logs, used for security and to fix problems.</li>
    </UL>
    <H>How we use information</H>
    <UL>
      <li>To publish, schedule and manage the posts you ask us to publish.</li>
      <li>To show you analytics about your own content.</li>
      <li>To operate, secure and improve the Service, and to answer your support requests.</li>
    </UL>
    <P>
      We do not sell personal data, we do not use data from connected platforms for advertising, and we only request the
      permissions needed for the features you use.
    </P>
    <H>Sharing</H>
    <P>
      Your content is sent to the social platforms you choose when you publish. We use hosting and infrastructure
      providers who process data on our behalf under confidentiality obligations. We may disclose information when the
      law requires it. Otherwise we do not share your information with third parties.
    </P>
    <H>Platform data</H>
    <P>
      Data received from platform APIs (for example Meta, X, LinkedIn and Google/YouTube) is used only to provide the
      Service to you, in line with each platform&apos;s developer terms. Use of information received from Google APIs
      follows the Google API Services User Data Policy, including its Limited Use requirements.
    </P>
    <H>Retention and security</H>
    <P>
      We keep your data while your account is active. Access tokens are kept protected on our servers and used only to act on your
      behalf. Activity and error logs are deleted automatically after a limited period. When you disconnect a channel or
      delete your account, the related tokens and data are deleted.
    </P>
    <H>Your rights</H>
    <P>
      You can access, correct, export or delete your data at any time, and you can revoke our access from your
      platform&apos;s security settings. See our <a className="underline" href="/legal/data-deletion">Data Deletion Instructions</a>{' '}
      or contact us at {email(s)}.
    </P>
    <H>Children</H>
    <P>The Service is not directed to children under 13 and we do not knowingly collect their data.</P>
    <H>Changes</H>
    <P>We may update this policy. The date at the top shows when it last changed.</P>
    <H>Contact</H>
    <Contact s={s} company={company} />
  </>
);

export const TermsTemplate: FC<{ s: LegalPages; company: string; appUrl: string }> = ({ s, company, appUrl }) => (
  <>
    <P>
      These terms govern your use of the social media scheduling service operated by {company} at {appUrl} (the
      &quot;Service&quot;). By using the Service you agree to them.
    </P>
    <H>Using the Service</H>
    <UL>
      <li>You must provide accurate account information and keep your login secure.</li>
      <li>You may only connect social accounts that you own or are authorised to manage.</li>
      <li>
        You are responsible for the content you publish and must follow the terms and policies of each platform you
        publish to, including those of Meta, X, LinkedIn, YouTube and TikTok.
      </li>
      <li>
        You must not use the Service for spam, unlawful content, harassment, platform manipulation or to break any
        platform&apos;s automation rules.
      </li>
    </UL>
    <H>Your content</H>
    <P>
      You keep all rights to your content. You allow us to store, process and send it to the platforms you choose, only to
      provide the Service.
    </P>
    <H>Third-party platforms</H>
    <P>
      The Service connects to platforms we do not control. Their availability, API limits and policy changes may affect
      publishing, and we are not responsible for their actions.
    </P>
    <H>Availability and liability</H>
    <P>
      We work to keep the Service available and your posts on time, but we provide it &quot;as is&quot; without warranties.
      To the extent the law allows, we are not liable for indirect or consequential losses, or for posts that fail because
      of a platform.
    </P>
    <H>Ending use</H>
    <P>
      You can stop using the Service and delete your account at any time. We may suspend accounts that break these terms.
    </P>
    <H>Changes</H>
    <P>We may update these terms. Continuing to use the Service means you accept the updated terms.</P>
    <H>Contact</H>
    <Contact s={s} company={company} />
  </>
);

export const DataDeletionTemplate: FC<{ s: LegalPages; company: string; appUrl: string }> = ({ s, company, appUrl }) => (
  <>
    <P>
      You can delete the data {company} holds about you at any time. Removing access is immediate and does not require
      contacting us.
    </P>
    <H>Remove a connected social account</H>
    <UL>
      <li>Sign in at {appUrl}.</li>
      <li>In the channels list, open the menu (⋮) next to the channel and choose to delete or disconnect it.</li>
      <li>The access token and the channel&apos;s data stored in the Service are deleted.</li>
    </UL>
    <H>Remove access from the platform</H>
    <UL>
      <li>Facebook / Instagram: Settings &amp; privacy → Settings → Business integrations (or Apps and websites) → remove the app.</li>
      <li>X: Settings → Security and account access → Apps and sessions → Connected apps → revoke access.</li>
      <li>LinkedIn: Settings → Data privacy → Permitted services → remove the app.</li>
      <li>Google / YouTube: myaccount.google.com/permissions → remove access.</li>
    </UL>
    <H>Delete your whole account</H>
    <P>
      Go to Settings → My account and use the delete account option, or email {email(s)} from the address on your account with
      the subject &quot;Delete my data&quot;. We delete your account, connected channels, tokens, posts and media within 30
      days and confirm by email. Copies in backups are removed when those backups expire.
    </P>
    <H>Contact</H>
    <Contact s={s} company={company} />
  </>
);
