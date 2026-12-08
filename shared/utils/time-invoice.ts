import { DateTime } from 'luxon';
import type { TimeEntry } from '../types/models';
import { formatDate, toHours } from './format';
import type { InvoiceItemInput } from './schemas';

export type TimeGrouping = 'entry' | 'day' | 'description' | 'single';

export const timeGroupings: { value: TimeGrouping; label: string }[] = [
  { value: 'entry', label: 'One line per time entry' },
  { value: 'day', label: 'One line per day' },
  { value: 'description', label: 'One line per description' },
  { value: 'single', label: 'A single line' },
];

type Entry = Pick<TimeEntry, 'description' | 'start' | 'durationSeconds'>;

const day = (entry: Entry) => DateTime.fromISO(entry.start).toISODate()!;

const unique = (values: string[]) => [...new Set(values.filter(Boolean))];

// Turns time entries into invoice lines billed by the hour. Quantities are
// hours rounded to 2 decimals per line, and lines that round to 0 are dropped.
// Lines are in chronological order (by their first entry).
export function timeEntriesToItems(
  entries: Entry[],
  options: {
    grouping: TimeGrouping;
    hourlyRateCents: number;
    projectId: number | null;
    projectName: string;
  }
): InvoiceItemInput[] {
  const sorted = [...entries].sort((a, b) => a.start.localeCompare(b.start));
  const descriptionOf = (entry: Entry) =>
    entry.description.trim() || options.projectName;

  const groups = new Map<string, Entry[]>();
  for (const entry of sorted) {
    const key =
      options.grouping === 'entry'
        ? String(groups.size)
        : options.grouping === 'day'
          ? day(entry)
          : options.grouping === 'description'
            ? descriptionOf(entry).toLocaleLowerCase()
            : 'all';
    groups.set(key, [...(groups.get(key) ?? []), entry]);
  }

  return [...groups.values()]
    .map(group => {
      const first = group[0]!;
      const last = group[group.length - 1]!;
      const descriptions = unique(group.map(entry => entry.description.trim()));
      const title =
        options.grouping === 'entry'
          ? `${formatDate(first.start)} ${descriptionOf(first)}`
          : options.grouping === 'day'
            ? `${formatDate(first.start)} ${descriptions.join(', ') || options.projectName}`
            : options.grouping === 'description'
              ? descriptionOf(first)
              : day(first) === day(last)
                ? `${options.projectName}, ${formatDate(first.start)}`
                : `${options.projectName}, ${formatDate(first.start)} – ${formatDate(last.start)}`;
      const seconds = group.reduce((sum, e) => sum + e.durationSeconds, 0);
      return {
        title: title.slice(0, 1000),
        qty: toHours(seconds),
        unitPriceCents: options.hourlyRateCents,
        projectId: options.projectId,
      };
    })
    .filter(item => item.qty > 0);
}
