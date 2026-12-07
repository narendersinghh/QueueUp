import Link from 'next/link';
import { getT } from '@gitroom/react/translation/get.translation.service.backend';

export default async function LoginRequiredPage() {
  const t = await getT();
  return (
    <div className="flex flex-col flex-1">
      <h1 className="font-heading text-[28px] leading-[34px] font-[650] tracking-[-0.02em] text-start text-newTextColor mb-[12px]">
        {t('login_required', 'Sign in required')}
      </h1>
      <p className="text-[14px] text-textItemBlur">
        {t(
          'login_to_use_the_wizard',
          'Login to use the wizard to generate API code'
        )}
      </p>
      <Link
        href="/auth/login"
        className="mt-[24px] h-[44px] rounded-[10px] bg-btnPrimary text-white text-[14px] font-[600] flex items-center justify-center hover:brightness-[1.15] transition-[filter]"
      >
        {t('sign_in', 'Sign In')}
      </Link>
    </div>
  );
}
