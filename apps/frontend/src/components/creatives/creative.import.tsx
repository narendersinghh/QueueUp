'use client';

import React, { FC, useCallback, useMemo, useState } from 'react';
import clsx from 'clsx';
import type { Dayjs } from 'dayjs';
import { useDropzone } from 'react-dropzone';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { Button } from '@gitroom/react/form/button';
import { Select } from '@gitroom/react/form/select';
import {
  useAskBeforeClose,
  useModals,
} from '@gitroom/frontend/components/layout/new-modal';
import { newDayjs } from '@gitroom/frontend/components/layout/set.timezone';
import { isUSCitizen } from '@gitroom/frontend/components/launches/helpers/isuscitizen.utils';
import {
  downloadCsv,
  parseCsv,
} from '@gitroom/frontend/components/launches/import.csv.modal';
import {
  Field,
  NO_CLIENT,
  PeoplePicker,
} from '@gitroom/frontend/components/creatives/creative.form';
import {
  ChannelIcons,
  CreativeIcon,
  PersonAvatar,
} from '@gitroom/frontend/components/creatives/creatives.ui';
import {
  CreativeChannel,
  CreativePerson,
  CreativeTeamMember,
  useCreativeAction,
  useCreativeClients,
  useCreativePeople,
  worksForClient,
} from '@gitroom/frontend/components/creatives/use.creatives';

const MAX_ROWS = 300;
// what the server takes in one request
const CHUNK = 50;
// the values are file contents, React escapes them already
const plain = { interpolation: { escapeValue: false } };

type FieldName =
  | 'date'
  | 'time'
  | 'client'
  | 'channels'
  | 'title'
  | 'brief'
  | 'caption'
  | 'people'
  | 'due';

// the names these columns usually have in a content calendar, best one first
const COLUMN_NAMES: Record<FieldName, string[]> = {
  due: ['due date', 'due', 'deadline', 'design deadline', 'creative due'],
  date: [
    'publish date',
    'posting date',
    'post date',
    'scheduled date',
    'date',
    'go live',
    'day',
  ],
  time: ['time', 'posting time', 'publish time', 'post time', 'slot'],
  client: ['client', 'client name', 'brand', 'customer', 'account'],
  channels: [
    'channels',
    'channel',
    'platforms',
    'platform',
    'social media',
    'network',
    'networks',
  ],
  title: [
    'title',
    'topic',
    'post title',
    'post idea',
    'idea',
    'subject',
    'theme',
    'headline',
    'campaign',
    'post',
  ],
  caption: ['caption', 'post copy', 'copy', 'post text', 'text', 'content'],
  brief: [
    'brief',
    'creative brief',
    'design brief',
    'visual',
    'creative',
    'design',
    'description',
    'details',
    'instructions',
    'notes',
  ],
  people: [
    'assignee',
    'assigned to',
    'assigned',
    'designer',
    'owner',
    'responsible',
    'team',
  ],
};
const FIELDS = Object.keys(COLUMN_NAMES) as FieldName[];

const simple = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

// the column of every field: the exact name first, then one that contains it
const matchColumns = (header: string[]) => {
  const names = header.map(simple);
  const columns = {} as Record<FieldName, number>;
  const taken = new Set<number>();
  for (const contains of [false, true]) {
    for (const field of FIELDS) {
      if (columns[field] >= 0) {
        continue;
      }
      columns[field] = -1;
      for (const known of COLUMN_NAMES[field]) {
        const index = names.findIndex(
          (name, i) =>
            !taken.has(i) &&
            (contains ? ` ${name} `.includes(` ${known} `) : name === known)
        );
        if (index !== -1) {
          columns[field] = index;
          taken.add(index);
          break;
        }
      }
    }
  }
  return columns;
};

const found = (columns: Record<FieldName, number>) =>
  FIELDS.filter((field) => columns[field] >= 0).length;

const MONTHS = [
  'jan',
  'feb',
  'mar',
  'apr',
  'may',
  'jun',
  'jul',
  'aug',
  'sep',
  'oct',
  'nov',
  'dec',
];
const NUMERIC_DATE = /(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/;

// 2026-12-25, 25/12/2026, 12/25/26, 25 Dec 2026, Dec 25 or Friday, December 25
const readDate = (value: string, dayFirst: boolean) => {
  let year = 0;
  let month = 0;
  let day = 0;
  const iso = value.match(/(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})/);
  const numeric = value.match(NUMERIC_DATE);
  if (iso) {
    [year, month, day] = iso.slice(1).map(Number);
  } else if (numeric) {
    const [first, second, last] = numeric.slice(1).map(Number);
    [day, month] = dayFirst ? [first, second] : [second, first];
    year = last < 100 ? 2000 + last : last;
  } else {
    month =
      MONTHS.findIndex((name) =>
        new RegExp(`(^|[^a-z])${name}`, 'i').test(value)
      ) + 1;
    day = Number(value.match(/(^|\D)(\d{1,2})(?!\d|:)/)?.[2] || 0);
    year = Number(value.match(/(^|\D)(20\d{2})(?!\d)/)?.[2] || 0);
    if (month && !year) {
      // without a year it is the next time this day comes
      const today = newDayjs();
      year =
        today.year() +
        (month < today.month() + 1 ||
        (month === today.month() + 1 && day < today.date())
          ? 1
          : 0);
    }
  }
  if (!year || !month || !day) {
    return undefined;
  }
  const text = `${year}-${String(month).padStart(2, '0')}-${String(
    day
  ).padStart(2, '0')}`;
  const date = newDayjs(`${text}T00:00:00`);
  return date.isValid() && date.format('YYYY-MM-DD') === text
    ? text
    : undefined;
};

// 10:00, 9.30 pm, 6pm or a time after the date
const readTime = (value: string) => {
  const match =
    value.match(/(\d{1,2})[:.](\d{2})(?::\d{2})?\s*([ap])?\.?m?/i) ||
    value.match(/(\d{1,2})()\s*([ap])\.?m/i);
  if (!match) {
    return undefined;
  }
  const half = match[3]?.toLowerCase();
  const hour = half
    ? (Number(match[1]) % 12) + (half === 'p' ? 12 : 0)
    : Number(match[1]);
  const minute = Number(match[2] || 0);
  return hour < 24 && minute < 60
    ? `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
    : undefined;
};

const splitNames = (value: string) =>
  value
    .split(/[,;|/&+\n]|\sand\s/i)
    .map((p) => p.trim())
    .filter((p) => p);

// a name can have one of these signs itself, so the whole cell goes first
const readNames = <T extends { name: string }>(
  value: string,
  all: T[],
  find: (name: string) => T[]
): { name: string; matches: T[] }[] => {
  const whole = value
    ? all.filter((p) => simple(p.name) === simple(value))
    : [];
  return whole.length
    ? [{ name: value, matches: whole }]
    : splitNames(value).map((name) => ({ name, matches: find(name) }));
};

// "fb" is short for "facebook": the first letter, then the rest in order
const isShortFor = (short: string, name: string) => {
  let from = 0;
  for (const char of short) {
    const index = name.indexOf(char, from);
    if (index === -1 || (!from && index)) {
      return false;
    }
    from = index + 1;
  }
  return true;
};

const findChannels = (value: string, channels: CreativeChannel[]) => {
  const name = simple(value);
  if (name === 'all') {
    return channels;
  }
  for (const matches of [
    (p: CreativeChannel) => simple(p.name) === name,
    (p: CreativeChannel) => simple(p.identifier) === name,
    (p: CreativeChannel) => {
      const [platform] = simple(p.identifier).split(' ');
      return platform.length > 1 && name.split(' ').includes(platform);
    },
    (p: CreativeChannel) =>
      name.length > 1 &&
      name.length < 4 &&
      isShortFor(name, simple(p.identifier)),
  ]) {
    const list = channels.filter(matches);
    if (list.length) {
      return list;
    }
  }
  return [];
};

const findPerson = (value: string, people: CreativeTeamMember[]) => {
  const name = simple(value);
  const exact = people.find((p) => simple(p.name) === name);
  if (exact) {
    return exact;
  }
  // a first name only counts when one person has it
  const first = people.filter((p) => simple(p.name).split(' ')[0] === name);
  return first.length === 1 ? first[0] : undefined;
};

// Excel on Windows saves a plain CSV in the encoding of the computer
export const readText = async (file: File) => {
  const data = await file.arrayBuffer();
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(data);
  } catch (err) {
    return new TextDecoder('windows-1252').decode(data);
  }
};

interface Row {
  line: number;
  title: string;
  brief: string;
  caption: string;
  client?: { id: string; name: string };
  channels: CreativeChannel[];
  people: CreativePerson[];
  publish?: Dayjs;
  due?: Dayjs;
  error?: string;
  // it can be created, but something in the file was not understood
  warnings: string[];
  past: boolean;
}

type Result = { title: string; duplicate?: boolean; error?: string };

const ImportRequests: FC<{ client?: string; close: () => void }> = ({
  client,
  close,
}) => {
  const t = useT();
  const save = useCreativeAction();
  const { data: clientData } = useCreativeClients();
  const { data: team } = useCreativePeople();
  const [fileName, setFileName] = useState('');
  const [fileError, setFileError] = useState('');
  const [records, setRecords] = useState<string[][]>([]);
  const [headerIndex, setHeaderIndex] = useState(0);
  const [columns, setColumns] = useState<Record<FieldName, number>>();
  const [showColumns, setShowColumns] = useState(false);
  const [dayFirst, setDayFirst] = useState(!isUSCitizen());
  const [dayOrderMatters, setDayOrderMatters] = useState(false);
  const [defaultClient, setDefaultClient] = useState(client || '');
  const [defaultPeople, setDefaultPeople] = useState<string[]>([]);
  const [daysBefore, setDaysBefore] = useState('2');
  // the rows switched on or off by hand, the rest follow their dates
  const [switched, setSwitched] = useState<Record<number, boolean>>({});
  const [results, setResults] = useState<Result[]>();
  const [running, setRunning] = useState(false);
  // a file was chosen and its requests are not created yet
  useAskBeforeClose(() => running || (!!records.length && !results));

  const clients = useMemo(
    () => [
      ...(clientData?.clients || []),
      ...(clientData?.unassigned?.length
        ? [
            {
              id: NO_CLIENT,
              name: t('no_client', 'No client'),
              channels: clientData.unassigned,
            },
          ]
        : []),
    ],
    [clientData, t]
  );
  const fallbackClient =
    defaultClient || (clients.length === 1 ? clients[0].id : '');
  const makers = useMemo(
    () => (team?.people || []).filter((p) => !p.manager),
    [team]
  );
  const header = records[headerIndex] || [];

  const onDrop = useCallback(
    async (files: File[]) => {
      const [file] = files;
      if (!file) {
        return;
      }
      if (!/\.csv$/i.test(file.name) && file.type !== 'text/csv') {
        setFileError(
          t(
            'calendar_not_csv',
            'Choose a .csv file. In Excel or Google Sheets, download the sheet as CSV first.'
          )
        );
        return;
      }
      const all = parseCsv(await readText(file));
      // calendars often have a title above the header
      const best = all
        .slice(0, 15)
        .map((record, index) => ({ index, total: found(matchColumns(record)) }))
        .reduce((a, b) => (b.total > a.total ? b : a), { index: 0, total: 0 });
      const rows = all
        .slice(best.index + 1)
        .filter((record) => record.some((p) => p.trim()));
      if (!rows.length || rows.length > MAX_ROWS) {
        setFileError(
          rows.length
            ? t(
                'calendar_too_long',
                'The file has {{total}} rows, up to {{max}} can be imported at once.',
                { total: rows.length, max: MAX_ROWS }
              )
            : t('calendar_empty', 'There are no rows in this file.')
        );
        return;
      }

      const matched = matchColumns(all[best.index]);
      const dates = [matched.date, matched.due]
        .filter((index) => index >= 0)
        .flatMap((index) => rows.map((record) => record[index] || ''))
        .filter((value) => !/\d{4}[/.-]\d{1,2}[/.-]\d/.test(value))
        .map((value) => value.match(NUMERIC_DATE))
        .filter((match) => !!match);
      // a 13 or more can only be the day
      const day = dates.some((match) => Number(match![1]) > 12);
      const month = dates.some((match) => Number(match![2]) > 12);
      setDayFirst(day === month ? !isUSCitizen() : day);
      setDayOrderMatters(!!dates.length);

      setFileError('');
      setFileName(file.name);
      setRecords(all);
      setHeaderIndex(best.index);
      setColumns(matched);
      setShowColumns(
        matched.title < 0 && matched.brief < 0 && matched.caption < 0
      );
      setSwitched({});
    },
    [t]
  );

  const { getRootProps, getInputProps, isDragActive, open } = useDropzone({
    onDrop,
    multiple: false,
    noClick: true,
    noKeyboard: true,
  });

  const rows = useMemo((): Row[] => {
    if (!columns) {
      return [];
    }
    const now = newDayjs();
    const used = new Set(Object.values(columns));

    return records
      .map((record, index) => ({ record, line: index + 1 }))
      .slice(headerIndex + 1)
      .filter(({ record }) => record.some((p) => p.trim()))
      .map(({ record, line }) => {
        const cell = (field: FieldName) =>
          (record[columns[field]] || '').trim().replace(/\r\n?/g, '\n');
        const warnings: string[] = [];

        const caption = cell('caption');
        // nothing of the calendar gets lost: the other columns join the brief
        const brief = [
          cell('brief'),
          ...header
            .map((name, i) => ({ name: name.trim(), i }))
            .filter(({ name, i }) => name && !used.has(i) && record[i]?.trim())
            .map(({ name, i }) => `${name}: ${record[i].trim()}`),
        ]
          .filter((p) => p)
          .join('\n');
        const title = cell('title') || cell('brief') || caption || brief;

        const clientName = cell('client');
        const rowClient = clients.find((p) =>
          clientName
            ? simple(p.name) === simple(clientName)
            : p.id === fallbackClient
        );
        const channels = rowClient?.channels || [];
        const clientId =
          rowClient?.id === NO_CLIENT ? undefined : rowClient?.id;

        const names = readNames(cell('channels'), channels, (name) =>
          findChannels(name, channels)
        );
        const chosen = new Map<string, CreativeChannel>();
        for (const { name, matches } of names) {
          matches.forEach((p) => chosen.set(p.id, p));
          if (!matches.length && rowClient) {
            warnings.push(
              t(
                'calendar_no_channel',
                'No channel "{{name}}" for this client',
                {
                  ...plain,
                  name,
                }
              )
            );
          }
        }

        const people = new Map<string, CreativeTeamMember>();
        for (const { name, matches } of readNames(
          cell('people'),
          makers,
          (name) => {
            const match = findPerson(name, makers);
            return match ? [match] : [];
          }
        )) {
          const [person] = matches;
          if (person && rowClient && !worksForClient(person, clientId)) {
            warnings.push(
              t(
                'calendar_other_client',
                '{{name}} does not work for this client',
                { ...plain, name: person.name }
              )
            );
          } else if (person) {
            people.set(person.id, person);
          } else {
            warnings.push(
              t(
                'calendar_no_person',
                '"{{name}}" is not in your creative team',
                {
                  ...plain,
                  name,
                }
              )
            );
          }
        }

        const dateText = cell('date');
        const date = dateText ? readDate(dateText, dayFirst) : undefined;
        if (dateText && !date) {
          warnings.push(
            t('calendar_bad_date', 'Date "{{date}}" was not understood', {
              ...plain,
              date: dateText,
            })
          );
        }
        const givenTime = readTime(cell('time'));
        if (cell('time') && !givenTime) {
          warnings.push(
            t(
              'calendar_bad_time',
              'Time "{{time}}" was not understood, 10:00 is used',
              { ...plain, time: cell('time') }
            )
          );
        }
        const time =
          givenTime ||
          readTime(dateText.match(/\d{1,2}:\d{2}.*$/)?.[0] || '') ||
          '10:00';
        const publish = date ? newDayjs(`${date}T${time}:00`) : undefined;

        const dueText = cell('due') && readDate(cell('due'), dayFirst);
        const beforePost =
          publish && daysBefore
            ? publish.subtract(Number(daysBefore), 'day').format('YYYY-MM-DD')
            : '';
        const dueDate = dueText || beforePost;
        const past = !!publish && publish.isBefore(now);
        const due = dueDate
          ? newDayjs(
              `${
                // a post that is close by leaves today to make it
                !dueText && !past && dueDate < now.format('YYYY-MM-DD')
                  ? now.format('YYYY-MM-DD')
                  : dueDate
              }T23:59:00`
            )
          : undefined;

        return {
          line,
          title: title.split('\n')[0].slice(0, 150).trim(),
          brief: brief.slice(0, 10000),
          caption,
          client: rowClient && { id: rowClient.id, name: rowClient.name },
          // without a column for it, it goes to every channel of the client
          channels: names.length ? Array.from(chosen.values()) : channels,
          people: people.size
            ? Array.from(people.values())
            : makers.filter(
                (p) =>
                  defaultPeople.includes(p.id) && worksForClient(p, clientId)
              ),
          publish,
          due,
          error: !title
            ? t('calendar_no_title', 'No topic, brief or caption')
            : !rowClient
            ? clientName
              ? t('calendar_no_client', 'No client "{{name}}" in QueueUp', {
                  ...plain,
                  name: clientName,
                })
              : t('choose_a_client_first', 'Choose a client first')
            : undefined,
          warnings,
          past,
        };
      });
  }, [
    records,
    headerIndex,
    columns,
    clients,
    fallbackClient,
    makers,
    defaultPeople,
    dayFirst,
    daysBefore,
    t,
  ]);

  const isOn = (row: Row) => !row.error && (switched[row.line] ?? !row.past);
  const chosen = rows.filter(isOn);
  const past = rows.filter((row) => row.past && !row.error).length;
  const broken = rows.filter((row) => row.error).length;

  const submit = async () => {
    setRunning(true);
    const all: Result[] = [];
    for (let i = 0; i < chosen.length; i += CHUNK) {
      const chunk = chosen.slice(i, i + CHUNK);
      const saved = await save<{ results: Result[] }>('POST', '/requests', {
        requests: chunk.map((row) => ({
          title: row.title,
          brief: row.brief,
          content: row.caption,
          ...(row.client!.id === NO_CLIENT
            ? {}
            : { customerId: row.client!.id }),
          channelIds: row.channels.map((p) => p.id),
          assigneeIds: row.people.map((p) => p.id),
          ...(row.publish
            ? { publishDate: row.publish.toDate().toISOString() }
            : {}),
          ...(row.due ? { dueDate: row.due.toDate().toISOString() } : {}),
        })),
      }).catch((): undefined => undefined);
      all.push(
        ...(saved?.results ||
          chunk.map((row) => ({
            title: row.title,
            error: t(
              'creative_save_failed',
              'Could not save, please try again'
            ),
          })))
      );
    }
    setRunning(false);
    setResults(all);
  };

  const downloadTemplate = () => {
    const first = clients.find((p) => p.id !== NO_CLIENT);
    downloadCsv('content-calendar.csv', [
      [
        'Publish date',
        'Time',
        'Client',
        'Platform',
        'Topic',
        'Brief',
        'Caption',
        'Assigned to',
      ],
      [
        newDayjs().add(7, 'day').format('YYYY-MM-DD'),
        '10:00',
        first?.name || 'Client name',
        first?.channels[0]?.name || 'Instagram',
        'New year offer',
        'Square image, 20% off in big letters',
        'Start the year with 20% off',
        makers
          .slice(0, 2)
          .map((p) => p.name)
          .join(', '),
      ],
    ]);
  };

  if (results) {
    const failed = results.filter((p) => p.error);
    const existed = results.filter((p) => p.duplicate).length;
    const created = results.length - failed.length - existed;
    return (
      <div className="flex flex-col gap-[16px] whitespace-normal">
        <div className="flex flex-col items-center text-center gap-[6px] py-[20px]">
          <span className="w-[44px] h-[44px] rounded-full bg-boxFocused text-newTableTextFocused flex items-center justify-center mb-[6px]">
            <CreativeIcon name="check" size={22} />
          </span>
          <div className="font-heading text-[18px] leading-[24px] font-[600] text-newTextColor">
            {!created
              ? t('requests_none', 'No new requests')
              : created === 1
              ? t('request_created_one', '1 request created')
              : t('requests_created', '{{total}} requests created', {
                  total: created,
                })}
          </div>
          <div className="text-[14px] leading-[20px] text-textItemBlur">
            {existed
              ? t(
                  'requests_existed',
                  '{{total}} were on the board already and were left as they are.',
                  { total: existed }
                )
              : created
              ? t(
                  'requests_created_hint',
                  'They are in "To make", and the people you assigned were told.'
                )
              : null}
          </div>
        </div>
        {!!failed.length && (
          <div className="rounded-[12px] border border-red-500/30 bg-red-500/10 p-[14px] flex flex-col gap-[6px] text-[13px] leading-[19px] text-newTextColor">
            {failed.map((p, index) => (
              <div key={index}>
                <span className="font-[600]">{p.title}</span>: {p.error}
              </div>
            ))}
          </div>
        )}
        <div className="flex justify-end">
          <Button onClick={close}>{t('done', 'Done')}</Button>
        </div>
      </div>
    );
  }

  if (!columns) {
    return (
      <div className="flex flex-col gap-[16px] whitespace-normal">
        <p className="text-[14px] leading-[21px] text-textItemBlur">
          {t(
            'calendar_intro',
            'Upload your content calendar and every row becomes a request for your designers and content creators. Your own column names are fine. Nothing is sent before you check it.'
          )}
        </p>
        <div
          {...getRootProps()}
          className={clsx(
            'rounded-[12px] border-[1.5px] border-dashed transition-colors',
            isDragActive ? 'border-btnPrimary bg-boxFocused' : 'border-newSep'
          )}
        >
          <input {...getInputProps()} accept=".csv,text/csv" />
          <button
            type="button"
            onClick={open}
            className="w-full flex flex-col items-center gap-[4px] py-[36px] px-[16px] rounded-[12px] outline-none focus-visible:ring-2 focus-visible:ring-btnPrimary"
          >
            <span className="w-[40px] h-[40px] rounded-[11px] bg-boxFocused text-newTableTextFocused flex items-center justify-center mb-[6px]">
              <CreativeIcon name="upload" size={20} />
            </span>
            <span className="text-[14px] font-[600] text-newTextColor">
              {t('choose_calendar_file', 'Choose your calendar (CSV)')}
            </span>
            <span className="text-[13px] leading-[19px] text-textItemBlur">
              {t(
                'choose_calendar_file_hint',
                'In Excel or Google Sheets, download the sheet as CSV'
              )}
            </span>
          </button>
        </div>
        {!!fileError && (
          <div
            role="alert"
            className="rounded-[10px] bg-red-500/10 text-red-600 dark:text-red-400 text-[13px] px-[12px] py-[10px]"
          >
            {fileError}
          </div>
        )}
        <div className="flex justify-between gap-[8px]">
          <button
            type="button"
            onClick={downloadTemplate}
            className="text-[13px] font-[600] text-newTableTextFocused hover:underline"
          >
            {t('download_example', 'Download an example')}
          </button>
          <Button secondary={true} onClick={close}>
            {t('cancel', 'Cancel')}
          </Button>
        </div>
      </div>
    );
  }

  const labels: Record<FieldName, string> = {
    title: t('topic', 'Topic'),
    brief: t('brief', 'Brief'),
    caption: t('caption', 'Caption'),
    client: t('client', 'Client'),
    channels: t('channels', 'Channels'),
    date: t('post_on', 'Post on'),
    time: t('time', 'Time'),
    people: t('who_makes_it', 'Who makes it?'),
    due: t('due_date', 'Due date'),
  };
  // only asked when a row needs it
  const needsClient =
    clients.length > 1 &&
    rows.some(
      (row) =>
        columns.client < 0 ||
        !(records[row.line - 1]?.[columns.client] || '').trim()
    );
  const chip =
    'h-[24px] px-[10px] rounded-full text-[12px] font-[600] flex items-center';

  return (
    <div className="flex flex-col gap-[16px] whitespace-normal min-w-0">
      <div className="flex flex-wrap items-center gap-[8px]">
        <span className="font-[600] text-[14px] text-newTextColor truncate max-w-full">
          {fileName}
        </span>
        <span className={clsx(chip, 'bg-boxFocused text-newTableTextFocused')}>
          {t('rows_chosen', '{{total}} of {{all}} rows', {
            total: chosen.length,
            all: rows.length,
          })}
        </span>
        {!!broken && (
          <span
            className={clsx(
              chip,
              'bg-red-500/10 text-red-600 dark:text-red-400'
            )}
          >
            {t('rows_not_possible', '{{total}} not possible', {
              total: broken,
            })}
          </span>
        )}
        <div className="ms-auto flex gap-[14px] text-[13px] font-[600] text-newTableTextFocused">
          <button
            type="button"
            aria-expanded={showColumns}
            onClick={() => setShowColumns(!showColumns)}
            className="hover:underline"
          >
            {t('change_columns', 'Change columns')}
          </button>
          <button
            type="button"
            onClick={() => setColumns(undefined)}
            className="hover:underline"
          >
            {t('csv_other_file', 'Choose another file')}
          </button>
        </div>
      </div>

      {showColumns && (
        <div className="rounded-[12px] border border-newBorder p-[14px] flex flex-col gap-[12px]">
          <div className="text-[13px] leading-[19px] text-textItemBlur">
            {t(
              'columns_hint',
              'Which column holds what? Columns you do not choose are added to the brief.'
            )}
          </div>
          <div className="grid grid-cols-3 gap-[12px] mobile:grid-cols-1">
            {(Object.keys(labels) as FieldName[]).map((field) => (
              <Field key={field} label={labels[field]}>
                <Select
                  name={`column-${field}`}
                  label=""
                  disableForm={true}
                  hideErrors={true}
                  aria-label={labels[field]}
                  value={String(columns[field])}
                  onChange={(e: any) =>
                    setColumns({ ...columns, [field]: Number(e.target.value) })
                  }
                >
                  <option value="-1">
                    {t('not_in_file', 'Not in the file')}
                  </option>
                  {header.map((name, index) => (
                    <option key={index} value={index}>
                      {name.trim() ||
                        t('column_number', 'Column {{number}}', {
                          number: index + 1,
                        })}
                    </option>
                  ))}
                </Select>
              </Field>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-3 gap-[12px] mobile:grid-cols-1 empty:hidden">
        {needsClient && (
          <Field label={t('rows_without_client', 'Client of rows without one')}>
            <Select
              name="client"
              label=""
              disableForm={true}
              hideErrors={true}
              value={defaultClient}
              onChange={(e: any) => setDefaultClient(e.target.value)}
            >
              <option value="">{t('choose_client', 'Choose a client')}</option>
              {clients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          </Field>
        )}
        {columns.date >= 0 && columns.due < 0 && (
          <Field label={t('ready_before_post', 'Ready before the post')}>
            <Select
              name="daysBefore"
              label=""
              disableForm={true}
              hideErrors={true}
              value={daysBefore}
              onChange={(e: any) => setDaysBefore(e.target.value)}
            >
              <option value="">{t('no_due_date', 'No due date')}</option>
              {[1, 2, 3, 5, 7, 14].map((days) => (
                <option key={days} value={days}>
                  {days === 1
                    ? t('one_day_before', '1 day before')
                    : t('days_before', '{{days}} days before', { days })}
                </option>
              ))}
            </Select>
          </Field>
        )}
        {dayOrderMatters && (
          <Field label={t('dates_in_file', 'Dates in the file')}>
            <Select
              name="dayFirst"
              label=""
              disableForm={true}
              hideErrors={true}
              value={dayFirst ? '1' : ''}
              onChange={(e: any) => setDayFirst(!!e.target.value)}
            >
              <option value="1">{t('day_first', 'Day first (31/12)')}</option>
              <option value="">
                {t('month_first', 'Month first (12/31)')}
              </option>
            </Select>
          </Field>
        )}
      </div>

      {(columns.people < 0 ||
        rows.some(
          (row) => !records[row.line - 1]?.[columns.people]?.trim()
        )) && (
        <Field
          label={
            columns.people < 0
              ? t('who_makes_it', 'Who makes it?')
              : t('rows_without_person', 'Who makes the rows without a name?')
          }
        >
          <PeoplePicker
            people={makers}
            value={defaultPeople}
            onChange={setDefaultPeople}
          />
        </Field>
      )}

      {!!past && (
        <div className="text-[13px] leading-[19px] text-textItemBlur">
          {past === 1
            ? t(
                'row_in_past',
                '1 row has a date in the past and is switched off.'
              )
            : t(
                'rows_in_past',
                '{{total}} rows have a date in the past and are switched off.',
                { total: past }
              )}
        </div>
      )}

      <div className="rounded-[12px] border border-newBorder max-h-[min(46vh,480px)] overflow-y-auto scrollbar scrollbar-thumb-newSep scrollbar-track-transparent">
        {rows.map((row) => (
          <label
            key={row.line}
            className={clsx(
              'flex items-start gap-[12px] px-[14px] py-[12px] border-t border-newTableBorder first:border-t-0',
              row.error
                ? 'cursor-not-allowed'
                : 'cursor-pointer hover:bg-boxHover'
            )}
          >
            <input
              type="checkbox"
              checked={isOn(row)}
              disabled={!!row.error}
              onChange={() =>
                setSwitched({ ...switched, [row.line]: !isOn(row) })
              }
              className="mt-[2px] w-[16px] h-[16px] accent-btnPrimary shrink-0"
            />
            <span
              className={clsx(
                'flex-1 min-w-0 flex flex-col gap-[4px]',
                !isOn(row) && 'opacity-60'
              )}
            >
              <span className="text-[14px] leading-[20px] font-[600] text-newTextColor line-clamp-2 [overflow-wrap:anywhere]">
                {row.title || `${t('csv_row', 'Row')} ${row.line}`}
              </span>
              <span className="flex flex-wrap items-center gap-x-[12px] gap-y-[4px] text-[12px] leading-[18px] text-textItemBlur">
                {!!row.publish && (
                  <span className="tabular-nums">
                    {row.publish.format(
                      isUSCitizen() ? 'ddd, MMM D, h:mm A' : 'ddd D MMM, HH:mm'
                    )}
                  </span>
                )}
                {!!row.client && <span>{row.client.name}</span>}
                {!!row.due && (
                  <span>
                    {t('creative_due', 'Due {{date}}', {
                      date: row.due.format(isUSCitizen() ? 'MMM D' : 'D MMM'),
                    })}
                  </span>
                )}
                {!!row.caption && (
                  <span>{t('with_caption', 'With caption')}</span>
                )}
              </span>
              {[...(row.error ? [row.error] : []), ...row.warnings].map(
                (message) => (
                  <span
                    key={message}
                    className={clsx(
                      'text-[12px] leading-[17px]',
                      message === row.error
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-amber-800 dark:text-amber-400'
                    )}
                  >
                    {message}
                  </span>
                )
              )}
            </span>
            <span className="flex shrink-0 items-center gap-[10px] mobile:flex-col mobile:items-end">
              <ChannelIcons channels={row.channels} max={4} />
              <span className="flex gap-[3px]">
                {row.people.slice(0, 3).map((person) => (
                  <PersonAvatar key={person.id} person={person} size={22} />
                ))}
              </span>
            </span>
          </label>
        ))}
      </div>

      <div className="flex justify-end gap-[8px] mobile:flex-col-reverse">
        <Button secondary={true} onClick={close}>
          {t('cancel', 'Cancel')}
        </Button>
        <Button onClick={submit} loading={running} disabled={!chosen.length}>
          {chosen.length === 1
            ? t('create_one_request', 'Create 1 request')
            : t('create_requests', 'Create {{total}} requests', {
                total: chosen.length,
              })}
        </Button>
      </div>
    </div>
  );
};

export const useImportRequests = () => {
  const modals = useModals();
  const t = useT();
  return useCallback(
    (client?: string) => {
      const id = 'creative-import';
      modals.openModal({
        id,
        title: t('import_content_calendar', 'Import a content calendar'),
        size: 860,
        children: (
          <ImportRequests client={client} close={() => modals.closeById(id)} />
        ),
      });
    },
    [modals, t]
  );
};
