'use client';

import { FC, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import type { Dayjs } from 'dayjs';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { useIntegrationList } from '@gitroom/frontend/components/launches/helpers/use.integration.list';
import { newDayjs } from '@gitroom/frontend/components/layout/set.timezone';
import { makeId } from '@gitroom/nestjs-libraries/services/make.is';
import { ValidUrlExtension } from '@gitroom/helpers/utils/valid.url.path';
import ImageWithFallback from '@gitroom/react/helpers/image.with.fallback';
import { PlatformIcon } from '@gitroom/frontend/components/ui/platform.icon.component';
import type { Integrations } from '@gitroom/frontend/components/launches/calendar.context';
import { readText } from '@gitroom/frontend/components/creatives/creative.import';

const MAX_ROWS = 500;
// the /posts/valid requests are split, a file can hold hundreds of channels
const VALIDATION_CHUNK = 50;
// the values are file contents and URLs, React escapes them already
const plain = { interpolation: { escapeValue: false } };

export const CSV_COLUMNS = [
  'date',
  'time',
  'channels',
  'client',
  'text',
  'media_urls',
  'first_comment',
  'status',
] as const;

const toColumn = (name: string) =>
  name
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');

type Channel = Integrations & { refreshNeeded?: boolean };
type Media = { id: string; path: string };

interface CsvRow {
  key: string;
  line: number;
  raw: string[];
  date: string;
  time: string;
  when?: Dayjs;
  channels: Channel[];
  text: string;
  media: string[];
  firstComment: string;
  status: 'schedule' | 'draft';
  group: string;
  errors: string[];
}

type RowResult = { created: boolean; error?: string };

// RFC 4180: a quoted field can hold the delimiter, line breaks and "" quotes
export const parseCsv = (input: string) => {
  const text = input.replace(/^﻿/, '');
  const delimiter = detectDelimiter(text);
  const records: string[][] = [];
  let record: string[] = [];
  let field = '';
  let quoted = false;
  let fieldStart = true;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char !== '"') {
        field += char;
      } else if (text[i + 1] === '"') {
        field += '"';
        i++;
      } else {
        quoted = false;
      }
      continue;
    }
    if (char === '"' && fieldStart) {
      quoted = true;
      fieldStart = false;
      continue;
    }
    if (char === delimiter) {
      record.push(field);
      field = '';
      fieldStart = true;
      continue;
    }
    if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') {
        i++;
      }
      record.push(field);
      records.push(record);
      record = [];
      field = '';
      fieldStart = true;
      continue;
    }
    field += char;
    fieldStart = false;
  }

  if (field || record.length) {
    record.push(field);
    records.push(record);
  }

  return records;
};

// Excel saves with ";" in the locales that write decimals with a comma
const detectDelimiter = (text: string) => {
  const counts: Record<string, number> = { ',': 0, ';': 0, '\t': 0 };
  let quoted = false;
  for (const char of text) {
    if (char === '"') {
      quoted = !quoted;
    } else if (!quoted && (char === '\n' || char === '\r')) {
      break;
    } else if (!quoted && char in counts) {
      counts[char]++;
    }
  }
  return Object.keys(counts).reduce((a, b) => (counts[b] > counts[a] ? b : a));
};

const escapeCsv = (value: string) =>
  /[",;\r\n]|^\s|\s$/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;

// UTF-8 with a BOM, so Excel opens the accents and emojis right
export const downloadCsv = (fileName: string, lines: string[][]) => {
  const url = URL.createObjectURL(
    new Blob(
      ['﻿' + lines.map((line) => line.map(escapeCsv).join(',')).join('\r\n')],
      { type: 'text/csv;charset=utf-8' }
    )
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

// plain text as the editor holds it, a paragraph per line
const toHtml = (text: string) =>
  text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .split('\n')
    .map((line) => `<p>${line}</p>`)
    .join('');

const splitList = (value: string) =>
  value
    .split('|')
    .map((p) => p.trim())
    .filter((p) => p);

const validExtension = new ValidUrlExtension();

// the same posts the editor sends, with each channel's default settings
const postsOf = (row: CsvRow, media: Media[]) =>
  row.channels.map((channel) => ({
    integration: { id: channel.id },
    group: row.group,
    settings: { __type: channel.identifier },
    value: [
      { content: toHtml(row.text), delay: 0, image: media },
      ...(row.firstComment
        ? [
            {
              content: toHtml(row.firstComment),
              delay: 0,
              image: [] as Media[],
            },
          ]
        : []),
    ],
  }));

const errorMessage = async (response: Response, fallback: string) => {
  const body = await response.json().catch(() => ({} as any));
  const message = Array.isArray(body?.message)
    ? body.message.join(', ')
    : body?.message || body?.msg;
  if (typeof message !== 'string' || !message) {
    return fallback;
  }
  return body?.name ? `${body.name}: ${message}` : message;
};

const ChannelAvatars: FC<{ channels: Channel[] }> = ({ channels }) => (
  <div className="flex items-center -space-x-[6px] rtl:space-x-reverse">
    {channels.slice(0, 5).map((channel) => (
      <div
        key={channel.id}
        className="relative shrink-0"
        data-tooltip-id="tooltip"
        data-tooltip-content={`${channel.name} (${channel.identifier})`}
      >
        <ImageWithFallback
          fallbackSrc="/no-picture.jpg"
          src={channel.picture || '/no-picture.jpg'}
          className="rounded-full border-2 border-newBgColorInner w-[26px] h-[26px] object-cover"
          alt={channel.name}
          width={26}
          height={26}
        />
        <PlatformIcon
          identifier={channel.identifier}
          size={12}
          className="absolute -bottom-[2px] -end-[2px]"
          iconClassName="rounded-full ring-2 ring-newBgColorInner"
          markClassName="hidden"
        />
      </div>
    ))}
    {channels.length > 5 && (
      <span className="w-[26px] h-[26px] rounded-full bg-newBgLineColor border-2 border-newBgColorInner text-[10px] font-[600] text-textItemBlur flex items-center justify-center">
        +{channels.length - 5}
      </span>
    )}
  </div>
);

const Steps: FC<{ current: number }> = ({ current }) => {
  const t = useT();
  const steps = [
    t('csv_step_prepare', 'Prepare'),
    t('csv_step_review', 'Review'),
    t('csv_step_import', 'Import'),
  ];
  return (
    <div className="flex items-center gap-[8px] text-[13px]">
      {steps.map((label, index) => (
        <div key={label} className="flex items-center gap-[8px]">
          {index > 0 && <div className="w-[20px] h-px bg-newBorder" />}
          <div
            className={clsx(
              'flex items-center gap-[6px]',
              index === current
                ? 'text-newTextColor font-[600]'
                : 'text-textItemBlur'
            )}
          >
            <span
              className={clsx(
                'w-[20px] h-[20px] rounded-full text-[11px] font-[600] flex items-center justify-center tabular-nums',
                index === current
                  ? 'bg-btnPrimary text-white'
                  : index < current
                  ? 'bg-boxFocused text-textItemFocused'
                  : 'bg-newBgLineColor'
              )}
            >
              {index + 1}
            </span>
            {label}
          </div>
        </div>
      ))}
    </div>
  );
};

const secondaryButton =
  'h-[40px] px-[14px] rounded-[10px] border border-newBorder bg-btnSimple text-newTextColor text-[14px] font-[500] flex items-center justify-center gap-[8px] hover:bg-boxHover transition-colors disabled:opacity-50 disabled:pointer-events-none';
const primaryButton =
  'h-[40px] px-[16px] rounded-[10px] bg-btnPrimary text-white text-[14px] font-[600] flex items-center justify-center gap-[8px] hover:brightness-[1.15] transition-[filter] disabled:opacity-50 disabled:pointer-events-none';

export const ImportCsvModal: FC<{
  close: () => void;
  reload: () => void;
}> = ({ close, reload }) => {
  const fetch = useFetch();
  const t = useT();
  const { data: integrations } = useIntegrationList();
  const fileInput = useRef<HTMLInputElement>(null);
  const cancelled = useRef(false);
  const [step, setStep] = useState<'prepare' | 'review' | 'import'>('prepare');
  const [dragging, setDragging] = useState(false);
  const [fileName, setFileName] = useState('');
  const [fileError, setFileError] = useState('');
  const [header, setHeader] = useState<string[]>([]);
  // "error" is in the file with the failed rows that is downloaded here
  const unknownColumns = header.filter(
    (p) =>
      p.trim() && ![...CSV_COLUMNS, 'error'].some((name) => name === toColumn(p))
  );
  const [rows, setRows] = useState<CsvRow[]>([]);
  const [checking, setChecking] = useState(false);
  const [results, setResults] = useState<Record<string, RowResult>>({});
  const [running, setRunning] = useState(false);
  const [stopped, setStopped] = useState('');

  useEffect(() => {
    return () => {
      cancelled.current = true;
    };
  }, []);

  const channels = useMemo(
    () => ((integrations || []) as Channel[]).filter((p) => !p.inBetweenSteps),
    [integrations]
  );

  const findChannels = useCallback(
    (value: string): Channel[] => {
      const id = value.trim();
      // "instagram:name" picks one of the channels that share a name
      const [prefix, ...rest] = id.split(':');
      const platform = rest.length
        ? channels.some((p) => p.identifier === prefix.toLowerCase())
          ? prefix.toLowerCase()
          : ''
        : '';
      const name = (platform ? rest.join(':') : id)
        .toLowerCase()
        .replace(/^@/, '');
      const byId = channels.filter((p) => p.id === id || p.internalId === id);
      if (byId.length) {
        return byId;
      }
      return channels.filter(
        (p) =>
          (!platform || p.identifier === platform) &&
          [p.name, p.display, p.originalName].some(
            (n) => (n || '').toLowerCase() === name
          )
      );
    },
    [channels]
  );

  const buildRows = useCallback(
    (records: string[][]) => {
      const columns = records[0].map(toColumn);
      const missing = ['date', 'time', 'text'].filter(
        (p) => !columns.includes(p)
      );
      if (!columns.includes('channels') && !columns.includes('client')) {
        missing.push('channels');
      }
      if (missing.length) {
        return {
          error: t(
            'csv_missing_columns',
            'Missing columns: {{columns}}. Download the template to see the expected header row.',
            { ...plain, columns: missing.join(', ') }
          ),
        };
      }

      const data = records
        .map((record, index) => ({ record, line: index + 1 }))
        .slice(1)
        .filter(({ record }) => record.some((p) => p.trim()));

      if (!data.length) {
        return { error: t('csv_no_rows', 'The file has no posts in it.') };
      }
      if (data.length > MAX_ROWS) {
        return {
          error: t(
            'csv_too_many_rows',
            'The file has {{total}} posts, you can import up to {{max}} at once.',
            { ...plain, total: data.length, max: MAX_ROWS }
          ),
        };
      }

      const now = newDayjs();
      const list: CsvRow[] = data.map(({ record, line }) => {
        const cell = (name: string) => {
          const index = columns.indexOf(name);
          return index === -1 ? '' : (record[index] || '').trim();
        };
        const errors: string[] = [];

        const found = new Map<string, Channel>();
        for (const value of splitList(cell('channels'))) {
          const matches = findChannels(value);
          if (!matches.length) {
            errors.push(
              t('csv_unknown_channel', 'Unknown channel "{{name}}"', {
                ...plain,
                name: value,
              })
            );
          } else if (matches.length > 1) {
            errors.push(
              t(
                'csv_ambiguous_channel',
                '"{{name}}" matches {{total}} channels, write it as platform:name (for example {{example}}) or use the channel id',
                {
                  ...plain,
                  name: value,
                  total: matches.length,
                  example: `${matches[0].identifier}:${value}`,
                }
              )
            );
          } else {
            found.set(matches[0].id, matches[0]);
          }
        }
        for (const value of splitList(cell('client'))) {
          const ofClient = channels.filter(
            (p) =>
              (p.customer?.name || '').toLowerCase() === value.toLowerCase() &&
              !p.disabled
          );
          if (!ofClient.length) {
            errors.push(
              t(
                'csv_unknown_client',
                'Unknown client "{{name}}" or it has no active channels',
                { ...plain, name: value }
              )
            );
          }
          ofClient.forEach((p) => found.set(p.id, p));
        }
        const rowChannels = Array.from(found.values());
        if (!rowChannels.length && !errors.length) {
          errors.push(t('csv_no_channel', 'No channel selected'));
        }
        for (const channel of rowChannels) {
          if (channel.disabled) {
            errors.push(
              t('csv_disabled_channel', '"{{name}}" is disabled', {
                ...plain,
                name: channel.name,
              })
            );
          } else if (channel.refreshNeeded) {
            errors.push(
              t('csv_reconnect_channel', '"{{name}}" needs to be reconnected', {
                ...plain,
                name: channel.name,
              })
            );
          }
        }

        const rawStatus = cell('status').toLowerCase();
        const status = rawStatus === 'draft' ? 'draft' : 'schedule';
        if (
          rawStatus &&
          !['draft', 'schedule', 'scheduled'].includes(rawStatus)
        ) {
          errors.push(
            ['published', 'failed'].includes(rawStatus)
              ? t(
                  'csv_past_status',
                  'This post is {{status}} already, change the status to "schedule" or "draft" to post it again',
                  { ...plain, status: rawStatus }
                )
              : t('csv_bad_status', 'Status must be "schedule" or "draft"')
          );
        }

        const date = cell('date');
        // Excel can add the seconds
        const time = cell('time')
          .replace(/^(\d):/, '0$1:')
          .replace(/^(\d{2}:\d{2}):00$/, '$1');
        let when: Dayjs | undefined;
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
          errors.push(t('csv_bad_date', 'Invalid date, use YYYY-MM-DD'));
        } else if (!/^\d{2}:\d{2}$/.test(time)) {
          errors.push(t('csv_bad_time', 'Invalid time, use HH:mm (24h)'));
        } else {
          const parsed = newDayjs(`${date}T${time}`);
          if (
            !parsed.isValid() ||
            parsed.format('YYYY-MM-DD HH:mm') !== `${date} ${time}`
          ) {
            errors.push(
              t('csv_bad_datetime', 'This date or time does not exist')
            );
          } else {
            when = parsed;
            if (status === 'schedule' && parsed.isBefore(now)) {
              errors.push(t('csv_past_date', 'The date is in the past'));
            }
          }
        }

        const media = splitList(cell('media_urls'));
        for (const url of media) {
          if (!/^https:\/\//i.test(url)) {
            errors.push(
              t(
                'csv_media_https',
                'Media must be a public https:// URL: {{url}}',
                { ...plain, url }
              )
            );
          } else if (!validExtension.validate(url, undefined as any)) {
            errors.push(validExtension.defaultMessage(undefined as any));
          }
        }

        const text = cell('text').replace(/\r\n?/g, '\n');
        if (!text && !media.length) {
          errors.push(t('csv_empty_post', 'The post needs text or media'));
        }

        return {
          key: makeId(10),
          line,
          raw: record,
          date,
          time,
          when,
          channels: rowChannels,
          text,
          media,
          firstComment: cell('first_comment').replace(/\r\n?/g, '\n'),
          status,
          group: makeId(10),
          errors,
        };
      });

      return { rows: list };
    },
    [channels, findChannels, t]
  );

  // the server runs the platforms' own checks (settings, media, length),
  // the same ones it runs when the posts are created
  const checkRows = useCallback(
    async (list: CsvRow[]) => {
      const items = list
        .filter((row) => !row.errors.length)
        .flatMap((row) =>
          postsOf(
            row,
            row.media.map((path) => ({ id: '', path }))
          ).map((post, index) => ({ row, channel: row.channels[index], post }))
        );

      const found: Record<string, string[]> = {};
      for (let i = 0; i < items.length; i += VALIDATION_CHUNK) {
        const chunk = items.slice(i, i + VALIDATION_CHUNK);
        try {
          const response = await fetch('/posts/valid', {
            method: 'POST',
            body: JSON.stringify({ posts: chunk.map((p) => p.post) }),
          });
          if (!response.ok) {
            continue;
          }
          const checks: any[] = await response.json();
          checks.forEach((check, index) => {
            const { row, channel } = chunk[index];
            const label = `${channel.name} (${channel.identifier})`;
            const errors = (found[row.key] = found[row.key] || []);
            if (check.emptyContent) {
              errors.push(
                `${label}: ${t(
                  'csv_empty_post',
                  'The post needs text or media'
                )}`
              );
            }
            // a draft is saved without these checks, like in the editor
            if (row.status === 'draft') {
              return;
            }
            if (!check.valid) {
              errors.push(
                `${label}: ${t(
                  'csv_needs_settings',
                  'needs settings, create it in the editor'
                )}${check.settingsError ? ` (${check.settingsError})` : ''}`
              );
            } else if (check.errors !== true) {
              errors.push(`${label}: ${check.errors}`);
            }
            if (check.tooLong) {
              errors.push(
                `${label}: ${t(
                  'csv_too_long',
                  'the text is too long, the limit is {{max}} characters',
                  { ...plain, max: check.maximumCharacters }
                )}`
              );
            }
          });
        } catch (err) {
          // the posts are checked again when they are created
        }
      }

      return found;
    },
    [fetch, t]
  );

  const loadFile = useCallback(
    async (file?: File | null) => {
      if (!file) {
        return;
      }
      setFileError('');
      if (!/\.csv$/i.test(file.name) && file.type !== 'text/csv') {
        setFileError(t('csv_not_csv', 'Choose a .csv file'));
        return;
      }
      const records = parseCsv(await readText(file));
      if (!records.length) {
        setFileError(t('csv_no_rows', 'The file has no posts in it.'));
        return;
      }
      const built = buildRows(records);
      if (built.error || !built.rows) {
        setFileError(built.error || '');
        return;
      }

      setFileName(file.name);
      setHeader(records[0]);
      setRows(built.rows);
      setResults({});
      setStopped('');
      setStep('review');
      setChecking(true);
      const found = await checkRows(built.rows);
      setRows((current) =>
        current.map((row) =>
          found[row.key]?.length
            ? { ...row, errors: [...row.errors, ...found[row.key]] }
            : row
        )
      );
      setChecking(false);
    },
    [buildRows, checkRows, t]
  );

  const downloadTemplate = useCallback(() => {
    const active = channels.filter((p) => !p.disabled);
    const first = active[0];
    const second = active.find((p) => p.id !== first?.id);
    const client = active.find((p) => p.customer?.name)?.customer?.name;
    const tomorrow = newDayjs().add(1, 'day');
    downloadCsv('queueup-import-template.csv', [
      [...CSV_COLUMNS],
      [
        tomorrow.format('YYYY-MM-DD'),
        '10:00',
        [first, second]
          .filter((p): p is Channel => !!p)
          // a name that several channels share is written with its platform
          .map((p) =>
            findChannels(p.name).length > 1
              ? `${p.identifier}:${p.name}`
              : p.name
          )
          .join('|') || 'Channel name',
        '',
        'Our new collection is live!\nTap the link in bio, and say "hi" to the team.',
        '',
        'Shop now: https://example.com',
        'schedule',
      ],
      [
        tomorrow.add(1, 'day').format('YYYY-MM-DD'),
        '15:30',
        '',
        client || 'Client name',
        'Behind the scenes of our photo shoot',
        'https://example.com/photo.jpg',
        '',
        'draft',
      ],
    ]);
  }, [channels, findChannels]);

  const removeRow = useCallback((key: string) => {
    setRows((current) => current.filter((row) => row.key !== key));
  }, []);

  const ready = useMemo(() => rows.filter((row) => !row.errors.length), [rows]);
  const withErrors = rows.length - ready.length;

  const startImport = useCallback(async () => {
    const list = ready;
    setStep('import');
    setRunning(true);
    setResults({});
    const uploaded = new Map<string, Media>();

    for (let index = 0; index < list.length; index++) {
      if (cancelled.current) {
        break;
      }
      const row = list[index];
      const fail = (error: string) =>
        setResults((current) => ({
          ...current,
          [row.key]: { created: false, error },
        }));

      const media: Media[] = [];
      let mediaFailed = false;
      for (const url of row.media) {
        if (!uploaded.has(url)) {
          const response = await fetch('/media/upload-from-url', {
            method: 'POST',
            body: JSON.stringify({ url }),
          }).catch(() => null);
          if (!response?.ok) {
            fail(
              `${t('csv_media_failed', 'Could not upload {{url}}', {
                ...plain,
                url,
              })}: ${
                response
                  ? await errorMessage(
                      response,
                      t('csv_media_unreachable', 'the URL could not be read')
                    )
                  : t('csv_media_unreachable', 'the URL could not be read')
              }`
            );
            mediaFailed = true;
            break;
          }
          const saved = await response.json();
          uploaded.set(url, { id: saved.id, path: saved.path });
        }
        media.push(uploaded.get(url)!);
      }
      if (mediaFailed) {
        continue;
      }

      const response = await fetch('/posts', {
        method: 'POST',
        body: JSON.stringify({
          type: row.status,
          shortLink: false,
          tags: [],
          date: row.when!.utc().format('YYYY-MM-DDTHH:mm:ss'),
          posts: postsOf(row, media),
        }),
      }).catch(() => null);

      if (response?.status === 402) {
        fail(t('csv_plan_limit', 'The post limit of your plan was reached'));
        setStopped(
          t('csv_plan_limit', 'The post limit of your plan was reached')
        );
        break;
      }
      if (!response?.ok) {
        fail(
          response
            ? await errorMessage(
                response,
                t('post_save_failed', 'Could not save the post')
              )
            : t('post_save_failed', 'Could not save the post')
        );
        continue;
      }
      setResults((current) => ({ ...current, [row.key]: { created: true } }));
    }

    setRunning(false);
    reload();
  }, [ready, fetch, reload, t]);

  const done = Object.values(results).length;
  const created = Object.values(results).filter((p) => p.created).length;
  const failed = ready.filter(
    (row) => results[row.key] && !results[row.key].created
  );

  const downloadFailed = useCallback(() => {
    downloadCsv('queueup-import-failed.csv', [
      [...header, 'error'],
      ...failed.map((row) => [...row.raw, results[row.key]?.error || '']),
    ]);
  }, [header, failed, results]);

  return (
    <div className="flex flex-col gap-[20px] w-full min-w-0 text-[14px]">
      <Steps current={step === 'prepare' ? 0 : step === 'review' ? 1 : 2} />

      {step === 'prepare' && (
        <>
          <div className="text-textItemBlur text-[14px] leading-[20px]">
            {t(
              'csv_intro',
              'Schedule many posts at once. Each row is one post, created on every channel listed in the row. Dates and times are in your timezone.'
            )}
          </div>
          <div className="rounded-[12px] border border-newBorder overflow-hidden">
            <div className="grid grid-cols-[180px_minmax(0,1fr)] mobile:grid-cols-[120px_minmax(0,1fr)] bg-newTableHeader text-[12px] uppercase tracking-[0.04em] text-textItemBlur px-[16px] py-[10px] gap-[12px]">
              <div>{t('csv_column', 'Column')}</div>
              <div>{t('csv_content', 'Content')}</div>
            </div>
            {[
              [
                'date',
                true,
                t('csv_help_date', 'YYYY-MM-DD, for example 2026-03-15'),
              ],
              [
                'time',
                true,
                t('csv_help_time', 'HH:mm in 24h, for example 09:30 or 18:00'),
              ],
              [
                'channels',
                true,
                t(
                  'csv_help_channels',
                  'Channel names or ids, separated by |. When two channels share a name, write platform:name (instagram:apexsolar)'
                ),
              ],
              [
                'client',
                false,
                t(
                  'csv_help_client',
                  'A client name, posts on all of its channels (instead of or with channels)'
                ),
              ],
              [
                'text',
                true,
                t(
                  'csv_help_text',
                  'The post. Line breaks, commas and quotes are fine inside a quoted cell'
                ),
              ],
              [
                'media_urls',
                false,
                t(
                  'csv_help_media',
                  'Public https:// links to .jpg, .png, .gif, .webp or .mp4 files, separated by |'
                ),
              ],
              [
                'first_comment',
                false,
                t(
                  'csv_help_comment',
                  'Posted as the first comment, on the platforms that have comments'
                ),
              ],
              [
                'status',
                false,
                t('csv_help_status', '"schedule" (default) or "draft"'),
              ],
            ].map(([name, required, help]) => (
              <div
                key={name as string}
                className="grid grid-cols-[180px_minmax(0,1fr)] mobile:grid-cols-[120px_minmax(0,1fr)] gap-[12px] px-[16px] py-[10px] border-t border-newTableBorder items-baseline"
              >
                <div className="flex items-center gap-[6px] min-w-0 mobile:flex-col mobile:items-start mobile:gap-[2px]">
                  <code className="text-[12px] font-mono px-[6px] py-[2px] rounded-[6px] bg-newBgLineColor text-newTextColor truncate">
                    {name}
                  </code>
                  {!required && (
                    <span className="shrink-0 text-[11px] text-textItemBlur">
                      {t('optional', 'optional')}
                    </span>
                  )}
                </div>
                <div className="text-[13px] text-textItemBlur leading-[18px]">
                  {help}
                </div>
              </div>
            ))}
          </div>

          <label
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              loadFile(e.dataTransfer.files?.[0]);
            }}
            className={clsx(
              'flex flex-col items-center justify-center gap-[8px] rounded-[12px] border border-dashed px-[16px] py-[28px] text-center cursor-pointer transition-colors',
              dragging
                ? 'border-btnPrimary bg-boxFocused'
                : 'border-newBorder hover:bg-boxHover'
            )}
          >
            <div className="w-[40px] h-[40px] rounded-[10px] bg-newBgLineColor text-textItemBlur flex items-center justify-center">
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M12 15V4m0 0L8 8m4-4 4 4M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
            <div className="text-[14px] font-[600]">
              {t('csv_drop', 'Drop your CSV file here, or')}{' '}
              <span className="text-btnPrimary dark:text-textItemFocused">
                {t('csv_browse', 'browse')}
              </span>
            </div>
            <div className="text-[12px] text-textItemBlur">
              {t(
                'csv_drop_hint_any',
                'Up to {{max}} posts, comma or semicolon separated',
                { ...plain, max: MAX_ROWS }
              )}
            </div>
            <input
              ref={fileInput}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => {
                loadFile(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </label>

          {!!fileError && (
            <div className="rounded-[10px] bg-red-500/10 text-red-600 dark:text-red-400 text-[13px] px-[12px] py-[10px]">
              {fileError}
            </div>
          )}

          <div className="flex items-center justify-between gap-[12px] mobile:flex-col-reverse mobile:items-stretch">
            <button
              type="button"
              onClick={downloadTemplate}
              className={secondaryButton}
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M12 4v11m0 0-4-4m4 4 4-4M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              {t('csv_download_template', 'Download template')}
            </button>
            <button
              type="button"
              onClick={close}
              className={clsx(secondaryButton, 'mobile:hidden')}
            >
              {t('cancel', 'Cancel')}
            </button>
          </div>
        </>
      )}

      {step === 'review' && (
        <>
          <div className="flex items-center gap-[8px] flex-wrap">
            <div className="font-[600] truncate max-w-full">{fileName}</div>
            <span className="h-[22px] px-[8px] rounded-full bg-newBgLineColor text-[12px] font-[500] text-textItemBlur flex items-center tabular-nums">
              {t('csv_rows_total', '{{total}} rows', {
                ...plain,
                total: rows.length,
              })}
            </span>
            {!checking && (
              <>
                <span className="h-[22px] px-[8px] rounded-full bg-emerald-500/10 text-[12px] font-[600] text-emerald-700 dark:text-emerald-400 flex items-center tabular-nums">
                  {t('csv_rows_ready', '{{total}} ready', {
                    ...plain,
                    total: ready.length,
                  })}
                </span>
                {withErrors > 0 && (
                  <span className="h-[22px] px-[8px] rounded-full bg-red-500/10 text-[12px] font-[600] text-red-600 dark:text-red-400 flex items-center tabular-nums">
                    {t('csv_rows_errors', '{{total}} with errors', {
                      ...plain,
                      total: withErrors,
                    })}
                  </span>
                )}
              </>
            )}
            <button
              type="button"
              onClick={() => setStep('prepare')}
              className="ms-auto h-[32px] px-[10px] rounded-[8px] text-[13px] font-[500] text-textItemBlur hover:text-newTextColor hover:bg-boxHover"
            >
              {t('csv_other_file', 'Choose another file')}
            </button>
          </div>

          {!!unknownColumns.length && (
            <div className="rounded-[10px] bg-amber-500/10 px-[14px] py-[10px] text-[13px] leading-[19px] text-newTextColor">
              {t(
                'csv_unknown_columns',
                'Not imported, these columns are not known: {{columns}}. The names to use are {{known}}.',
                {
                  ...plain,
                  columns: unknownColumns.join(', '),
                  known: CSV_COLUMNS.join(', '),
                }
              )}
            </div>
          )}

          <div className="rounded-[12px] border border-newBorder overflow-hidden">
            <div className="grid grid-cols-[44px_120px_150px_minmax(0,1fr)_92px_36px] gap-[12px] items-center bg-newTableHeader text-[12px] uppercase tracking-[0.04em] text-textItemBlur px-[12px] py-[10px] mobile:hidden">
              <div>{t('csv_row', 'Row')}</div>
              <div>{t('csv_when', 'When')}</div>
              <div>{t('channels', 'Channels')}</div>
              <div>{t('csv_post', 'Post')}</div>
              <div>{t('csv_status', 'Status')}</div>
              <div />
            </div>
            <div className="max-h-[min(52vh,520px)] overflow-y-auto scrollbar scrollbar-thumb-fifth scrollbar-track-newBgColor">
              {rows.map((row) => (
                <div
                  key={row.key}
                  className={clsx(
                    'grid grid-cols-[44px_120px_150px_minmax(0,1fr)_92px_36px] gap-[12px] items-start px-[12px] py-[10px] border-t border-newTableBorder first:border-t-0 hover:bg-boxHover',
                    'mobile:grid-cols-[minmax(0,1fr)_auto_36px] mobile:gap-y-[6px]'
                  )}
                >
                  <div className="text-[12px] text-textItemBlur tabular-nums pt-[4px] mobile:hidden">
                    {row.line}
                  </div>
                  <div className="text-[13px] tabular-nums pt-[2px] mobile:col-span-1 mobile:flex mobile:gap-[6px]">
                    <div className="font-[500]">
                      {row.when
                        ? row.when.format('ddd, MMM D')
                        : row.date || '—'}
                    </div>
                    <div className="text-textItemBlur">
                      {row.when ? row.when.format('HH:mm') : row.time}
                      <span className="hidden mobile:inline">
                        {' '}
                        · {t('csv_row', 'Row')} {row.line}
                      </span>
                    </div>
                  </div>
                  <div className="pt-[1px] mobile:hidden">
                    {row.channels.length ? (
                      <ChannelAvatars channels={row.channels} />
                    ) : (
                      <span className="text-[13px] text-textItemBlur">—</span>
                    )}
                  </div>
                  <div className="hidden mobile:block justify-self-end">
                    <StatusBadge status={row.status} />
                  </div>
                  <button
                    type="button"
                    onClick={() => removeRow(row.key)}
                    aria-label={t('csv_remove_row', 'Remove row')}
                    data-tooltip-id="tooltip"
                    data-tooltip-content={t('csv_remove_row', 'Remove row')}
                    className="hidden mobile:flex w-[32px] h-[32px] rounded-[8px] items-center justify-center text-textItemBlur hover:text-newTextColor hover:bg-boxHover"
                  >
                    <RemoveIcon />
                  </button>
                  <div className="min-w-0 flex flex-col gap-[4px] mobile:col-span-3">
                    {row.channels.length > 0 && (
                      <div className="hidden mobile:block">
                        <ChannelAvatars channels={row.channels} />
                      </div>
                    )}
                    <div className="text-[13px] leading-[18px] line-clamp-2 break-words">
                      {row.text || (
                        <span className="text-textItemBlur">
                          {t('csv_no_text', 'No text')}
                        </span>
                      )}
                    </div>
                    {(row.media.length > 0 || !!row.firstComment) && (
                      <div className="flex gap-[6px] flex-wrap">
                        {row.media.length > 0 && (
                          <span className="h-[20px] px-[6px] rounded-[6px] bg-newBgLineColor text-[11px] text-textItemBlur flex items-center">
                            {t('csv_media_count', '{{total}} media', {
                              ...plain,
                              total: row.media.length,
                            })}
                          </span>
                        )}
                        {!!row.firstComment && (
                          <span className="h-[20px] px-[6px] rounded-[6px] bg-newBgLineColor text-[11px] text-textItemBlur flex items-center">
                            {t('csv_first_comment', 'First comment')}
                          </span>
                        )}
                      </div>
                    )}
                    {row.errors.length > 0 && (
                      <ul className="flex flex-col gap-[2px] text-[12px] leading-[16px] text-red-600 dark:text-red-400">
                        {row.errors.map((error, index) => (
                          <li
                            key={index}
                            className="flex gap-[6px] break-words min-w-0"
                          >
                            <span aria-hidden="true">•</span>
                            <span className="min-w-0">{error}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <div className="pt-[1px] mobile:hidden">
                    <StatusBadge status={row.status} />
                  </div>
                  <button
                    type="button"
                    onClick={() => removeRow(row.key)}
                    aria-label={t('csv_remove_row', 'Remove row')}
                    data-tooltip-id="tooltip"
                    data-tooltip-content={t('csv_remove_row', 'Remove row')}
                    className="w-[32px] h-[32px] -mt-[4px] rounded-[8px] flex items-center justify-center text-textItemBlur hover:text-newTextColor hover:bg-boxHover mobile:hidden"
                  >
                    <RemoveIcon />
                  </button>
                </div>
              ))}
              {!rows.length && (
                <div className="py-[32px] text-center text-[13px] text-textItemBlur">
                  {t('csv_all_removed', 'All rows were removed')}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-[12px] mobile:flex-col mobile:items-stretch">
            <div className="flex-1 text-[13px] text-textItemBlur flex items-center gap-[8px]">
              {checking ? (
                <>
                  <Spinner />
                  {t(
                    'csv_checking',
                    'Checking the posts with each platform...'
                  )}
                </>
              ) : withErrors > 0 ? (
                t(
                  'csv_errors_skipped',
                  'Rows with errors are skipped. Fix them in the file and import it again, or remove them.'
                )
              ) : (
                t('csv_all_ready', 'Every row is ready to import.')
              )}
            </div>
            <button
              type="button"
              onClick={close}
              className={clsx(secondaryButton, 'mobile:order-2')}
            >
              {t('cancel', 'Cancel')}
            </button>
            <button
              type="button"
              disabled={checking || !ready.length}
              onClick={startImport}
              className={primaryButton}
            >
              {ready.length === 1
                ? t('csv_import_one', 'Import 1 post')
                : t('csv_import_n', 'Import {{total}} posts', {
                    ...plain,
                    total: ready.length,
                  })}
            </button>
          </div>
        </>
      )}

      {step === 'import' && (
        <>
          <div className="flex flex-col gap-[10px]">
            <div className="flex items-center justify-between text-[13px]">
              <div className="font-[600] flex items-center gap-[8px]">
                {running && <Spinner />}
                {running
                  ? t('csv_importing', 'Importing {{done}} of {{total}}...', {
                      ...plain,
                      done: Math.min(done + 1, ready.length),
                      total: ready.length,
                    })
                  : t('csv_import_finished', 'Import finished')}
              </div>
              <div className="text-textItemBlur tabular-nums">
                {done}/{ready.length}
              </div>
            </div>
            <div className="h-[6px] rounded-full bg-newBgLineColor overflow-hidden">
              <div
                className="h-full rounded-full bg-btnPrimary transition-[width] duration-300"
                style={{
                  width: `${ready.length ? (done / ready.length) * 100 : 0}%`,
                }}
              />
            </div>
          </div>

          {!running && (
            <div className="grid grid-cols-2 gap-[12px]">
              <div className="rounded-[12px] border border-newBorder p-[16px] flex flex-col gap-[4px]">
                <div className="text-[12px] uppercase tracking-[0.04em] text-textItemBlur">
                  {t('csv_created', 'Created')}
                </div>
                <div className="text-[22px] font-[650] tabular-nums text-emerald-700 dark:text-emerald-400">
                  {created}
                </div>
              </div>
              <div className="rounded-[12px] border border-newBorder p-[16px] flex flex-col gap-[4px]">
                <div className="text-[12px] uppercase tracking-[0.04em] text-textItemBlur">
                  {t('csv_failed', 'Failed')}
                </div>
                <div
                  className={clsx(
                    'text-[22px] font-[650] tabular-nums',
                    failed.length
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-textItemBlur'
                  )}
                >
                  {failed.length}
                </div>
              </div>
            </div>
          )}

          {!!stopped && (
            <div className="rounded-[10px] bg-red-500/10 text-red-600 dark:text-red-400 text-[13px] px-[12px] py-[10px]">
              {stopped}.{' '}
              {t('csv_stopped', 'The remaining rows were not imported.')}
            </div>
          )}

          {failed.length > 0 && (
            <div className="rounded-[12px] border border-newBorder overflow-hidden">
              <div className="bg-newTableHeader text-[12px] uppercase tracking-[0.04em] text-textItemBlur px-[12px] py-[10px]">
                {t('csv_failed_rows', 'Failed rows')}
              </div>
              <div className="max-h-[260px] overflow-y-auto">
                {failed.map((row) => (
                  <div
                    key={row.key}
                    className="flex gap-[12px] px-[12px] py-[10px] border-t border-newTableBorder text-[13px]"
                  >
                    <div className="w-[56px] shrink-0 text-textItemBlur tabular-nums">
                      {t('csv_row', 'Row')} {row.line}
                    </div>
                    <div className="min-w-0 flex-1 break-words text-red-600 dark:text-red-400">
                      {results[row.key]?.error}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-[12px] mobile:flex-col-reverse mobile:items-stretch">
            {running ? (
              <button
                type="button"
                onClick={() => {
                  cancelled.current = true;
                }}
                className={secondaryButton}
              >
                {t('csv_stop', 'Stop')}
              </button>
            ) : (
              <>
                {failed.length > 0 && (
                  <button
                    type="button"
                    onClick={downloadFailed}
                    className={secondaryButton}
                  >
                    {t('csv_download_failed', 'Download failed rows')}
                  </button>
                )}
                <button type="button" onClick={close} className={primaryButton}>
                  {t('done', 'Done')}
                </button>
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
};

const StatusBadge: FC<{ status: 'schedule' | 'draft' }> = ({ status }) => {
  const t = useT();
  return (
    <span
      className={clsx(
        'h-[22px] px-[8px] rounded-full text-[12px] font-[500] inline-flex items-center whitespace-nowrap',
        status === 'draft'
          ? 'bg-newBgLineColor text-textItemBlur'
          : 'bg-boxFocused text-textItemFocused'
      )}
    >
      {status === 'draft' ? t('draft', 'Draft') : t('scheduled', 'Scheduled')}
    </span>
  );
};

const RemoveIcon = () => (
  <svg
    width="12"
    height="12"
    viewBox="0 0 12 12"
    fill="none"
    aria-hidden="true"
  >
    <path
      d="M1 1L11 11M11 1L1 11"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
    />
  </svg>
);

const Spinner = () => (
  <span className="w-[14px] h-[14px] rounded-full border-2 border-newBorder border-t-btnPrimary animate-spin shrink-0" />
);
