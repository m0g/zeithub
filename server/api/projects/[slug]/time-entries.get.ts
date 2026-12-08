import { and, desc, eq } from 'drizzle-orm';
import * as t from '../../../db/schema';

// Newest first.
export default defineEventHandler(async event => {
  const userId = await requireUser(event);
  const { slug } = getParamsAs(event, slugParamSchema);

  const project = findProject(userId, slug);
  if (!project) throw notFound('Project not found');

  return useDb()
    .select(timeEntryColumns)
    .from(t.timeEntries)
    .where(
      and(
        eq(t.timeEntries.userId, userId),
        eq(t.timeEntries.projectId, project.id)
      )
    )
    .orderBy(desc(t.timeEntries.start))
    .all();
});
