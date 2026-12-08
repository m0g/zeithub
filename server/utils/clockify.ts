import { and, eq, notInArray, sql } from 'drizzle-orm';
import * as t from '../db/schema';

// Minimal Clockify REST client (https://docs.clockify.me). Works with the free
// plan: it only reads the API key owner's own data.

// Overridable so tests can point at a fake server.
const baseUrl = () =>
  (process.env.CLOCKIFY_API_URL || 'https://api.clockify.me/api/v1').replace(
    /\/$/,
    ''
  );

const PAGE_SIZE = 1000;

export interface ClockifyUser {
  id: string;
  name: string;
  email: string;
  activeWorkspace: string;
}

export interface ClockifyWorkspace {
  id: string;
  name: string;
}

export interface ClockifyProject {
  id: string;
  name: string;
  clientId: string | null;
  clientName: string | null;
  archived: boolean;
}

export interface ClockifyTimeEntry {
  id: string;
  description: string | null;
  projectId: string | null;
  billable: boolean;
  timeInterval: { start: string; end: string | null };
}

// Clockify errors must not surface as 401/403: the app treats a 401 as "your
// Zeithub session expired" and signs the user out.
async function clockifyFetch<T>(
  apiKey: string,
  path: string,
  query?: Record<string, string | number | boolean>
): Promise<T> {
  try {
    // External URL: skip Nitro's typed-route inference.
    return (await $fetch<unknown>(`${baseUrl()}${path}`, {
      headers: { 'X-Api-Key': apiKey },
      query,
      timeout: 30_000,
    })) as T;
  } catch (error) {
    const status = (error as { statusCode?: number }).statusCode;
    if (status === 401 || status === 403) {
      throw createError({
        statusCode: 400,
        statusMessage: 'Clockify rejected the API key',
        data: {
          issues: [
            { path: 'apiKey', message: 'Clockify rejected the API key' },
          ],
        },
      });
    }
    if (status === 404) throw notFound('Not found in Clockify');
    throw createError({
      statusCode: 502,
      statusMessage: 'Could not reach Clockify, please try again',
    });
  }
}

export function fetchClockifyUser(apiKey: string) {
  return clockifyFetch<ClockifyUser>(apiKey, '/user');
}

export function fetchClockifyWorkspaces(apiKey: string) {
  return clockifyFetch<ClockifyWorkspace[]>(apiKey, '/workspaces');
}

export async function fetchClockifyProjects(
  apiKey: string,
  workspaceId: string
) {
  const projects: ClockifyProject[] = [];
  for (let page = 1; ; page++) {
    const batch = await clockifyFetch<ClockifyProject[]>(
      apiKey,
      `/workspaces/${encodeURIComponent(workspaceId)}/projects`,
      { page, 'page-size': PAGE_SIZE, 'sort-column': 'NAME' }
    );
    projects.push(...batch);
    if (batch.length < PAGE_SIZE) return projects;
  }
}

export async function fetchClockifyProject(
  apiKey: string,
  workspaceId: string,
  projectId: string
) {
  return clockifyFetch<ClockifyProject>(
    apiKey,
    `/workspaces/${encodeURIComponent(workspaceId)}/projects/${encodeURIComponent(projectId)}`
  );
}

// All of the user's time entries on a project, oldest pages first.
export async function fetchClockifyTimeEntries(
  apiKey: string,
  workspaceId: string,
  clockifyUserId: string,
  projectId: string
) {
  const entries: ClockifyTimeEntry[] = [];
  for (let page = 1; ; page++) {
    const batch = await clockifyFetch<ClockifyTimeEntry[]>(
      apiKey,
      `/workspaces/${encodeURIComponent(workspaceId)}/user/${encodeURIComponent(clockifyUserId)}/time-entries`,
      { project: projectId, page, 'page-size': PAGE_SIZE }
    );
    entries.push(...batch);
    if (batch.length < PAGE_SIZE) return entries;
  }
}

export function getClockifyApiKey(userId: number) {
  const row = useDb()
    .select({ key: t.users.clockifyApiKey })
    .from(t.users)
    .where(eq(t.users.id, userId))
    .get();

  if (!row?.key) {
    throw createError({
      statusCode: 409,
      statusMessage: 'Connect your Clockify account first',
    });
  }
  return row.key;
}

// Replaces the project's time entries with the ones from Clockify: new ones
// are added, edited ones updated, and ones deleted in Clockify removed.
// Running timers (no end yet) are skipped until they are stopped.
export function storeTimeEntries(
  userId: number,
  projectId: number,
  entries: ClockifyTimeEntry[]
) {
  const rows = entries
    .filter(entry => entry.timeInterval.end)
    .map(entry => {
      const start = entry.timeInterval.start;
      const end = entry.timeInterval.end!;
      return {
        userId,
        projectId,
        clockifyId: entry.id,
        description: entry.description?.trim() ?? '',
        start,
        end,
        durationSeconds: Math.max(
          0,
          Math.round((Date.parse(end) - Date.parse(start)) / 1000)
        ),
        billable: entry.billable ?? true,
      };
    });

  const db = useDb();
  return db.transaction(tx => {
    const ids = rows.map(row => row.clockifyId);
    const removed = tx
      .delete(t.timeEntries)
      .where(
        and(
          eq(t.timeEntries.userId, userId),
          eq(t.timeEntries.projectId, projectId),
          ids.length ? notInArray(t.timeEntries.clockifyId, ids) : undefined
        )
      )
      .run().changes;

    // Upsert so the invoice an entry was billed on survives a sync. An entry
    // moved to another project in Clockify moves here too. SQLite caps bound
    // parameters, so insert in chunks.
    for (let i = 0; i < rows.length; i += 500) {
      tx.insert(t.timeEntries)
        .values(rows.slice(i, i + 500))
        .onConflictDoUpdate({
          target: [t.timeEntries.userId, t.timeEntries.clockifyId],
          set: {
            projectId: sql`excluded.project_id`,
            description: sql`excluded.description`,
            start: sql`excluded.start`,
            end: sql`excluded.end`,
            durationSeconds: sql`excluded.duration_seconds`,
            billable: sql`excluded.billable`,
          },
        })
        .run();
    }

    return { count: rows.length, removed };
  });
}

// Fetches the project's entries from Clockify (before touching the database,
// so a network failure leaves nothing half-imported) and stores them.
export async function fetchProjectTimeEntries(
  apiKey: string,
  workspaceId: string,
  clockifyProjectId: string
) {
  const user = await fetchClockifyUser(apiKey);
  return fetchClockifyTimeEntries(
    apiKey,
    workspaceId,
    user.id,
    clockifyProjectId
  );
}

export async function clockifyStatusFor(
  apiKey: string | null
): Promise<ClockifyStatus> {
  const empty = {
    account: null,
    workspaces: [],
    activeWorkspaceId: null,
    error: null,
  };
  if (!apiKey) return { connected: false, ...empty };
  try {
    const [user, workspaces] = await Promise.all([
      fetchClockifyUser(apiKey),
      fetchClockifyWorkspaces(apiKey),
    ]);
    return {
      connected: true,
      account: { name: user.name, email: user.email },
      workspaces: workspaces.map(({ id, name }) => ({ id, name })),
      activeWorkspaceId: user.activeWorkspace,
      error: null,
    };
  } catch (error) {
    return {
      connected: true,
      ...empty,
      error:
        (error as { statusMessage?: string }).statusMessage ??
        'Could not reach Clockify',
    };
  }
}
