'use client';

import {
  DetailedHTMLProps,
  FC,
  forwardRef,
  SelectHTMLAttributes,
  useMemo,
} from 'react';
import { clsx } from 'clsx';
import { useFormContext } from 'react-hook-form';
import { RegisterOptions } from 'react-hook-form/dist/types/validator';
import { TranslatedLabel } from '../translation/translated-label';

// the native arrow differs per browser, draw our own
const chevron = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%238b91a5' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E")`;

export const Select: FC<
  DetailedHTMLProps<
    SelectHTMLAttributes<HTMLSelectElement>,
    HTMLSelectElement
  > & {
    error?: any;
    extraForm?: RegisterOptions<any>;
    disableForm?: boolean;
    label: string;
    name: string;
    hideErrors?: boolean;
    translationKey?: string;
    translationParams?: Record<string, string | number>;
  }
> = forwardRef((props, ref) => {
  const {
    label,
    className,
    hideErrors,
    disableForm,
    error,
    extraForm,
    translationKey,
    translationParams,
    ...rest
  } = props;
  const form = useFormContext();
  const err = useMemo(() => {
    if (error) return error;
    if (!form || !form.formState.errors[props?.name!]) return;
    return form?.formState?.errors?.[props?.name!]?.message! as string;
  }, [form?.formState?.errors?.[props?.name!]?.message, error]);
  return (
    <div className={clsx('flex flex-col', label ? 'gap-[6px]' : '')}>
      <div
        className={clsx(
          'text-[13px] leading-[18px] font-[500] text-newTextColor',
          !label && 'hidden'
        )}
      >
        <TranslatedLabel
          label={label}
          translationKey={translationKey}
          translationParams={translationParams}
        />
      </div>
      <select
        ref={ref}
        {...(disableForm ? {} : form.register(props.name, extraForm))}
        className={clsx(
          'h-[40px] bg-newBgColorInner ps-[12px] pe-[36px] outline-none border-newBorder border rounded-[10px] text-[14px] text-newTextColor appearance-none cursor-pointer bg-no-repeat bg-[length:16px_16px] bg-[position:right_12px_center] rtl:bg-[position:left_12px_center] transition-[border-color,box-shadow] duration-150 hover:border-newSep focus:!border-btnPrimary focus:ring-[3px] focus:ring-brand-blue/15 dark:focus:ring-brand-blue/30 disabled:opacity-60 disabled:cursor-default',
          className
        )}
        {...rest}
        style={{ backgroundImage: chevron, ...rest.style }}
      />
      {!hideErrors && (
        <div className="text-red-600 dark:text-red-400 text-[12px] leading-[16px]">{err || <>&nbsp;</>}</div>
      )}
    </div>
  );
});
