'use client';

import { FC, useCallback, useEffect, useState } from 'react';
import { useSettings } from '@gitroom/frontend/components/launches/helpers/use.values';
import { useCustomProviderFunction } from '@gitroom/frontend/components/launches/helpers/use.custom.provider.function';
import { useT } from '@gitroom/react/translation/get.transation.service.client';

interface LocationResult {
  id: string;
  name: string;
  address: string;
  link: string;
}

interface SelectedLocation {
  id: string;
  name: string;
}

// A place is a Facebook Page with a location: searched through the provider's
// locationSearch tool, or given by its Page ID when the search is not
// available (Facebook needs a feature the app may not have, or the channel
// has no Facebook token)
export const FacebookLocationSelector: FC<{
  name: string;
  label: string;
  searchable?: boolean;
  onChange: (event: {
    target: {
      value: SelectedLocation | undefined;
      name: string;
    };
  }) => void;
}> = (props) => {
  const { onChange, name, label, searchable = true } = props;
  const t = useT();
  const { getValues } = useSettings();
  const customFunc = useCustomProviderFunction();
  const [value, setValue] = useState<SelectedLocation | undefined>();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<LocationResult[]>([]);
  const [loading, setLoading] = useState(false);

  const pageId = /^\d+$/.test(query.trim()) ? query.trim() : '';

  useEffect(() => {
    const settings = getValues()[name];
    if (settings?.id) {
      setValue(settings);
    }
  }, []);

  const emit = useCallback(
    (newValue: SelectedLocation | undefined) => {
      setValue(newValue);
      onChange({
        target: {
          value: newValue,
          name,
        },
      });
    },
    [onChange, name]
  );

  useEffect(() => {
    if (!open || !searchable || pageId || query.trim().length < 2) {
      setResults([]);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    const search = setTimeout(async () => {
      try {
        const list = await customFunc.get('locationSearch', {
          q: query.trim(),
        });
        if (!cancelled) {
          setResults(Array.isArray(list) ? list : []);
        }
      } catch (err) {
        if (!cancelled) {
          setResults([]);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }, 500);
    return () => {
      cancelled = true;
      clearTimeout(search);
    };
  }, [query, open, searchable, pageId]);

  const select = useCallback(
    (location: SelectedLocation) => {
      setOpen(false);
      setQuery('');
      emit({ id: location.id, name: location.name });
    },
    [emit]
  );

  const removeLocation = useCallback(() => {
    emit(undefined);
  }, [emit]);

  return (
    // data-setting: the editor's "Add location" shortcut finds it
    <div className="flex flex-col gap-[6px]" data-setting="location">
      <div className="flex items-center gap-[6px] text-[14px]">
        {label}
        <svg
          data-tooltip-id="tooltip"
          data-tooltip-class-name="!max-w-[400px] break-words"
          data-tooltip-content={t(
            'meta_location_help',
            'A location is a Facebook Page that has an address. If the search finds nothing, open the place on Facebook and type its numeric Page ID.'
          )}
          className="cursor-help text-textItemBlur"
          xmlns="http://www.w3.org/2000/svg"
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="12" cy="12" r="10" />
          <path d="M12 16v-4" />
          <path d="M12 8h.01" />
        </svg>
      </div>
      {value?.id ? (
        <div className="flex items-center gap-[12px] bg-newBgColorInner border-newTableBorder border rounded-[8px] p-[12px]">
          <div className="flex-1 flex flex-col">
            <div className="text-[14px]">{value.name}</div>
            {value.name !== value.id && (
              <div className="text-[12px] opacity-70">{value.id}</div>
            )}
          </div>
          <div
            className="cursor-pointer text-[14px] opacity-70 hover:opacity-100"
            onClick={removeLocation}
          >
            X
          </div>
        </div>
      ) : !open ? (
        <div>
          <div
            className="h-[42px] px-[16px] inline-flex items-center cursor-pointer bg-btnSimple hover:bg-btnHover border-btnBorder border rounded-[8px] text-[14px]"
            onClick={() => setOpen(true)}
          >
            {t('meta_add_location', 'Add location')}
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-[6px]">
          <div className="flex gap-[6px]">
            <div className="flex-1 h-[42px] bg-newBgColorInner border-newTableBorder border rounded-[8px] flex items-center">
              <input
                className="h-full w-full bg-transparent outline-none px-[16px] text-[14px] text-textColor placeholder-textColor"
                placeholder={
                  searchable
                    ? t(
                        'meta_search_location',
                        'Search a place, or type its Facebook Page ID'
                      )
                    : t(
                        'meta_location_page_id',
                        'Facebook Page ID of the place'
                      )
                }
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <div
              className="h-[42px] px-[16px] flex items-center cursor-pointer bg-btnSimple hover:bg-btnHover border-btnBorder border rounded-[8px] text-[14px]"
              onClick={() => {
                setOpen(false);
                setQuery('');
              }}
            >
              {t('cancel', 'Cancel')}
            </div>
          </div>
          <div className="max-h-[250px] overflow-y-auto flex flex-col bg-newBgColorInner border-newTableBorder border rounded-[8px]">
            {!!pageId && (
              <div
                className="flex flex-col p-[8px] hover:bg-newTableBorder cursor-pointer"
                onClick={() => select({ id: pageId, name: pageId })}
              >
                <div className="text-[14px]">
                  {t('meta_use_page_id', 'Use Page ID')} {pageId}
                </div>
              </div>
            )}
            {loading ? (
              <div className="p-[12px] text-[14px] opacity-70">
                {t('loading', 'Loading...')}
              </div>
            ) : results.length ? (
              results.map((location) => (
                <div
                  key={location.id}
                  className="flex flex-col p-[8px] hover:bg-newTableBorder cursor-pointer"
                  onClick={() => select(location)}
                >
                  <div className="text-[14px]">{location.name}</div>
                  {!!location.address && (
                    <div className="text-[12px] opacity-70">
                      {location.address}
                    </div>
                  )}
                </div>
              ))
            ) : (
              !pageId && (
                <div className="p-[12px] text-[14px] opacity-70">
                  {searchable && query.trim().length >= 2
                    ? t(
                        'meta_no_location_found',
                        'No place found, you can type the numeric Facebook Page ID of the place instead'
                      )
                    : searchable
                    ? t(
                        'meta_type_location',
                        'Type the name of a place or its Facebook Page ID'
                      )
                    : t(
                        'meta_type_location_page_id',
                        'Type the numeric ID of a Facebook Page that has an address'
                      )}
                </div>
              )
            )}
          </div>
        </div>
      )}
    </div>
  );
};
