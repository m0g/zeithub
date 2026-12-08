import { eq } from 'drizzle-orm';
import * as t from '../../db/schema';

// Imported projects and time entries are kept.
export default defineEventHandler(async event => {
  const userId = await requireUser(event);

  useDb()
    .update(t.users)
    .set({ clockifyApiKey: null })
    .where(eq(t.users.id, userId))
    .run();

  return sendNoContent(event);
});
