'use client';

// initialises i18next (English only) before the first translation
import './i18next';
import { useTranslation } from 'react-i18next';
import { UseTranslationOptions } from 'react-i18next/index';

export function useT(ns?: string, options?: UseTranslationOptions<any>) {
  const { t } = useTranslation(ns, options);
  return t;
}
