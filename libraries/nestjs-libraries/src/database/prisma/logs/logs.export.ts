import dayjs from 'dayjs';

export type LogsExportField = [string, unknown, { block?: boolean }?];

const SEPARATOR = '-'.repeat(80);

const toText = (value: unknown) => {
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (typeof value === 'object') {
    try {
      return JSON.stringify(value, null, 2);
    } catch (err) {
      return String(value);
    }
  }
  return String(value);
};

const indent = (text: string) =>
  text
    .split('\n')
    .map((line) => '  ' + line)
    .join('\n');

// The text export of the activity / error logs: a header, then one block per
// row with "Key: value" lines, stacks and objects indented under their key
export const formatLogsExport = (
  title: string,
  orgName: string,
  filters: Record<string, unknown>,
  rows: LogsExportField[][]
) => {
  const usedFilters = Object.entries(filters)
    .filter(([, value]) => value !== undefined && value !== null && value !== '')
    .map(([key, value]) => `${key}=${toText(value)}`);

  const header = [
    title,
    `Instance: ${process.env.FRONTEND_URL || ''}`,
    `Organization: ${orgName}`,
    `Exported at: ${dayjs().toISOString()}`,
    `Filters: ${usedFilters.length ? usedFilters.join(', ') : 'none'}`,
    `Rows: ${rows.length}`,
    SEPARATOR,
  ].join('\n');

  const blocks = rows.map((fields) =>
    fields
      .filter(
        ([, value]) => value !== undefined && value !== null && value !== ''
      )
      .map(([key, value, options]) =>
        options?.block
          ? `${key}:\n${indent(toText(value))}`
          : `${key}: ${toText(value)}`
      )
      .join('\n')
  );

  return [header, ...blocks.map((block) => block + '\n' + SEPARATOR)].join(
    '\n'
  ) + '\n';
};

export const logsExportFileName = (name: string) =>
  `${name}-${dayjs().format('YYYY-MM-DD')}.txt`;
