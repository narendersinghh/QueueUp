'use client';

import 'reflect-metadata';
import React, { FC, useCallback, useEffect, useMemo, useState } from 'react';
import clsx from 'clsx';
import useCookie from 'react-use-cookie';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useDebouncedValue, useMediaQuery } from '@mantine/hooks';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { Button } from '@gitroom/react/form/button';
import { Input } from '@gitroom/react/form/input';
import { Select } from '@gitroom/react/form/select';
import { useUser } from '@gitroom/frontend/components/layout/user.context';
import {
  CreativeStatus,
  useCreativeClients,
  useCreatives,
  useDesignSetup,
} from '@gitroom/frontend/components/creatives/use.creatives';
import {
  CreativeEmpty,
  CreativeIcon,
  STAGES,
  StageDot,
  useStages,
} from '@gitroom/frontend/components/creatives/creatives.ui';
import {
  isFiltered,
  StageColumn,
} from '@gitroom/frontend/components/creatives/creatives.board';
import { CreativesClients } from '@gitroom/frontend/components/creatives/creatives.clients';
import { CreativePage } from '@gitroom/frontend/components/creatives/creative.detail';
import { useImportRequests } from '@gitroom/frontend/components/creatives/creative.import';
import { useNewContent } from '@gitroom/frontend/components/creatives/new.content';
import { useCreativeForms } from '@gitroom/frontend/components/creatives/creative.form';

// How it works, for a workspace without creatives
const FirstCreative: FC<{
  submit: () => void;
  design: () => void;
  request: () => void;
  importCalendar: () => void;
}> = ({ submit, design, request, importCalendar }) => {
  const t = useT();
  const manager = !useUser()?.creativeOnly;
  const steps = [
    {
      title: t('creatives_step_submit', 'Submit'),
      description: t(
        'creatives_step_submit_hint',
        'A designer or content creator uploads an image, a video or a PDF for a client.'
      ),
    },
    {
      title: t('creatives_step_review', 'Review'),
      description: t(
        'creatives_step_review_hint',
        'The social media manager approves it, or sends it back with notes.'
      ),
    },
    {
      title: t('creatives_step_post', 'Post'),
      description: t(
        'creatives_step_post_hint',
        'An approved creative is scheduled or posted in a few clicks.'
      ),
    },
  ];
  return (
    <div className="max-w-[860px] mx-auto w-full py-[40px] mobile:py-[16px] flex flex-col items-center gap-[28px]">
      <div className="text-center flex flex-col gap-[6px]">
        <h2 className="font-heading text-[22px] leading-[30px] font-[650] text-newTextColor">
          {t('creatives_empty_title', 'From idea to approved post')}
        </h2>
        <p className="text-[14px] leading-[21px] text-textItemBlur">
          {t(
            'creatives_empty_description',
            'Images and videos for your clients, checked before they go out.'
          )}
        </p>
      </div>
      <ol className="w-full grid grid-cols-3 gap-[14px] mobile:grid-cols-1">
        {steps.map((step, index) => (
          <li
            key={step.title}
            className="rounded-[14px] border border-newBorder bg-newBgColorInner p-[18px] flex flex-col gap-[10px] mobile:flex-row mobile:gap-[14px]"
          >
            <span className="w-[28px] h-[28px] shrink-0 rounded-full bg-boxFocused text-newTableTextFocused flex items-center justify-center text-[13px] font-[700]">
              {index + 1}
            </span>
            <div>
              <div className="text-[15px] leading-[22px] font-[600] text-newTextColor">
                {step.title}
              </div>
              <div className="text-[13px] leading-[19px] text-textItemBlur">
                {step.description}
              </div>
            </div>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap justify-center gap-[8px]">
        {manager && (
          <Button secondary={true} onClick={importCalendar}>
            {t('import_calendar', 'Import calendar')}
          </Button>
        )}
        {manager && (
          <Button secondary={true} onClick={request}>
            {t('request_creative', 'Request a creative')}
          </Button>
        )}
        <Button secondary={true} onClick={design}>
          {t('design_with_ai', 'Design with AI')}
        </Button>
        <Button onClick={submit}>
          {t('submit_creative', 'Submit creative')}
        </Button>
      </div>
      {manager && (
        <p className="text-[13px] leading-[19px] text-textItemBlur text-center">
          {t(
            'creatives_invite_hint',
            'Invite designers and content creators in Settings → Workspace & team.'
          )}
        </p>
      )}
    </div>
  );
};

export const CreativesComponent: FC = () => {
  const t = useT();
  const user = useUser();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const stages = useStages();
  const forms = useCreativeForms();
  const newContent = useNewContent();
  const { data: setup } = useDesignSetup();
  const importRequests = useImportRequests();
  const phone = useMediaQuery('(max-width: 1025px)', undefined, {
    getInitialValueInEffect: false,
  });
  const manager = !user?.creativeOnly;

  const opened = params.get('creative');
  const clientsTab = params.get('tab') === 'clients';
  const [customer, setCustomer] = useState(params.get('customer') || '');
  // the last choice stays. Designers and content creators start with their own
  // work and the requests nobody has yet
  const [savedMine, saveMine] = useCookie('creatives-mine', '');
  const mineByDefault = savedMine ? savedMine === '1' : !manager;
  const [mine, setMine] = useState(
    params.has('mine') ? params.get('mine') === '1' : mineByDefault
  );
  const [overdue, setOverdue] = useState(params.get('overdue') === '1');
  const [sort, setSort] = useState(params.get('sort') || '');
  const [search, setSearch] = useState(params.get('search') || '');
  const [debounced] = useDebouncedValue(search.trim(), 300);
  const filters = useMemo(
    () => ({
      customer,
      mine,
      unassigned: !manager,
      overdue,
      sort,
      search: debounced,
    }),
    [customer, mine, manager, overdue, sort, debounced]
  );
  const filtered = isFiltered(filters);
  const clearFilters = () => {
    setCustomer('');
    setMine(false);
    setOverdue(false);
    setSearch('');
  };

  // the filters stay in the address, to reload or share it
  const address = useCallback(
    (page: { creative?: string; tab?: string } = {}) => {
      const query = new URLSearchParams({
        ...(customer ? { customer } : {}),
        ...(mine || mineByDefault ? { mine: mine ? '1' : '0' } : {}),
        ...(overdue ? { overdue: '1' } : {}),
        ...(sort ? { sort } : {}),
        ...(debounced ? { search: debounced } : {}),
        ...page,
      }).toString();
      return query ? `${pathname}?${query}` : pathname;
    },
    [pathname, customer, mine, mineByDefault, overdue, sort, debounced]
  );
  useEffect(() => {
    window.history.replaceState(
      window.history.state,
      '',
      address({
        ...(opened ? { creative: opened } : {}),
        ...(clientsTab ? { tab: 'clients' } : {}),
      })
    );
  }, [address, opened, clientsTab]);

  const { data: clients } = useCreativeClients();
  // the counts of every stage come with any of them
  const { data, isLoading } = useCreatives('IN_REVIEW', filters);
  const counts = data?.counts;
  const total = STAGES.reduce((all, stage) => all + (counts?.[stage] || 0), 0);
  const none = !isLoading && !!counts && !total;
  const noneFound = filtered && none;
  // is it the filters, or is there nothing at all
  const { data: everything, isLoading: counting } = useCreatives(
    'IN_REVIEW',
    noneFound ? {} : filters
  );
  const hasNothing =
    noneFound &&
    !counting &&
    !!everything &&
    !Object.values(everything.counts).some(Boolean);

  // phones start at the stage with something to do for this person
  const [chosen, setChosen] = useState<CreativeStatus>();
  const order: CreativeStatus[] = manager
    ? ['IN_REVIEW', 'APPROVED', 'CHANGES_REQUESTED', 'REQUESTED', 'SCHEDULED']
    : ['CHANGES_REQUESTED', 'REQUESTED', 'IN_REVIEW', 'APPROVED', 'SCHEDULED'];
  const stage = chosen || order.find((p) => !!counts?.[p]) || order[0];

  const open = useCallback(
    (id: string) => router.push(address({ creative: id })),
    [router, address]
  );
  const close = useCallback(() => router.push(address()), [router, address]);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [opened]);

  if (opened) {
    return (
      <CreativePage key={opened} id={opened} onClose={close} onOpen={open} />
    );
  }

  // the first steps have the same buttons
  const isEmpty = !clientsTab && (hasNothing || (none && !filtered));

  const tabs = [
    {
      path: address(),
      label: t('creatives', 'Creatives'),
      active: !clientsTab,
    },
    {
      path: address({ tab: 'clients' }),
      label: t('clients', 'Clients'),
      active: clientsTab,
    },
  ];

  return (
    <div className="flex-1 min-w-0 bg-newBgColor p-[24px] mobile:p-[14px] flex flex-col gap-[18px]">
      <div className="flex items-center gap-[12px] mobile:flex-wrap">
        <div className="flex p-[3px] rounded-[10px] bg-newBgLineColor">
          {tabs.map((tab) => (
            <button
              key={tab.label}
              type="button"
              aria-current={tab.active ? 'page' : undefined}
              onClick={() => router.push(tab.path)}
              className={clsx(
                'h-[34px] px-[16px] rounded-[8px] text-[14px] font-[600] transition-colors',
                tab.active
                  ? 'bg-newBgColorInner dark:bg-btnSimple text-newTextColor shadow-[0_1px_2px_rgba(16,24,40,0.12)]'
                  : 'text-textItemBlur hover:text-newTextColor'
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
        {!isEmpty && (
          <div className="ms-auto flex gap-[8px] mobile:w-full mobile:flex-wrap mobile:[&>*]:basis-[28%] mobile:[&>*]:flex-1 mobile:[&>*]:px-[10px]">
            {manager && (
              <Button secondary={true} onClick={() => importRequests(customer)}>
                {phone
                  ? t('import_csv_short', 'Import')
                  : t('import_calendar', 'Import calendar')}
              </Button>
            )}
            {manager && (
              <Button
                secondary={true}
                onClick={() => forms.requestCreative(open, customer)}
              >
                {phone
                  ? t('request_short', 'Request')
                  : t('request_creative', 'Request a creative')}
              </Button>
            )}
            <Button secondary={true} onClick={() => newContent(customer)}>
              {t('new_content', 'New content')}
            </Button>
            <Button
              secondary={true}
              onClick={() => forms.designCreative(open, customer)}
            >
              {phone
                ? t('design_short', 'Design')
                : setup?.design && setup.name
                ? t('design_with_name', 'Design with {{name}}', {
                    name: setup.name,
                  })
                : t('design_with_ai', 'Design with AI')}
            </Button>
            <Button onClick={() => forms.submitCreative(open, customer)}>
              {phone
                ? t('submit_short', 'Submit')
                : t('submit_creative', 'Submit creative')}
            </Button>
          </div>
        )}
      </div>

      {clientsTab ? (
        <CreativesClients
          onCreated={open}
          onShow={(client) => {
            setCustomer(client);
            router.push(pathname);
          }}
        />
      ) : isEmpty ? (
        <FirstCreative
          submit={() => forms.submitCreative(open)}
          design={() => forms.designCreative(open)}
          request={() => forms.requestCreative(open)}
          importCalendar={() => importRequests()}
        />
      ) : (
        <>
          <div className="flex items-center gap-[10px] mobile:flex-wrap">
            <div className="w-[240px] mobile:w-full">
              <Input
                name="search"
                label=""
                disableForm={true}
                removeError={true}
                className="!h-[36px]"
                aria-label={t('search_creatives', 'Search creatives')}
                placeholder={t('search_creatives', 'Search creatives')}
                icon={<CreativeIcon name="search" size={16} />}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            {(clients?.clients?.length || 0) > 1 && (
              <div className="w-[200px] mobile:w-auto mobile:flex-1">
                <Select
                  name="customer"
                  label=""
                  disableForm={true}
                  hideErrors={true}
                  className="!h-[36px] w-full"
                  aria-label={t('client', 'Client')}
                  value={customer}
                  onChange={(e: any) => setCustomer(e.target.value)}
                >
                  <option value="">{t('all_clients', 'All clients')}</option>
                  {clients?.clients.map((client) => (
                    <option key={client.id} value={client.id}>
                      {client.name}
                    </option>
                  ))}
                </Select>
              </div>
            )}
            {[
              {
                label: manager
                  ? t('only_mine', 'Only mine')
                  : t('mine_and_unassigned', 'Mine and unassigned'),
                on: mine,
                set: (on: boolean) => {
                  setMine(on);
                  saveMine(on ? '1' : '0');
                },
              },
              { label: t('overdue', 'Overdue'), on: overdue, set: setOverdue },
            ].map(({ label, on, set }) => (
              <button
                key={label}
                type="button"
                role="switch"
                aria-checked={on}
                onClick={() => set(!on)}
                className={clsx(
                  'h-[36px] px-[14px] mobile:px-[10px] rounded-[10px] border text-[13px] font-[600] flex items-center gap-[6px] transition-colors',
                  on
                    ? 'border-btnPrimary dark:border-newTableTextFocused bg-boxFocused text-newTableTextFocused'
                    : 'border-btnBorder bg-btnSimple text-newTextColor hover:bg-btnHover'
                )}
              >
                {on && <CreativeIcon name="check" size={15} />}
                {label}
              </button>
            ))}
            {filtered && (
              <button
                type="button"
                onClick={clearFilters}
                className="h-[36px] px-[8px] mobile:px-0 text-[13px] font-[600] text-newTableTextFocused hover:underline whitespace-nowrap"
              >
                {t('clear_filters', 'Clear filters')}
              </button>
            )}
            <div className="w-[190px] ms-auto mobile:w-full mobile:ms-0">
              <Select
                name="sort"
                label=""
                disableForm={true}
                hideErrors={true}
                className="!h-[36px] w-full"
                aria-label={t('order', 'Order')}
                value={sort}
                onChange={(e: any) => setSort(e.target.value)}
              >
                <option value="">
                  {t('last_changed_first', 'Last changed first')}
                </option>
                <option value="dueDate">{t('due_first', 'Due first')}</option>
                <option value="publishDate">
                  {t('posted_first', 'Posting date first')}
                </option>
              </Select>
            </div>
          </div>

          {noneFound && !counting ? (
            <CreativeEmpty
              icon="search"
              title={t('no_creatives_match', 'No creatives match')}
              description={t(
                'no_creatives_match_hint',
                'No creative fits this search or these filters.'
              )}
            >
              <Button
                secondary={true}
                className="mt-[12px]"
                onClick={clearFilters}
              >
                {t('clear_filters', 'Clear filters')}
              </Button>
            </CreativeEmpty>
          ) : phone ? (
            <>
              <div
                role="tablist"
                className="flex gap-[6px] overflow-x-auto scrollbar-none -mx-[14px] px-[14px]"
              >
                {STAGES.map((status) => (
                  <button
                    key={status}
                    type="button"
                    role="tab"
                    aria-selected={status === stage}
                    onClick={() => setChosen(status)}
                    className={clsx(
                      'h-[36px] px-[12px] shrink-0 rounded-full border text-[13px] font-[600] flex items-center gap-[7px] whitespace-nowrap',
                      status === stage
                        ? 'border-btnPrimary dark:border-newTableTextFocused bg-boxFocused text-newTableTextFocused'
                        : 'border-btnBorder bg-btnSimple text-newTextColor'
                    )}
                  >
                    <StageDot status={status} />
                    {stages[status].label}
                    <span className="tabular-nums opacity-70">
                      {counts?.[status] ?? ''}
                    </span>
                  </button>
                ))}
              </div>
              <StageColumn
                key={stage}
                status={stage}
                filters={filters}
                tab={true}
                onOpen={open}
              />
            </>
          ) : (
            <div className="overflow-x-auto -mx-[24px] px-[24px] pb-[8px] scrollbar scrollbar-thumb-newSep scrollbar-track-transparent">
              <div className="grid grid-cols-[repeat(5,minmax(210px,1fr))] gap-[12px] items-start">
                {STAGES.map((status) => (
                  <StageColumn
                    key={status}
                    status={status}
                    filters={filters}
                    count={counts?.[status]}
                    onOpen={open}
                  />
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
