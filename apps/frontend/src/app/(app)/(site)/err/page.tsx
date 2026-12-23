import { Metadata } from 'next';
import { getT } from '@gitroom/react/translation/get.translation.service.backend';
export const metadata: Metadata = {
  title: 'Error',
  description: '',
};
export default async function Page() {
  const t = await getT();
  return (
    <div className="bg-newBgColor flex flex-1 items-center justify-center p-[24px] mobile:p-[16px]">
      <div className="w-full max-w-[460px] flex flex-col items-center text-center gap-[8px] px-[24px] py-[40px] bg-newBgColorInner border border-newBorder rounded-[12px] shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
        <div className="w-[40px] h-[40px] mb-[8px] rounded-[10px] bg-red-500/10 text-red-600 dark:text-red-400 flex items-center justify-center">
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx="12" cy="12" r="9" />
            <path d="M12 8v4M12 16h.01" />
          </svg>
        </div>
        <div className="font-heading text-[16px] font-[600] text-newTextColor">
          {t(
            'we_are_experiencing_some_difficulty_try_to_refresh_the_page',
            'We are experiencing some difficulty, try to refresh the page'
          )}
        </div>
        <a
          href="/"
          className="mt-[16px] h-[40px] px-[18px] inline-flex items-center rounded-[10px] bg-btnPrimary text-white text-[14px] font-[600] hover:brightness-[1.15]"
        >
          {t('back_to_queueup', 'Back to QueueUp')}
        </a>
      </div>
    </div>
  );
}
