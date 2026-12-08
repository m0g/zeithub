import { and, eq } from 'drizzle-orm';
import * as t from '../../db/schema';

// Imports a Clockify project and all of the user's time entries on it, into a
// new Zeithub project or an existing one. Importing again syncs it.
export default defineEventHandler(async event => {
  const userId = await requireUser(event);
  const body = await readBodyAs(event, clockifyImportSchema);
  assertReferencesOwned(userId, {
    clientId: body.clientId,
    projectIds: [body.projectId],
  });
  const apiKey = getClockifyApiKey(userId);
  const db = useDb();

  const clockifyProject = await fetchClockifyProject(
    apiKey,
    body.workspaceId,
    body.clockifyProjectId
  );
  const entries = await fetchProjectTimeEntries(
    apiKey,
    body.workspaceId,
    clockifyProject.id
  );

  const alreadyLinked = db
    .select(projectColumns)
    .from(t.projects)
    .where(
      and(
        eq(t.projects.userId, userId),
        eq(t.projects.clockifyProjectId, clockifyProject.id)
      )
    )
    .get();

  if (alreadyLinked && body.projectId && body.projectId !== alreadyLinked.id) {
    throw createError({
      statusCode: 409,
      statusMessage: `This Clockify project is already imported into "${alreadyLinked.name}"`,
    });
  }

  const link = {
    clockifyWorkspaceId: body.workspaceId,
    clockifyProjectId: clockifyProject.id,
    ...(body.clientId ? { clientId: body.clientId } : {}),
  };
  let projectId = alreadyLinked?.id ?? body.projectId;

  if (projectId) {
    const target = db
      .select(projectColumns)
      .from(t.projects)
      .where(and(eq(t.projects.userId, userId), eq(t.projects.id, projectId)))
      .get()!;
    if (
      target.clockifyProjectId &&
      target.clockifyProjectId !== clockifyProject.id
    ) {
      throw createError({
        statusCode: 409,
        statusMessage: `"${target.name}" is already linked to another Clockify project`,
      });
    }
    db.update(t.projects).set(link).where(eq(t.projects.id, projectId)).run();
  } else {
    const name = body.name ?? clockifyProject.name;
    try {
      projectId = db
        .insert(t.projects)
        .values({ ...link, name, slug: toSlug(name), userId })
        .returning({ id: t.projects.id })
        .get().id;
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw createError({
          statusCode: 409,
          statusMessage: `A project named "${name}" already exists: import into it, or pick another name`,
        });
      }
      throw error;
    }
  }

  const result = storeTimeEntries(userId, projectId, entries);
  const project = db
    .select(projectColumns)
    .from(t.projects)
    .where(eq(t.projects.id, projectId))
    .get()!;

  return { project, ...result };
});
