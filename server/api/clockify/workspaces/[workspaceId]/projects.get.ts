import { and, eq, isNotNull } from 'drizzle-orm';
import * as t from '../../../../db/schema';

// The workspace's Clockify projects, with the Zeithub project each one was
// imported into.
export default defineEventHandler(async event => {
  const userId = await requireUser(event);
  const { workspaceId } = getParamsAs(event, clockifyWorkspaceParamSchema);
  const apiKey = getClockifyApiKey(userId);

  const projects = await fetchClockifyProjects(apiKey, workspaceId);

  const imported = new Map(
    useDb()
      .select({
        id: t.projects.id,
        slug: t.projects.slug,
        name: t.projects.name,
        clockifyProjectId: t.projects.clockifyProjectId,
      })
      .from(t.projects)
      .where(
        and(
          eq(t.projects.userId, userId),
          isNotNull(t.projects.clockifyProjectId)
        )
      )
      .all()
      .map(({ clockifyProjectId, ...project }) => [clockifyProjectId, project])
  );

  return projects.map((project): ClockifyProjectEntry => ({
    id: project.id,
    name: project.name,
    clientName: project.clientName || null,
    archived: project.archived,
    imported: imported.get(project.id) ?? null,
  }));
});
