'use client';

import React, { FC, useCallback, useEffect, useState } from 'react';
import useSWR from 'swr';
import copy from 'copy-to-clipboard';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { Button } from '@gitroom/react/form/button';
import { Input } from '@gitroom/react/form/input';
import { useToaster } from '@gitroom/react/toaster/toaster';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import {
  LEGAL_PAGES,
  LegalPages,
} from '@gitroom/frontend/components/legal/legal.templates';
import { DOCS_PAGES } from '@gitroom/frontend/components/legal/docs/docs.ui';
import {
  SettingsHeader,
  SettingsItem,
  SettingsSection,
} from '@gitroom/frontend/components/settings/settings.ui';

const EMPTY: LegalPages = {
  companyName: '',
  contactEmail: '',
  address: '',
  website: '',
  effectiveDate: '',
  privacy: '',
  terms: '',
  dataDeletion: '',
  docsNotes: '',
};

export const useLegalPages = () => {
  const fetch = useFetch();
  const load = useCallback(async () => {
    const response = await fetch('/legal');
    if (!response.ok) {
      throw new Error(String(response.status));
    }
    return response.json();
  }, []);

  return useSWR<LegalPages>('legal-pages', load, {
    // a reload would replace what is being typed
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
  });
};

// Where each platform asks for these URLs in its developer console
const WHERE: Record<string, string> = {
  privacy:
    'Meta: App settings → Basic → Privacy Policy URL · X: User authentication settings → Privacy policy · LinkedIn: App settings → Privacy policy URL',
  terms:
    'Meta: App settings → Basic → Terms of Service URL · X: User authentication settings → Terms of service',
  'data-deletion':
    'Meta: App settings → Basic → User data deletion → Data deletion instructions URL',
};

const PublicLink: FC<{ title: string; url: string; description: string }> = ({
  title,
  url,
  description,
}) => {
  const t = useT();
  const toaster = useToaster();
  return (
    <SettingsItem
      title={title}
      description={
        <>
          <a href={url} target="_blank" rel="noreferrer" className="text-newTableTextFocused hover:underline underline-offset-2 break-all">
            {url}
          </a>
          <div className="text-[12px] mt-[2px]">{description}</div>
        </>
      }
      actions={
        <button
          type="button"
          onClick={() => {
            copy(url);
            toaster.show(t('copied', 'Copied'), 'success');
          }}
          className="h-[32px] px-[12px] rounded-[8px] bg-btnSimple border border-newBorder text-[13px] font-[500] hover:bg-boxHover shrink-0"
        >
          {t('copy_link', 'Copy link')}
        </button>
      }
    />
  );
};

export const LegalPagesSettings: FC = () => {
  const t = useT();
  const fetch = useFetch();
  const toaster = useToaster();
  const { data, error, isLoading, mutate } = useLegalPages();
  const [values, setValues] = useState<LegalPages>(EMPTY);
  const [saving, setSaving] = useState(false);
  const origin = typeof window !== 'undefined' ? window.location.origin : '';

  useEffect(() => {
    if (data) {
      setValues({ ...EMPTY, ...data });
    }
  }, [data]);

  const noSubmit = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && (e.target as HTMLElement).tagName !== 'TEXTAREA') {
      e.preventDefault();
    }
  }, []);

  const set = useCallback(
    (key: keyof LegalPages) =>
      (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        setValues((current) => ({ ...current, [key]: e.target.value })),
    []
  );

  const save = useCallback(async () => {
    setSaving(true);
    try {
      const response = await fetch('/legal', {
        method: 'PUT',
        body: JSON.stringify(values),
      });
      if (!response.ok) {
        const { message } = await response
          .json()
          .catch(() => ({ message: '' }));
        toaster.show(
          (Array.isArray(message) ? message[0] : message) ||
            t('legal_save_failed', 'Could not save the legal pages'),
          'warning'
        );
        return;
      }
      await mutate(await response.json(), false);
      toaster.show(t('settings_updated', 'Settings updated'), 'success');
    } finally {
      setSaving(false);
    }
  }, [values]);

  if (error) {
    return (
      <SettingsHeader
        title={t('legal_pages', 'Legal pages')}
        description={
          error.message === '403'
            ? t(
                'legal_admin_only',
                'Only the instance admin can edit the legal pages.'
              )
            : t(
                'legal_load_error',
                'The legal pages could not be loaded, try again later.'
              )
        }
      />
    );
  }

  return (
    <div className="flex flex-col gap-[16px]">
      <SettingsHeader
        title={t('legal_pages', 'Legal pages')}
        description={t(
          'legal_pages_description',
          'Public Privacy Policy, Terms of Service and Data Deletion pages for your Meta, X, LinkedIn, YouTube and TikTok app reviews. They are filled in from the details below. Anyone can open them without signing in.'
        )}
      />

      <SettingsSection title={t('legal_public_links', 'Public links')}>
        {LEGAL_PAGES.map((p) => (
          <PublicLink
            key={p.key}
            title={p.title}
            url={`${origin}/legal/${p.key}`}
            description={WHERE[p.key]}
          />
        ))}
      </SettingsSection>

      <SettingsSection
        title={t('docs_public_links', 'Documentation')}
        description={t(
          'docs_public_links_description',
          'Built-in guides for connecting other tools to QueueUp. Always up to date with this server, and anyone with the link can read them.'
        )}
      >
        {DOCS_PAGES.map((p) => (
          <PublicLink
            key={p.key}
            title={p.title}
            url={`${origin}/docs/${p.key}`}
            description={p.description}
          />
        ))}
      </SettingsSection>

      {isLoading ? (
        <div className="text-textItemBlur">{t('loading', 'Loading...')}</div>
      ) : (
        <SettingsSection
          title={t('legal_details', 'Details')}
          description={t(
            'legal_details_description',
            'Used to fill in the built-in templates.'
          )}
          bodyClassName="py-[20px] flex flex-col gap-[16px]"
        >
          <div className="grid grid-cols-2 mobile:grid-cols-1 gap-[16px]">
            <Input label={t('legal_company', 'Company or app owner')} name="legalCompany" disableForm={true} removeError={true} value={values.companyName} onKeyDown={noSubmit} onChange={set('companyName')} placeholder={t('legal_company_placeholder', 'Your company name')} />
            <Input label={t('legal_email', 'Contact email')} name="legalEmail" type="email" disableForm={true} removeError={true} value={values.contactEmail} onKeyDown={noSubmit} onChange={set('contactEmail')} placeholder="privacy@example.com" />
            <Input label={t('legal_website', 'Website')} name="legalWebsite" disableForm={true} removeError={true} value={values.website || ''} onKeyDown={noSubmit} onChange={set('website')} placeholder="https://example.com" />
            <Input label={t('legal_effective_date', 'Effective date')} name="legalDate" type="date" disableForm={true} removeError={true} value={values.effectiveDate || ''} onKeyDown={noSubmit} onChange={set('effectiveDate')} />
          </div>
          <Input label={t('legal_address', 'Postal address')} name="legalAddress" disableForm={true} removeError={true} value={values.address || ''} onKeyDown={noSubmit} onChange={set('address')} placeholder={t('legal_address_placeholder', 'Street, city, postcode, country')} />

          <details className="group rounded-[10px] border border-newBorder bg-newBgColor">
            <summary className="flex items-center justify-between gap-[12px] cursor-pointer select-none list-none p-[16px] [&::-webkit-details-marker]:hidden">
              <div className="flex flex-col">
                <div className="text-[14px] font-[600]">{t('legal_custom_text', 'Use your own text')}</div>
                <div className="text-[13px] text-textItemBlur">
                  {t('legal_custom_text_description', 'Leave a page empty to use the built-in template. "## " starts a heading, "- " a list item, a blank line a new paragraph.')}
                </div>
              </div>
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0 transition-transform group-open:rotate-180">
                <polyline points="6 9 12 15 18 9" />
              </svg>
            </summary>
            <div className="flex flex-col gap-[16px] p-[16px] pt-0">
              {LEGAL_PAGES.map((p) => (
                <label key={p.key} className="flex flex-col gap-[6px]">
                  <span className="text-[14px] font-[500]">{p.title}</span>
                  <textarea
                    value={values[p.field] || ''}
                    onChange={set(p.field)}
                    rows={8}
                    maxLength={20000}
                    placeholder={t('legal_use_template', 'Empty: the built-in template is used')}
                    className="w-full rounded-[10px] bg-newBgColorInner border border-newBorder px-[12px] py-[10px] text-[14px] text-newTextColor placeholder:text-textItemBlur outline-none focus-visible:border-btnPrimary"
                  />
                </label>
              ))}
            </div>
          </details>

          <label className="flex flex-col gap-[6px]">
            <span className="text-[14px] font-[500]">{t('docs_own_notes', 'Your own notes')}</span>
            <span className="text-[13px] text-textItemBlur">
              {t('docs_own_notes_description', 'Optional. Shown to everyone at the top of the documentation page "Start here", for example who to ask for help. "## " starts a heading, "- " a list item, a blank line a new paragraph.')}
            </span>
            <textarea
              value={values.docsNotes || ''}
              onChange={set('docsNotes')}
              rows={5}
              maxLength={10000}
              className="w-full rounded-[10px] bg-newBgColorInner border border-newBorder px-[12px] py-[10px] text-[14px] text-newTextColor placeholder:text-textItemBlur outline-none focus-visible:border-btnPrimary"
            />
          </label>

          <div className="flex gap-[12px] items-center justify-end">
            <a href="/legal/privacy" target="_blank" rel="noreferrer" className="text-[14px] text-textItemBlur hover:text-newTextColor underline underline-offset-2">
              {t('legal_preview', 'Preview pages')}
            </a>
            <Button type="button" loading={saving} onClick={save}>
              {t('save', 'Save')}
            </Button>
          </div>
        </SettingsSection>
      )}
    </div>
  );
};
