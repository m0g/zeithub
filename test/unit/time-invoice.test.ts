import { describe, expect, it } from 'vitest';
import { timeEntriesToItems } from '../../shared/utils/time-invoice';

// Midday UTC, so the local day is the same in any test time zone.
const entries = [
  {
    description: 'Build',
    start: '2026-11-03T12:00:00Z',
    durationSeconds: 3600,
  },
  {
    description: 'Kickoff',
    start: '2026-11-02T12:00:00Z',
    durationSeconds: 9000,
  },
  {
    description: 'build ',
    start: '2026-11-03T13:00:00Z',
    durationSeconds: 1800,
  },
  { description: '', start: '2026-11-05T12:00:00Z', durationSeconds: 601 },
  { description: 'Blip', start: '2026-11-05T13:00:00Z', durationSeconds: 10 },
];
const options = {
  hourlyRateCents: 8000,
  projectId: 7,
  projectName: 'Lütronic',
};

const lines = (
  grouping: Parameters<typeof timeEntriesToItems>[1]['grouping']
) =>
  timeEntriesToItems(entries, { ...options, grouping }).map(item => [
    item.title,
    item.qty,
  ]);

describe('timeEntriesToItems', () => {
  it('makes one line per entry, oldest first, dropping zero-hour lines', () => {
    expect(lines('entry')).toEqual([
      ['02/11/2026 Kickoff', 2.5],
      ['03/11/2026 Build', 1],
      ['03/11/2026 build', 0.5],
      ['05/11/2026 Lütronic', 0.17],
    ]);
  });

  it('groups by day', () => {
    expect(lines('day')).toEqual([
      ['02/11/2026 Kickoff', 2.5],
      ['03/11/2026 Build, build', 1.5],
      ['05/11/2026 Blip', 0.17],
    ]);
  });

  it('groups by description, ignoring case', () => {
    expect(lines('description')).toEqual([
      ['Kickoff', 2.5],
      ['Build', 1.5],
      ['Lütronic', 0.17],
    ]);
  });

  it('makes a single line spanning the dates', () => {
    expect(lines('single')).toEqual([
      ['Lütronic, 02/11/2026 – 05/11/2026', 4.17],
    ]);
  });

  it('sets the rate and project on every line', () => {
    const [item] = timeEntriesToItems(entries, {
      ...options,
      grouping: 'single',
    });
    expect(item).toMatchObject({ unitPriceCents: 8000, projectId: 7 });
  });
});
