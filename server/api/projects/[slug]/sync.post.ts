// Pulls the latest time entries of a project imported from Clockify.
export default defineEventHandler(async event => {
  const userId = await requireUser(event);
  const { slug } = getParamsAs(event, slugParamSchema);

  const project = findProject(userId, slug);
  if (!project) throw notFound('Project not found');
  if (!project.clockifyWorkspaceId || !project.clockifyProjectId) {
    throw createError({
      statusCode: 409,
      statusMessage: 'This project was not imported from Clockify',
    });
  }

  const apiKey = getClockifyApiKey(userId);
  const entries = await fetchProjectTimeEntries(
    apiKey,
    project.clockifyWorkspaceId,
    project.clockifyProjectId
  );
  return storeTimeEntries(userId, project.id, entries);
});
