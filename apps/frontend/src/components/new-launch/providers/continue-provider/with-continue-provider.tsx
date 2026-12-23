'use client';

import { FC, ReactNode, useCallback, useMemo, useState } from 'react';
import useSWR from 'swr';
import clsx from 'clsx';
import { Button } from '@gitroom/react/form/button';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { useCustomProviderFunction } from '@gitroom/frontend/components/launches/helpers/use.custom.provider.function';

const SWR_OPTIONS = {
  refreshWhenHidden: false,
  refreshWhenOffline: false,
  revalidateOnFocus: false,
  revalidateIfStale: false,
  revalidateOnMount: true,
  revalidateOnReconnect: false,
  refreshInterval: 0,
};

export interface ContinueProviderProps {
  onSave: (data: any) => Promise<void>;
  // hidden: channels of another provider, the backend refuses to save them
  existingId: string[];
  // already channels of this provider: shown as connected, picking one
  // reconnects that channel instead of adding another
  connectedId?: string[];
  // the connected ones that lost their login
  brokenId?: string[];
  initialData?: any[];
  isSaving?: boolean;
  // Shows a "Back to QueueUp" button in the empty state — used by the
  // full-page OAuth landing flow, which has no dialog to close
  onBack?: () => void;
}

export interface EmptyStateMessage {
  key: string;
  text: string;
}

export interface DisabledItemMessage {
  caption: EmptyStateMessage;
  tooltip: EmptyStateMessage;
}

export interface ContinueProviderConfig<TItem, TSelection> {
  endpoint: string;
  swrKey: string;
  titleKey: string;
  titleDefault: string;
  emptyStateMessages: EmptyStateMessage[];
  // Returns why an item can't be selected (rendered muted with a caption
  // and an info tooltip), or undefined when it is selectable
  getDisabledMessage?: (item: TItem) => DisabledItemMessage | undefined;
  getSelectionValue: (item: TItem) => TSelection;
  transformSaveData: (selection: TSelection) => any;
  renderItem: (item: TItem, isSelected: boolean) => ReactNode;
  isSelected: (item: TItem, selection: TSelection | null) => boolean;
  getItemId: (item: TItem) => string;
  // several pages can be picked with one login, saved as { pages: [...] }
  multiple?: boolean;
}

export function withContinueProvider<TItem, TSelection>(
  config: ContinueProviderConfig<TItem, TSelection>
): FC<ContinueProviderProps> {
  const {
    endpoint,
    swrKey,
    titleKey,
    titleDefault,
    emptyStateMessages,
    getDisabledMessage,
    getSelectionValue,
    transformSaveData,
    renderItem,
    isSelected,
    getItemId,
    multiple,
  } = config;

  return function ContinueProviderComponent(props: ContinueProviderProps) {
    const {
      onSave,
      existingId,
      connectedId,
      brokenId,
      initialData,
      isSaving,
      onBack,
    } = props;
    const call = useCustomProviderFunction();
    const t = useT();
    const [selection, setSelection] = useState<TSelection | null>(null);
    // the picks of a multi-select picker, in the order they were picked
    const [picked, setPicked] = useState<TSelection[]>([]);
    const selected = useCallback(
      (item: TItem) =>
        multiple
          ? picked.some((value) => isSelected(item, value))
          : isSelected(item, selection),
      [picked, selection]
    );

    const loadData = useCallback(async () => {
      // Skip fetch if initial data was provided
      if (initialData) {
        return initialData;
      }
      try {
        return await call.get(endpoint);
      } catch (e) {
        // Handle error silently
      }
    }, [initialData]);

    const { data, isLoading } = useSWR(
      initialData ? null : swrKey,
      loadData,
      SWR_OPTIONS
    );

    const resolvedData = initialData || (Array.isArray(data) ? data : []);

    const handleSelect = useCallback(
      (item: TItem) => () => {
        if (!multiple) {
          setSelection(getSelectionValue(item));
          return;
        }
        setPicked((list) =>
          list.some((value) => isSelected(item, value))
            ? list.filter((value) => !isSelected(item, value))
            : [...list, getSelectionValue(item)]
        );
      },
      []
    );

    const handleSave = useCallback(async () => {
      if (multiple) {
        if (picked.length) {
          await onSave({ pages: picked.map(transformSaveData) });
        }
        return;
      }
      if (selection) {
        await onSave(transformSaveData(selection));
      }
    }, [onSave, selection, picked]);

    const filteredData = useMemo(() => {
      return (
        (resolvedData as TItem[])?.filter(
          (item) => !existingId.includes(getItemId(item))
        ) || []
      );
    }, [resolvedData, existingId]);

    const brokenItems = useMemo(
      () =>
        filteredData.filter(
          (item) =>
            !getDisabledMessage?.(item) && !!brokenId?.includes(getItemId(item))
        ),
      [filteredData, brokenId]
    );

    // adds the broken channels to what is already picked
    const selectBroken = useCallback(() => {
      setPicked((list) => [
        ...list,
        ...brokenItems
          .filter((item) => !list.some((value) => isSelected(item, value)))
          .map(getSelectionValue),
      ]);
    }, [brokenItems]);

    const hasDisabled = useMemo(
      () => filteredData.some((item) => !!getDisabledMessage?.(item)),
      [filteredData]
    );

    if (!isLoading && !resolvedData?.length) {
      return (
        <div className="text-center flex flex-col justify-center items-center text-[18px] leading-[26px] h-[300px]">
          {emptyStateMessages.map((msg, index) => (
            <span key={msg.key}>
              {t(msg.key, msg.text)}
              {index < emptyStateMessages.length - 1 && (
                <>
                  <br />
                  <br />
                </>
              )}
            </span>
          ))}
          {!!onBack && (
            <div className="mt-[24px]">
              <Button type="button" onClick={onBack}>
                {t('back_to_queueup', 'Back to QueueUp')}
              </Button>
            </div>
          )}
        </div>
      );
    }

    // the picked ones are already channels: saving reconnects them
    const pickedItems = filteredData.filter((item) => selected(item));
    const reconnects =
      !!pickedItems.length &&
      pickedItems.every((item) => !!connectedId?.includes(getItemId(item)));

    return (
      <div className="flex flex-col gap-[20px]">
        <div className="flex flex-col gap-[4px]">
          <div className="text-[14px] font-[600]">
            {t(titleKey, titleDefault)}
          </div>
          {multiple && (
            <div className="text-[12px] text-textItemBlur">
              {t(
                'select_pages_multiple',
                'Pick one or more, each one becomes its own channel'
              )}
            </div>
          )}
          {multiple && !!brokenItems.length && (
            <div className="mt-[8px]">
              <Button
                type="button"
                secondary={true}
                disabled={
                  isSaving || brokenItems.every((item) => selected(item))
                }
                onClick={selectBroken}
              >
                {`${t('select_all_broken', 'Select all broken')} (${
                  brokenItems.length
                })`}
              </Button>
            </div>
          )}
        </div>
        <div className="grid grid-cols-3 mobile:grid-cols-2 justify-items-center select-none cursor-pointer gap-[10px]">
          {filteredData.map((item) => {
            const disabled = getDisabledMessage?.(item);
            const connected =
              !disabled && !!connectedId?.includes(getItemId(item));
            const broken = connected && !!brokenId?.includes(getItemId(item));
            return (
              <div
                key={getItemId(item)}
                className={clsx(
                  'flex flex-col w-full min-w-0 text-center gap-[10px] border p-[10px] rounded-[10px] text-[14px] break-words transition-colors [&_img]:mx-auto [&_img]:rounded-[8px]',
                  disabled
                    ? 'border-btnBorder opacity-50 cursor-not-allowed'
                    : 'hover:bg-boxHover',
                  selected(item)
                    ? 'bg-boxFocused border-btnPrimary ring-[3px] ring-boxFocused'
                    : !disabled && 'border-btnBorder'
                )}
                role="button"
                tabIndex={disabled ? -1 : 0}
                aria-pressed={selected(item)}
                aria-disabled={!!disabled}
                onClick={disabled ? undefined : handleSelect(item)}
                onKeyDown={(e) => {
                  if (!disabled && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    handleSelect(item)();
                  }
                }}
              >
                {renderItem(item, selected(item))}
                {connected && (
                  <div className="flex justify-center">
                    <span
                      className={clsx(
                        'h-[22px] px-[8px] mobile:px-[5px] rounded-full text-[12px] font-[600] flex items-center gap-[4px]',
                        broken
                          ? 'bg-red-500/15 text-red-600 dark:text-red-400'
                          : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                      )}
                      data-tooltip-id="tooltip"
                      data-tooltip-place="bottom"
                      data-tooltip-content={
                        broken
                          ? t(
                              'reconnect_needed_tooltip',
                              'This channel lost its login and cannot publish. Select it to reconnect it.'
                            )
                          : t(
                              'already_connected_tooltip',
                              'Already a channel in this workspace. Selecting it reconnects that channel instead of adding a new one.'
                            )
                      }
                    >
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        width="12"
                        height="12"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        {broken ? (
                          <path d="M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" />
                        ) : (
                          <polyline points="20 6 9 17 4 12" />
                        )}
                      </svg>
                      <span className={clsx(!broken && 'mobile:sr-only')}>
                        {broken
                          ? t('reconnect_needed', 'Reconnect')
                          : t('already_connected', 'Connected')}
                      </span>
                    </span>
                  </div>
                )}
                {!!disabled && (
                  <div className="flex items-center justify-center gap-[6px] text-[12px]">
                    <span>
                      {t(disabled.caption.key, disabled.caption.text)}
                    </span>
                    <button
                      type="button"
                      className="cursor-pointer"
                      data-tooltip-id="tooltip"
                      data-tooltip-place="bottom"
                      data-tooltip-content={t(
                        disabled.tooltip.key,
                        disabled.tooltip.text
                      )}
                    >
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        width="16"
                        height="16"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <circle cx="12" cy="12" r="10" />
                        <line x1="12" y1="16" x2="12" y2="12" />
                        <line x1="12" y1="8" x2="12.01" y2="8" />
                      </svg>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <div className="flex gap-[10px]">
          <Button
            disabled={(multiple ? !picked.length : !selection) || isSaving}
            loading={isSaving}
            onClick={handleSave}
          >
            {reconnects ? t('reconnect', 'Reconnect') : t('save', 'Save')}
            {multiple && picked.length > 1 ? ` (${picked.length})` : ''}
          </Button>
          {!!onBack && (
            <Button type="button" secondary={true} onClick={onBack}>
              {hasDisabled
                ? t('back_to_queueup', 'Back to QueueUp')
                : t('cancel', 'Cancel')}
            </Button>
          )}
        </div>
      </div>
    );
  };
}
