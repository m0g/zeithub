import { and, desc, eq } from 'drizzle-orm';
import * as t from '../../../db/schema';

// Newest first, with the number of the invoice each entry was billed on.
export default defineEventHandler(async event => {
  const userId = await requireUser(event);
  const { slug } = getParamsAs(event, slugParamSchema);

  const project = findProject(userId, slug);
  if (!project) throw notFound('Project not found');

  return useDb()
    .select({ ...timeEntryColumns, invoiceNumber: t.invoices.number })
    .from(t.timeEntries)
    .leftJoin(t.invoices, eq(t.invoices.id, t.timeEntries.invoiceId))
    .where(
      and(
        eq(t.timeEntries.userId, userId),
        eq(t.timeEntries.projectId, project.id)
      )
    )
    .orderBy(desc(t.timeEntries.start))
    .all();
});
