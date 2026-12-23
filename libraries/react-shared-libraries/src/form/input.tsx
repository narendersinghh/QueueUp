'use client';

import {
  DetailedHTMLProps,
  FC,
  InputHTMLAttributes,
  ReactNode,
  useEffect,
  useId,
  useMemo,
} from 'react';
import { clsx } from 'clsx';
import { useFormContext, useWatch } from 'react-hook-form';
import { TranslatedLabel } from '../translation/translated-label';

export const Input: FC<
  DetailedHTMLProps<InputHTMLAttributes<HTMLInputElement>, HTMLInputElement> & {
    removeError?: boolean;
    error?: any;
    disableForm?: boolean;
    customUpdate?: () => void;
    label: string;
    name: string;
    icon?: ReactNode;
    translationKey?: string;
    translationParams?: Record<string, string | number>;
  }
> = (props) => {
  const {
    label,
    icon,
    removeError,
    customUpdate,
    className,
    disableForm,
    error,
    translationKey,
    translationParams,
    ...rest
  } = props;
  const form = useFormContext();
  const id = useId();
  const err = useMemo(() => {
    if (error) return error;
    if (!form || !form.formState.errors[props?.name!]) return;
    return form?.formState?.errors?.[props?.name!]?.message! as string;
  }, [form?.formState?.errors?.[props?.name!]?.message, error]);
  const watch = customUpdate ? form?.watch(props.name) : null;
  useEffect(() => {
    if (customUpdate) {
      customUpdate();
    }
  }, [watch]);
  return (
    <div className="flex flex-col gap-[6px]">
      {!!label && (
        <label
          htmlFor={rest.id || id}
          className="text-[13px] leading-[18px] font-[500] text-newTextColor"
        >
          <TranslatedLabel
            label={label}
            translationKey={translationKey}
            translationParams={translationParams}
          />
        </label>
      )}
      <div
        className={clsx(
          'bg-newBgColorInner h-[40px] border-newBorder border rounded-[10px] text-newTextColor flex items-center justify-center transition-[border-color,box-shadow] duration-150 hover:border-newSep focus-within:!border-btnPrimary focus-within:ring-[3px] focus-within:ring-brand-blue/15 dark:focus-within:ring-brand-blue/30',
          className
        )}
      >
        {icon && (
          <div className="ps-[12px] text-textItemBlur flex items-center">
            {icon}
          </div>
        )}
        <input
          id={id}
          className={clsx(
            'h-full w-full min-w-0 bg-transparent outline-none flex-1 text-[14px] text-newTextColor placeholder:text-textItemBlur disabled:opacity-60',
            icon ? 'ps-[8px] pe-[12px]' : 'px-[12px]'
          )}
          {...(disableForm ? {} : form.register(props.name))}
          {...rest}
        />
      </div>
      {!removeError && (
        <div className="text-red-600 dark:text-red-400 text-[12px] leading-[16px]">{err || <>&nbsp;</>}</div>
      )}
    </div>
  );
};
