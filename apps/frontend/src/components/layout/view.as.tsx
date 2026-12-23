'use client';

import { FC, useCallback, useState } from 'react';
import { useVariables } from '@gitroom/react/helpers/variable.context';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { setCookie } from '@gitroom/frontend/components/layout/layout.context';
import { useUser } from '@gitroom/frontend/components/layout/user.context';
import { useSettingsRequest } from '@gitroom/frontend/components/settings/use.settings.request';

// Opens the app as a member of the workspace sees it, or the own view again
export const useViewAs = () => {
  const request = useSettingsRequest();
  const { isSecured } = useVariables();
  const t = useT();
  return useCallback(
    async (id: string | null) => {
      const changed = await request(
        '/user/view-as',
        { method: 'POST', body: JSON.stringify({ id }) },
        t('could_not_change_view', 'The view could not be changed, try again')
      );
      if (!changed) {
        return false;
      }
      if (!isSecured) {
        setCookie('viewas', id || '', id ? 1 : -10);
      }
      // everything on the page belongs to the other view
      window.location.href = id ? '/home' : '/settings?tab=teams';
      return true;
    },
    [isSecured, t]
  );
};

export const ViewAsBar: FC = () => {
  const t = useT();
  const user = useUser();
  const viewAs = useViewAs();
  const [loading, setLoading] = useState(false);
  const back = useCallback(async () => {
    setLoading(true);
    if (!(await viewAs(null))) {
      setLoading(false);
    }
  }, [viewAs]);

  if (!user?.viewedBy) {
    return null;
  }

  return (
    <div
      role="status"
      className="bg-[#f5d708] text-black min-h-[52px] px-[16px] py-[8px] mobile:px-[12px] flex justify-center items-center gap-[12px] text-[13px] leading-[18px]"
    >
      <div className="min-w-0">
        <span className="font-[600]">
          {t('viewing_as', 'You see QueueUp as {{name}}', {
            name: user.name || user.email,
            interpolation: { escapeValue: false },
          })}
        </span>
        <span className="mobile:hidden">
          {' · '}
          {t('viewing_as_hint', 'What you do here is done in their name.')}
        </span>
      </div>
      <button
        type="button"
        onClick={back}
        disabled={loading}
        className="h-[32px] px-[12px] rounded-[8px] bg-black text-white font-[600] whitespace-nowrap shrink-0 cursor-pointer hover:opacity-80 disabled:opacity-60 transition-opacity"
      >
        {t('back_to_my_view', 'Back to my view')}
      </button>
    </div>
  );
};
