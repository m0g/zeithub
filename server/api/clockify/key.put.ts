import { eq } from 'drizzle-orm';
import * as t from '../../db/schema';

// Checks the key against Clockify before saving it.
export default defineEventHandler(async event => {
  const userId = await requireUser(event);
  const { apiKey } = await readBodyAs(event, clockifyKeySchema);

  await fetchClockifyUser(apiKey);

  useDb()
    .update(t.users)
    .set({ clockifyApiKey: apiKey })
    .where(eq(t.users.id, userId))
    .run();

  return clockifyStatusFor(apiKey);
});
