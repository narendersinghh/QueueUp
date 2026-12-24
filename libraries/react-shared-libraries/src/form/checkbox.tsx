'use client';

import { forwardRef } from 'react';
import clsx from 'clsx';
import { useFormContext } from 'react-hook-form';
export const Checkbox = forwardRef<
  null,
  {
    checked?: boolean;
    disableForm?: boolean;
    name?: string;
    className?: string;
    label?: string;
    // what it is called when the text next to it is not its label
    'aria-label'?: string;
    onChange?: (event: {
      target: {
        name?: string;
        value: boolean;
      };
    }) => void;
    variant?: 'default' | 'hollow';
  }
>((props, ref: any) => {
  const { checked, className, label, disableForm, variant } = props;
  const form = useFormContext();
  const register = disableForm ? {} : form.register(props.name!);
  const watch = disableForm ? false : form.watch(props.name!);
  const val = watch || checked;

  // always the onChange of this render, an older one would undo other changes
  const changeStatus = () => {
    props?.onChange?.({
      target: {
        name: props.name!,
        value: !val,
      },
    });
    if (!disableForm) {
      // @ts-ignore
      register?.onChange?.({
        target: {
          name: props.name!,
          value: !val,
        },
      });
    }
  };
  return (
    <div className="flex items-center gap-[10px]">
      <div
        ref={ref}
        {...disableForm ? {} : form.register(props.name!)}
        onClick={changeStatus}
        onKeyDown={(e) => {
          if (e.key === ' ') {
            // the page would scroll
            e.preventDefault();
            changeStatus();
          }
        }}
        role="checkbox"
        tabIndex={0}
        aria-checked={!!val}
        aria-label={props['aria-label'] || label}
        className={clsx(
          'cursor-pointer rounded-[6px] select-none w-[20px] h-[20px] shrink-0 justify-center items-center flex border transition-colors duration-150',
          val
            ? variant === 'hollow'
              ? 'border-btnPrimary bg-newBgColorInner text-btnPrimary dark:text-white'
              : 'border-btnPrimary bg-btnPrimary text-white'
            : 'border-newSep bg-newBgColorInner hover:border-textItemBlur',
          className
        )}
      >
        {val && (
          <div>
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              width="14"
              height="14"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <polyline points="20 6 9 17 4 12"></polyline>
            </svg>
          </div>
        )}
      </div>
      {!!label && <div className="text-[14px]">{label}</div>}
    </div>
  );
});
