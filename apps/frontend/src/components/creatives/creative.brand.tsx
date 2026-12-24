'use client';

import React, { FC, useCallback, useRef, useState } from 'react';
import { useSWRConfig } from 'swr';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { Button } from '@gitroom/react/form/button';
import { Select } from '@gitroom/react/form/select';
import { useToaster } from '@gitroom/react/toaster/toaster';
import { CreativeUploader } from '@gitroom/frontend/components/creatives/creative.uploader';
import { Field } from '@gitroom/frontend/components/creatives/creative.form';
import { CreativeIcon } from '@gitroom/frontend/components/creatives/creatives.ui';
import {
  ClientBrand,
  CreativeMedia,
  useCreativeAction,
} from '@gitroom/frontend/components/creatives/use.creatives';

const MAX_COLORS = 6;

export interface BrandDraft {
  logo: CreativeMedia | null;
  logoDark: CreativeMedia | null;
  colors: string[];
  headingFont: string | null;
  textFont: string | null;
}

const FontSelect: FC<{
  label: string;
  brand: ClientBrand;
  value: string | null;
  onChange: (font: string | null) => void;
}> = ({ label, brand, value, onChange }) => {
  const t = useT();
  const own = brand.fonts
    .map((p) => p.family)
    .filter((family, index, list) => list.indexOf(family) === index);
  return (
    <Field label={label}>
      <Select
        name={label}
        label=""
        disableForm={true}
        hideErrors={true}
        aria-label={label}
        value={value || ''}
        onChange={(e: any) => onChange(e.target.value || null)}
      >
        <option value="">{t('font_automatic', 'Automatic')}</option>
        {!!own.length && (
          <optgroup label={t('fonts_of_client', 'Uploaded for this client')}>
            {own.map((font) => (
              <option key={font} value={font}>
                {font}
              </option>
            ))}
          </optgroup>
        )}
        <optgroup label={t('google_fonts', 'Google fonts')}>
          {brand.defaultFonts
            .filter((font) => !own.includes(font))
            .map((font) => (
              <option key={font} value={font}>
                {font}
              </option>
            ))}
        </optgroup>
      </Select>
    </Field>
  );
};

// the font files of the client, saved right away
const FontFiles: FC<{ client: string; brand: ClientBrand }> = ({
  client,
  brand,
}) => {
  const t = useT();
  const fetch = useFetch();
  const toaster = useToaster();
  const save = useCreativeAction();
  const { mutate } = useSWRConfig();
  const input = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(false);

  const upload = useCallback(
    async (files: File[]) => {
      setLoading(true);
      for (const file of files) {
        const body = new FormData();
        body.append('file', file);
        const response = await fetch(`/creatives/clients/${client}/fonts`, {
          method: 'POST',
          body,
        }).catch((): undefined => undefined);
        if (!response?.ok) {
          const { message } =
            (await response?.json().catch((): undefined => undefined)) || {};
          toaster.show(
            response?.status === 413
              ? t('font_too_large', 'A font file can be up to 5 MB')
              : message ||
                  t('font_not_saved', 'The font could not be saved, try again'),
            'warning'
          );
          break;
        }
      }
      await mutate(`/creatives/clients/${client}/brand`);
      setLoading(false);
    },
    [client, fetch, mutate, toaster, t]
  );

  return (
    <Field
      label={t('font_files', 'Font files')}
      optional={true}
      hint={t(
        'font_files_hint',
        'TTF, OTF, WOFF or WOFF2. Add one file for each weight, like Regular and Bold. Only upload fonts you may use.'
      )}
    >
      <div className="flex flex-wrap items-center gap-[8px]">
        {brand.fonts.map((font) => {
          const name = [
            font.family,
            font.weight === '100 900'
              ? t('font_all_weights', 'all weights')
              : font.weight,
            ...(font.italic ? [t('font_italic', 'italic')] : []),
          ].join(' · ');
          return (
            <span
              key={font.id}
              className="h-[36px] ps-[12px] pe-[4px] max-w-full rounded-[10px] border border-newBorder flex items-center gap-[6px] text-[13px] text-newTextColor"
            >
              <span className="truncate">{name}</span>
              <button
                type="button"
                aria-label={`${t('remove', 'Remove')} ${name}`}
                onClick={() =>
                  save('DELETE', `/clients/${client}/fonts/${font.id}`)
                }
                className="w-[28px] h-[28px] shrink-0 rounded-[8px] flex items-center justify-center text-textItemBlur hover:text-newTextColor hover:bg-boxHover"
              >
                <CreativeIcon name="close" size={14} />
              </button>
            </span>
          );
        })}
        <input
          ref={input}
          type="file"
          multiple={true}
          accept=".ttf,.otf,.woff,.woff2"
          aria-label={t('upload_font', 'Upload a font')}
          className="hidden"
          onChange={(e) => {
            const files = Array.from(e.target.files || []);
            e.target.value = '';
            upload(files);
          }}
        />
        <Button
          secondary={true}
          className="!h-[36px]"
          loading={loading}
          onClick={() => input.current?.click()}
        >
          {t('upload_font', 'Upload a font')}
        </Button>
      </div>
    </Field>
  );
};

// What designs made with AI follow
export const BrandFields: FC<{
  client: string;
  brand: ClientBrand;
  value: BrandDraft;
  onChange: (change: Partial<BrandDraft>) => void;
  onUploading: (uploading: boolean) => void;
}> = ({ client, brand, value, onChange, onUploading }) => {
  const t = useT();
  const { colors } = value;
  // saving waits until both logos are there
  const uploads = useRef({ logo: false, logoDark: false });
  const uploadingOf = (name: 'logo' | 'logoDark') => (uploading: boolean) => {
    uploads.current[name] = uploading;
    onUploading(uploads.current.logo || uploads.current.logoDark);
  };
  return (
    <>
      <Field
        label={t('logo_light', 'Logo for light backgrounds')}
        optional={true}
      >
        <CreativeUploader
          value={value.logo ? [value.logo] : []}
          // a new file takes the place of the old one
          onChange={(list) => onChange({ logo: list[list.length - 1] || null })}
          onUploading={uploadingOf('logo')}
          imagesOnly={true}
          single={true}
          background="!bg-white p-[8px]"
        />
      </Field>
      <Field
        label={t('logo_dark', 'Logo for dark backgrounds')}
        optional={true}
        hint={t(
          'logo_dark_hint',
          'Usually the white version. Each design gets the logo that is easier to read on it.'
        )}
      >
        <CreativeUploader
          value={value.logoDark ? [value.logoDark] : []}
          onChange={(list) =>
            onChange({ logoDark: list[list.length - 1] || null })
          }
          onUploading={uploadingOf('logoDark')}
          imagesOnly={true}
          single={true}
          background="!bg-black p-[8px]"
          second={true}
        />
      </Field>
      <Field label={t('brand_colors', 'Brand colours')} optional={true}>
        <div className="flex flex-wrap items-center gap-[8px]">
          {colors.map((color, index) => (
            <span
              key={index}
              className="h-[36px] ps-[6px] pe-[4px] rounded-[10px] border border-newBorder flex items-center gap-[6px] text-[13px] text-newTextColor"
            >
              <input
                type="color"
                aria-label={`${t('brand_color', 'Colour')} ${index + 1}`}
                value={color}
                onChange={(e) =>
                  onChange({
                    colors: colors.map((p, i) =>
                      i === index ? e.target.value : p
                    ),
                  })
                }
                className="w-[26px] h-[26px] rounded-[6px] bg-transparent cursor-pointer"
              />
              <input
                type="text"
                aria-label={`${t('brand_color_code', 'Colour code')} ${
                  index + 1
                }`}
                defaultValue={color}
                // the picker changes it as well
                key={color}
                maxLength={7}
                onBlur={(e) => {
                  const code = `#${e.target.value.replace(/[^0-9a-f]/gi, '')}`;
                  if (code.length !== 7) {
                    e.target.value = color;
                    return;
                  }
                  onChange({
                    colors: colors.map((p, i) =>
                      i === index ? code.toLowerCase() : p
                    ),
                  });
                }}
                className="w-[68px] bg-transparent outline-none uppercase tabular-nums"
              />
              <button
                type="button"
                aria-label={`${t('remove', 'Remove')} ${color}`}
                onClick={() =>
                  onChange({ colors: colors.filter((_, i) => i !== index) })
                }
                className="w-[28px] h-[28px] rounded-[8px] flex items-center justify-center text-textItemBlur hover:text-newTextColor hover:bg-boxHover"
              >
                <CreativeIcon name="close" size={14} />
              </button>
            </span>
          ))}
          {colors.length < MAX_COLORS && (
            <Button
              secondary={true}
              className="!h-[36px]"
              onClick={() => onChange({ colors: [...colors, '#101ec5'] })}
            >
              {t('add_color', 'Add a colour')}
            </Button>
          )}
        </div>
      </Field>
      <div className="grid grid-cols-2 gap-[16px] mobile:grid-cols-1">
        <FontSelect
          label={t('heading_font', 'Font for headings')}
          brand={brand}
          value={value.headingFont}
          onChange={(headingFont) => onChange({ headingFont })}
        />
        <FontSelect
          label={t('text_font', 'Font for other text')}
          brand={brand}
          value={value.textFont}
          onChange={(textFont) => onChange({ textFont })}
        />
      </div>
      <FontFiles client={client} brand={brand} />
    </>
  );
};
