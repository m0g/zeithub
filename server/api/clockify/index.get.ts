import { eq } from 'drizzle-orm';
import * as t from '../../db/schema';

// Whether the user connected Clockify, and their workspaces if so.
export default defineEventHandler(async event => {
  const userId = await requireUser(event);
  const row = useDb()
    .select({ key: t.users.clockifyApiKey })
    .from(t.users)
    .where(eq(t.users.id, userId))
    .get();

  return clockifyStatusFor(row?.key ?? null);
});
