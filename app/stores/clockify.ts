export const useClockifyStore = defineStore('clockify', () => {
  const status = ref<ClockifyStatus | null>(null);

  async function fetchStatus() {
    status.value = await $fetch<ClockifyStatus>('/api/clockify');
    return status.value;
  }

  async function connect(apiKey: string) {
    status.value = await $fetch<ClockifyStatus>('/api/clockify/key', {
      method: 'PUT',
      body: { apiKey },
    });
    return status.value;
  }

  async function disconnect() {
    await $fetch('/api/clockify/key', { method: 'DELETE' });
    await fetchStatus();
  }

  function fetchProjects(workspaceId: string) {
    return $fetch<ClockifyProjectEntry[]>(
      `/api/clockify/workspaces/${encodeURIComponent(workspaceId)}/projects`
    );
  }

  async function importProject(input: ClockifyImportInput) {
    const result = await $fetch<ClockifyImportResult>('/api/clockify/import', {
      method: 'POST',
      body: input,
    });
    await useProjectsStore().fetchProjects();
    return result;
  }

  return {
    status,
    fetchStatus,
    connect,
    disconnect,
    fetchProjects,
    importProject,
  };
});
