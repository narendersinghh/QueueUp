'use client';

import React, { FC, useState } from 'react';
import clsx from 'clsx';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import {
  CreativesFilters,
  CreativeStatus,
  CreativeSummary,
  useCreatives,
} from '@gitroom/frontend/components/creatives/use.creatives';
import {
  ChannelIcons,
  ClientChip,
  ClientName,
  CreativeIcon,
  DueDate,
  PublishDate,
  isVideo,
  MediaThumb,
  PersonAvatar,
  PlayBadge,
  StageDot,
  useStages,
} from '@gitroom/frontend/components/creatives/creatives.ui';

export const isFiltered = ({
  customer,
  mine,
  overdue,
  search,
}: CreativesFilters) => !!(customer || mine || overdue || search);

const CreativeCard: FC<{
  creative: CreativeSummary;
  onOpen: (id: string) => void;
}> = ({ creative, onOpen }) => {
  const t = useT();
  const cover = creative.media[0];
  const text = cover ? '' : creative.content || creative.brief;
  return (
    <button
      type="button"
      onClick={() => onOpen(creative.id)}
      className="w-full text-start rounded-[12px] border border-newBorder bg-newBgColorInner overflow-hidden flex flex-col hover:border-newSep hover:shadow-[0_4px_14px_rgba(16,24,40,0.1)] transition-[border-color,box-shadow] outline-none focus-visible:ring-2 focus-visible:ring-btnPrimary"
    >
      {!!cover && (
        <span className="relative block w-full aspect-[4/3] bg-newBgLineColor">
          <MediaThumb media={cover} className="absolute inset-0 object-top" />
          {isVideo(cover) && <PlayBadge />}
          {creative.media.length > 1 && (
            <span className="absolute top-[8px] end-[8px] h-[22px] px-[7px] rounded-[7px] bg-black/60 text-white text-[12px] font-[600] flex items-center gap-[4px]">
              <CreativeIcon name="copy" size={12} />
              {creative.media.length}
            </span>
          )}
        </span>
      )}
      <span className="flex flex-col gap-[8px] p-[12px]">
        <span className="text-[14px] leading-[19px] font-[600] text-newTextColor line-clamp-2 [overflow-wrap:anywhere]">
          {creative.title}
        </span>
        {!!text && (
          <span className="text-[13px] leading-[18px] text-textItemBlur line-clamp-3 [overflow-wrap:anywhere]">
            {text}
          </span>
        )}
        <ClientName
          client={creative.client}
          className="text-[12px] text-textItemBlur"
        />
        <span className="flex items-center justify-between gap-[8px]">
          <ChannelIcons channels={creative.channels} max={4} />
          <span className="flex gap-[3px]">
            {creative.assignees.slice(0, 3).map((person) => (
              <PersonAvatar key={person.id} person={person} size={22} />
            ))}
          </span>
        </span>
        <span className="flex flex-wrap items-center gap-x-[10px] gap-y-[4px] text-[12px] text-textItemBlur empty:hidden">
          <DueDate creative={creative} />
          <PublishDate creative={creative} />
          {creative.version > 1 && (
            <span>
              {t('version_number', 'Version {{number}}', {
                number: creative.version,
              })}
            </span>
          )}
          <ClientChip creative={creative} />
          {/* approved means the notes that are left don't matter anymore */}
          {!!creative.openNotes &&
            !['APPROVED', 'SCHEDULED'].includes(creative.status) && (
              <span className="flex items-center gap-[4px] font-[600] text-amber-800 dark:text-amber-400">
                <CreativeIcon name="note" size={13} />
                {creative.openNotes === 1
                  ? t('one_note', '1 note')
                  : `${creative.openNotes} ${t('notes', 'notes')}`}
              </span>
            )}
        </span>
      </span>
    </button>
  );
};

const StagePage: FC<{
  status: CreativeStatus;
  filters: CreativesFilters;
  page: number;
  last: boolean;
  onMore: () => void;
  onOpen: (id: string) => void;
}> = ({ status, filters, page, last, onMore, onOpen }) => {
  const t = useT();
  const stages = useStages();
  const { data, error } = useCreatives(status, filters, page);

  if (error && !data) {
    return (
      <div className="text-[13px] text-textItemBlur px-[4px]">
        {t('creatives_not_loaded', 'Could not load, please refresh the page.')}
      </div>
    );
  }
  if (!data) {
    return (
      <>
        {[0, 1].map((p) => (
          <div
            key={p}
            className="h-[220px] rounded-[12px] bg-newBgLineColor animate-pulse"
          />
        ))}
      </>
    );
  }
  if (!page && !data.creatives?.length) {
    return (
      <div className="rounded-[12px] border border-dashed border-newSep px-[14px] py-[18px] text-[13px] leading-[19px] text-center text-textItemBlur col-span-full">
        {isFiltered(filters)
          ? t('none_with_these_filters', 'None with these filters')
          : stages[status].empty}
      </div>
    );
  }
  return (
    <>
      {(data.creatives || []).map((creative) => (
        <CreativeCard key={creative.id} creative={creative} onOpen={onOpen} />
      ))}
      {last && data.hasMore && (
        <button
          type="button"
          onClick={onMore}
          className="h-[36px] rounded-[10px] border border-btnBorder bg-btnSimple text-[13px] font-[600] text-newTextColor hover:bg-btnHover col-span-full"
        >
          {t('show_more_creatives', 'Show more')}
        </button>
      )}
    </>
  );
};

// One stage: a column of the board, or the open tab on phones
export const StageColumn: FC<{
  status: CreativeStatus;
  filters: CreativesFilters;
  count?: number;
  tab?: boolean;
  onOpen: (id: string) => void;
}> = ({ status, filters, count, tab, onOpen }) => {
  const stages = useStages();
  const [pages, setPages] = useState(1);
  return (
    <section
      aria-label={stages[status].label}
      className="min-w-0 flex flex-col gap-[12px]"
    >
      {!tab && (
        <h2 className="flex items-center gap-[8px] px-[2px] text-[14px] leading-[20px] font-[600] text-newTextColor">
          <StageDot status={status} />
          <span className="truncate">{stages[status].label}</span>
          <span className="ms-auto text-[13px] font-[500] text-textItemBlur tabular-nums">
            {count}
          </span>
        </h2>
      )}
      <div
        className={clsx(
          tab
            ? 'grid grid-cols-[repeat(auto-fill,minmax(min(100%,260px),1fr))] gap-[12px] items-start'
            : 'flex flex-col gap-[10px]'
        )}
      >
        {Array.from({ length: pages }, (_, page) => (
          <StagePage
            key={page}
            status={status}
            filters={filters}
            page={page}
            last={page === pages - 1}
            onMore={() => setPages(pages + 1)}
            onOpen={onOpen}
          />
        ))}
      </div>
    </section>
  );
};
