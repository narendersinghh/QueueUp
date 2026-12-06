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

const EMPTY: LegalPages = {
  companyName: '',
  contactEmail: '',
  address: '',
  website: '',
  effectiveDate: '',
  privacy: '',
  terms: '',
  dataDeletion: '',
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
    revalidateOnFocus: false,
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
      <div className="flex flex-col">
        <h3 className="text-[20px]">{t('legal_pages', 'Legal pages')}</h3>
        <div className="text-textItemBlur mt-[4px]">
          {error.message === '403'
            ? t(
                'legal_admin_only',
                'Only the instance admin can edit the legal pages.'
              )
            : t(
                'legal_load_error',
                'The legal pages could not be loaded, try again later.'
              )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-[20px]">
      <div className="flex flex-col">
        <h3 className="text-[20px]">{t('legal_pages', 'Legal pages')}</h3>
        <div className="text-textItemBlur mt-[4px] max-w-[720px]">
          {t(
            'legal_pages_description',
            'Public Privacy Policy, Terms of Service and Data Deletion pages for your Meta, X, LinkedIn, YouTube and TikTok app reviews. They are filled in from the details below. Anyone can open them without signing in.'
          )}
        </div>
      </div>

      <div className="mix-dark text-newTextColor bg-newBgColorInner border border-newBorder rounded-[12px] p-[16px] flex flex-col gap-[12px]">
        {LEGAL_PAGES.map((p) => {
          const url = `${origin}/legal/${p.key}`;
          return (
            <div key={p.key} className="flex items-start gap-[12px] mobile:flex-col">
              <div className="flex-1 min-w-0">
                <div className="text-[14px] font-[600]">{p.title}</div>
                <a href={url} target="_blank" rel="noreferrer" className="text-[13px] text-newTableTextFocused underline break-all">
                  {url}
                </a>
                <div className="text-[12px] text-textItemBlur mt-[2px]">{WHERE[p.key]}</div>
              </div>
              <button
                type="button"
                onClick={() => {
                  copy(url);
                  toaster.show(t('copied', 'Copied'), 'success');
                }}
                className="h-[32px] px-[12px] rounded-[8px] bg-newBgColor border border-newBorder text-[13px] font-[600] hover:bg-boxHover shrink-0"
              >
                {t('copy_link', 'Copy link')}
              </button>
            </div>
          );
        })}
      </div>

      {isLoading ? (
        <div className="text-textItemBlur">{t('loading', 'Loading...')}</div>
      ) : (
        <div className="flex flex-col gap-[16px] max-w-[720px]">
          <div className="grid grid-cols-2 mobile:grid-cols-1 gap-[16px]">
            <Input label={t('legal_company', 'Company or app owner')} name="legalCompany" disableForm={true} removeError={true} value={values.companyName} onKeyDown={noSubmit} onChange={set('companyName')} placeholder={t('legal_company_placeholder', 'Your company name')} />
            <Input label={t('legal_email', 'Contact email')} name="legalEmail" type="email" disableForm={true} removeError={true} value={values.contactEmail} onKeyDown={noSubmit} onChange={set('contactEmail')} placeholder="privacy@example.com" />
            <Input label={t('legal_website', 'Website')} name="legalWebsite" disableForm={true} removeError={true} value={values.website || ''} onKeyDown={noSubmit} onChange={set('website')} placeholder="https://example.com" />
            <Input label={t('legal_effective_date', 'Effective date')} name="legalDate" type="date" disableForm={true} removeError={true} value={values.effectiveDate || ''} onKeyDown={noSubmit} onChange={set('effectiveDate')} />
          </div>
          <Input label={t('legal_address', 'Postal address')} name="legalAddress" disableForm={true} removeError={true} value={values.address || ''} onKeyDown={noSubmit} onChange={set('address')} placeholder={t('legal_address_placeholder', 'Street, city, postcode, country')} />

          <details className="group rounded-[12px] border border-newBorder bg-newBgColorInner">
            <summary className="flex items-center justify-between gap-[12px] cursor-pointer select-none list-none p-[16px] [&::-webkit-details-marker]:hidden">
              <div className="flex flex-col">
                <div className="text-[14px] font-[600]">{t('legal_custom_text', 'Use your own text')}</div>
                <div className="text-[12px] text-newTextColor/60">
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
                    className="w-full rounded-[8px] bg-newBgColor border border-newTableBorder p-[12px] text-[14px] text-newTextColor placeholder:text-textItemBlur outline-none focus-visible:border-btnPrimary"
                  />
                </label>
              ))}
            </div>
          </details>

          <div className="flex gap-[12px] items-center">
            <Button type="button" loading={saving} onClick={save}>
              {t('save', 'Save')}
            </Button>
            <a href="/legal/privacy" target="_blank" rel="noreferrer" className="text-[14px] text-textItemBlur hover:text-newTextColor underline">
              {t('legal_preview', 'Preview pages')}
            </a>
          </div>
        </div>
      )}
    </div>
  );
};
