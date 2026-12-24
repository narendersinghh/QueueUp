'use client';

import { ComponentProps, FC, useState } from 'react';
import clsx from 'clsx';
import { Input } from '@gitroom/react/form/input';
import { useT } from '@gitroom/react/translation/get.transation.service.client';

export const PasswordInput: FC<ComponentProps<typeof Input>> = ({
  className,
  ...props
}) => {
  const t = useT();
  const [showPassword, setShowPassword] = useState(false);

  return (
    <div className="relative">
      <Input
        {...props}
        type={showPassword ? 'text' : 'password'}
        autoCapitalize="none"
        spellCheck={false}
        className={clsx('[&>input]:!pe-[64px]', className)}
      />
      <button
        type="button"
        onClick={() => setShowPassword(!showPassword)}
        aria-label={
          showPassword
            ? t('hide_password', 'Hide password')
            : t('show_password', 'Show password')
        }
        className="absolute end-[4px] top-[28px] h-[32px] px-[10px] rounded-[8px] text-[13px] font-[500] text-textItemBlur hover:text-newTextColor outline-none focus-visible:ring-2 focus-visible:ring-btnPrimary"
      >
        {showPassword ? t('hide', 'Hide') : t('show_the_password', 'Show')}
      </button>
    </div>
  );
};
