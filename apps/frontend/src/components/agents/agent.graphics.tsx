'use client';

import React, { FC, useCallback, useEffect, useState } from 'react';
import clsx from 'clsx';
import { useClickOutside } from '@mantine/hooks';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { useDesignSetup } from '@gitroom/frontend/components/creatives/use.creatives';
import { useCanva } from '@gitroom/frontend/components/canva/use.canva';
import { CreativeIcon } from '@gitroom/frontend/components/creatives/creatives.ui';

const STORAGE_KEY = 'agent-graphics';

export type Graphics = 'auto' | 'design' | 'picture' | 'canva';

// what the assistant reads with every message, it chooses itself without it
export const graphicsLine = (graphics: Graphics) =>
  graphics === 'design'
    ? 'The user wants graphics designed: use designImageTool with photo false, not generateImageTool\n'
    : graphics === 'picture'
    ? 'The user wants AI pictures: use generateImageTool, not designImageTool\n'
    : graphics === 'canva'
    ? 'The user wants graphics made in Canva: use the Canva tools\n'
    : '';

export const useGraphics = () => {
  const { data } = useDesignSetup();
  const { data: canva } = useCanva();
  const setup = data && {
    ...data,
    canva: !!canva?.connected,
    canvaConfigured: !!canva?.configured,
  };
  const [saved, setSaved] = useState<Graphics>('auto');

  useEffect(() => {
    try {
      const value = localStorage.getItem(STORAGE_KEY);
      if (value === 'design' || value === 'picture' || value === 'canva') {
        setSaved(value);
      }
    } catch (err) {}
  }, []);

  const setGraphics = useCallback((value: Graphics) => {
    setSaved(value);
    try {
      localStorage.setItem(STORAGE_KEY, value);
    } catch (err) {}
  }, []);

  return {
    setup,
    setGraphics,
    // a way that is not set up anymore can't be asked for
    graphics:
      saved !== 'auto' && setup && !setup[saved] ? ('auto' as const) : saved,
  };
};

// How the assistant makes graphics: it chooses, or always one way
export const GraphicsPicker: FC<
  ReturnType<typeof useGraphics> & { className: string; disabled?: boolean }
> = ({ setup, graphics, setGraphics, className, disabled }) => {
  const t = useT();
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const ref = useClickOutside(close);

  useEffect(() => {
    if (!open) {
      return;
    }
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && close();
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [open, close]);

  if (!setup?.design && !setup?.picture && !setup?.canva) {
    return null;
  }

  const notSetUp = t('not_set_up', 'Not set up yet');
  const options: {
    value: Graphics;
    label: string;
    hint: string;
    disabled?: boolean;
  }[] = [
    {
      value: 'auto',
      label: t('design_method_auto', 'Automatic'),
      hint: t('agent_graphics_auto', 'The assistant chooses what fits best'),
    },
    {
      value: 'design',
      label: t('design_method_design', 'Design'),
      hint: setup.design
        ? t('agent_graphics_design', 'Sharp texts, logo and brand colours')
        : notSetUp,
      disabled: !setup.design,
    },
    {
      value: 'picture',
      label: t('design_method_picture', 'AI picture'),
      hint: setup.picture
        ? t('agent_graphics_picture', 'Realistic photos and illustrations')
        : notSetUp,
      disabled: !setup.picture,
    },
    ...(setup.canvaConfigured
      ? [
          {
            value: 'canva' as const,
            label: 'Canva',
            hint: setup.canva
              ? t(
                  'agent_graphics_canva',
                  'From your Canva templates, and editable in Canva'
                )
              : t(
                  'agent_graphics_canva_connect',
                  'Connect Canva in the media library first'
                ),
            disabled: !setup.canva,
          },
        ]
      : []),
  ];
  const label = `${t('graphics', 'Graphics')}: ${
    options.find((p) => p.value === graphics)?.label
  }`;

  return (
    <div ref={ref} className="relative shrink-0">
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={label}
        onClick={() => setOpen(!open)}
        className={clsx(
          className,
          'gap-[6px] px-[10px] text-[13px] font-[500]',
          open && 'bg-boxHover text-newTextColor'
        )}
      >
        <CreativeIcon name="sparkle" size={16} />
        <span className="mobile:hidden">{label}</span>
      </button>
      {open && (
        <div
          role="menu"
          aria-label={t('graphics', 'Graphics')}
          className="absolute z-[50] start-0 bottom-[calc(100%+8px)] w-[280px] p-[6px] rounded-[14px] bg-newBgColorInner border border-newBorder shadow-menu text-newTextColor"
        >
          {options.map((option) => (
            <button
              key={option.value}
              type="button"
              role="menuitemradio"
              aria-checked={option.value === graphics}
              disabled={option.disabled}
              onClick={() => {
                setGraphics(option.value);
                close();
              }}
              className="w-full px-[10px] py-[8px] rounded-[9px] flex items-center gap-[10px] text-start hover:bg-boxHover disabled:opacity-50 disabled:pointer-events-none"
            >
              <span className="flex-1 min-w-0">
                <span className="block text-[14px] leading-[20px] font-[600]">
                  {option.label}
                </span>
                <span className="block text-[12px] leading-[17px] text-textItemBlur">
                  {option.hint}
                </span>
              </span>
              {option.value === graphics && (
                <CreativeIcon
                  name="check"
                  size={16}
                  className="text-textItemFocused"
                />
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
