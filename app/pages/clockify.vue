<template>
  <div>
    <AppCard title="Clockify" class="max-w-xl">
      <template v-if="status.connected && status.account" #actions>
        <button type="button" class="btn-danger bg-white" @click="disconnect">
          <Icon name="fa6-solid:link-slash" /> Disconnect
        </button>
      </template>

      <p v-if="status.connected && status.account" class="text-gray-700">
        Connected as <strong>{{ status.account.name }}</strong> ({{
          status.account.email
        }}).
      </p>

      <form v-else class="space-y-4" @submit.prevent="connect">
        <FormErrors :errors="keyErrors" />
        <p
          v-if="status.error"
          class="rounded bg-yellow-50 p-3 text-sm text-yellow-800"
        >
          {{ status.error }}. Enter a new API key to reconnect.
        </p>
        <p class="text-sm text-gray-700">
          Import your projects and their tracked time from Clockify. Generate an
          API key in Clockify under <em>Profile settings → API</em> (it works
          with the free plan) and paste it here. It is stored on the Zeithub
          server and only used to read your time entries.
        </p>
        <div>
          <label class="label" for="clockify-key">API key</label>
          <input
            id="clockify-key"
            v-model="apiKey"
            type="password"
            autocomplete="off"
            class="input w-full"
          />
        </div>
        <button type="submit" class="btn-primary" :disabled="connecting">
          <Icon name="fa6-solid:link" /> Connect
        </button>
      </form>
    </AppCard>

    <AppCard
      v-if="status.connected && status.account"
      title="Import a project"
      :padded="false"
    >
      <div class="flex flex-wrap items-end gap-4 p-4">
        <div v-if="status.workspaces.length > 1">
          <label class="label" for="clockify-workspace">Workspace</label>
          <select id="clockify-workspace" v-model="workspaceId" class="select">
            <option
              v-for="workspace in status.workspaces"
              :key="workspace.id"
              :value="workspace.id"
            >
              {{ workspace.name }}
            </option>
          </select>
        </div>
        <div class="flex-1">
          <label class="label" for="clockify-search">Search</label>
          <input
            id="clockify-search"
            v-model="search"
            type="search"
            class="input w-full"
            placeholder="Project or client name"
          />
        </div>
        <label class="flex items-center gap-2 pb-2 text-sm">
          <input v-model="showArchived" type="checkbox" /> Show archived
        </label>
      </div>

      <div v-if="listErrors.length || result" class="px-4">
        <FormErrors :errors="listErrors" />
        <p
          v-if="result"
          class="mb-4 rounded bg-green-50 p-3 text-sm text-green-800"
        >
          Imported {{ result.count }} time entries into
          <NuxtLink :to="`/projects/${result.project.slug}`" class="link">
            {{ result.project.name }}</NuxtLink
          ><template v-if="result.removed">
            ({{ result.removed }} removed)</template
          >.
        </p>
      </div>

      <p v-if="loading" class="p-4 text-gray-600">Loading projects…</p>
      <p v-else-if="!visibleProjects.length" class="p-4 text-gray-600">
        No projects found.
      </p>
      <ul v-else class="divide-y border-t">
        <li v-for="project in visibleProjects" :key="project.id" class="p-4">
          <div class="flex flex-wrap items-center gap-2">
            <div class="flex-1">
              <p class="font-semibold">
                {{ project.name }}
                <span
                  v-if="project.archived"
                  class="ml-1 rounded bg-gray-200 px-1 text-xs font-normal text-gray-600"
                >
                  archived
                </span>
              </p>
              <p class="text-sm text-gray-600">
                {{ project.clientName || 'No client' }}
                <template v-if="project.imported">
                  · imported into
                  <NuxtLink
                    :to="`/projects/${project.imported.slug}`"
                    class="link"
                  >
                    {{ project.imported.name }}
                  </NuxtLink>
                </template>
              </p>
            </div>
            <button
              v-if="project.imported"
              type="button"
              class="btn"
              :disabled="busyId === project.id"
              @click="sync(project)"
            >
              <Icon
                name="fa6-solid:arrows-rotate"
                :class="{ 'animate-spin': busyId === project.id }"
              />
              Sync
            </button>
            <button
              v-else-if="openId !== project.id"
              type="button"
              class="btn"
              @click="open(project)"
            >
              <Icon name="fa6-solid:file-import" /> Import…
            </button>
          </div>

          <form
            v-if="openId === project.id"
            class="mt-4 grid gap-4 rounded bg-gray-50 p-4 sm:grid-cols-2"
            @submit.prevent="submit(project)"
          >
            <div>
              <label class="label" :for="`target-${project.id}`">
                Import into
              </label>
              <select
                :id="`target-${project.id}`"
                v-model="form.projectId"
                class="select w-full"
                @change="targetChanged"
              >
                <option :value="null">A new project</option>
                <option
                  v-for="target in linkableProjects"
                  :key="target.id"
                  :value="target.id"
                >
                  {{ target.name }}
                </option>
              </select>
            </div>
            <div v-if="form.projectId === null">
              <label class="label" :for="`name-${project.id}`">Name</label>
              <input
                :id="`name-${project.id}`"
                v-model="form.name"
                type="text"
                class="input w-full"
              />
            </div>
            <div>
              <label class="label" :for="`client-${project.id}`">Client</label>
              <select
                :id="`client-${project.id}`"
                v-model="form.clientId"
                class="select w-full"
              >
                <option :value="null">No client</option>
                <option
                  v-for="client in clientsStore.clients"
                  :key="client.id"
                  :value="client.id"
                >
                  {{ client.name }}
                </option>
              </select>
            </div>
            <div class="flex items-end gap-2 sm:col-span-2">
              <button
                type="submit"
                class="btn-primary"
                :disabled="busyId === project.id"
              >
                <Icon
                  :name="
                    busyId === project.id
                      ? 'fa6-solid:spinner'
                      : 'fa6-solid:file-import'
                  "
                  :class="{ 'animate-spin': busyId === project.id }"
                />
                Import time entries
              </button>
              <button type="button" class="btn" @click="openId = null">
                Cancel
              </button>
            </div>
          </form>
        </li>
      </ul>
    </AppCard>
  </div>
</template>

<script setup lang="ts">
const store = useClockifyStore();
const projectsStore = useProjectsStore();
const clientsStore = useClientsStore();

await Promise.all([
  store.fetchStatus(),
  projectsStore.fetchProjects(),
  clientsStore.fetchClients(),
]);
const status = computed(() => store.status!);

// Connection

const apiKey = ref('');
const keyErrors = ref<string[]>([]);
const connecting = ref(false);

async function connect() {
  keyErrors.value = validationMessages(clockifyKeySchema, {
    apiKey: apiKey.value,
  });
  if (keyErrors.value.length) return;
  connecting.value = true;
  try {
    await store.connect(apiKey.value);
    apiKey.value = '';
  } catch (error) {
    keyErrors.value = errorMessages(error);
  } finally {
    connecting.value = false;
  }
}

async function disconnect() {
  if (
    !window.confirm(
      'Disconnect Clockify? Imported projects and time entries are kept.'
    )
  ) {
    return;
  }
  await store.disconnect();
}

// Projects

const workspaceId = ref(
  status.value.activeWorkspaceId ?? status.value.workspaces[0]?.id ?? null
);
const projects = ref<ClockifyProjectEntry[]>([]);
const loading = ref(false);
const listErrors = ref<string[]>([]);
const search = ref('');
const showArchived = ref(false);

async function loadProjects() {
  projects.value = [];
  if (!workspaceId.value || !status.value.account) return;
  loading.value = true;
  listErrors.value = [];
  try {
    projects.value = await store.fetchProjects(workspaceId.value);
  } catch (error) {
    listErrors.value = errorMessages(error);
  } finally {
    loading.value = false;
  }
}

watch(() => [workspaceId.value, status.value.account] as const, loadProjects, {
  immediate: true,
});
watch(
  () => status.value.activeWorkspaceId,
  id => {
    if (id && !workspaceId.value) workspaceId.value = id;
  }
);

const normalize = (value: string | null | undefined) =>
  (value ?? '').trim().toLocaleLowerCase();

const visibleProjects = computed(() => {
  const query = normalize(search.value);
  return projects.value.filter(
    project =>
      (showArchived.value || !project.archived || project.imported) &&
      (!query ||
        normalize(project.name).includes(query) ||
        normalize(project.clientName).includes(query))
  );
});

// Zeithub projects not linked to Clockify yet.
const linkableProjects = computed(() =>
  projectsStore.projects.filter(project => !project.clockifyProjectId)
);

// Import

const openId = ref<string | null>(null);
const busyId = ref<string | null>(null);
const result = ref<ClockifyImportResult | null>(null);
const form = reactive({
  projectId: null as number | null,
  name: '',
  clientId: null as number | null,
});

function matchingClientId(name: string | null) {
  return (
    clientsStore.clients.find(
      client => name && normalize(client.name) === normalize(name)
    )?.id ?? null
  );
}

// Prefill with a Zeithub project and client of the same name, if any.
function open(project: ClockifyProjectEntry) {
  const sameName = linkableProjects.value.find(
    target => normalize(target.name) === normalize(project.name)
  );
  form.projectId = sameName?.id ?? null;
  form.name = project.name;
  form.clientId = sameName?.clientId ?? matchingClientId(project.clientName);
  openId.value = project.id;
  result.value = null;
  listErrors.value = [];
}

function targetChanged() {
  const target = linkableProjects.value.find(p => p.id === form.projectId);
  if (target?.clientId) form.clientId = target.clientId;
}

async function runImport(project: ClockifyProjectEntry, input: object) {
  busyId.value = project.id;
  listErrors.value = [];
  result.value = null;
  try {
    result.value = await store.importProject({
      workspaceId: workspaceId.value!,
      clockifyProjectId: project.id,
      ...input,
    });
    project.imported = {
      id: result.value.project.id,
      slug: result.value.project.slug,
      name: result.value.project.name,
    };
    openId.value = null;
  } catch (error) {
    listErrors.value = errorMessages(error);
  } finally {
    busyId.value = null;
  }
}

function submit(project: ClockifyProjectEntry) {
  const input = {
    projectId: form.projectId,
    name: form.projectId === null ? form.name : null,
    clientId: form.clientId,
  };
  const errors = validationMessages(clockifyImportSchema, {
    workspaceId: workspaceId.value,
    clockifyProjectId: project.id,
    ...input,
  });
  if (errors.length) {
    listErrors.value = errors;
    return;
  }
  return runImport(project, input);
}

function sync(project: ClockifyProjectEntry) {
  return runImport(project, {});
}
</script>
