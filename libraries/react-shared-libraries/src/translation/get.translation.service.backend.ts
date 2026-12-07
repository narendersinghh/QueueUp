import i18next from './i18next';
import { fallbackLng } from './i18n.config';
export async function getT(ns?: string, options?: any) {
  return i18next.getFixedT(
    fallbackLng,
    Array.isArray(ns) ? ns[0] : ns,
    options?.keyPrefix
  );
}
