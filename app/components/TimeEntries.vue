<template>
  <AppCard title="Time tracking" :padded="false">
    <template #actions>
      <button
        v-if="project.clockifyProjectId"
        type="button"
        class="btn bg-white"
        :disabled="syncing"
        @click="sync"
      >
        <Icon
          name="fa6-solid:arrows-rotate"
          :class="{ 'animate-spin': syncing }"
        />
        Sync from Clockify
      </button>
    </template>

    <div v-if="errors.length || message" class="p-4">
      <FormErrors :errors="errors" />
      <p v-if="message" class="rounded bg-green-50 p-3 text-sm text-green-800">
        {{ message }}
      </p>
    </div>

    <p v-if="!entries.length" class="p-4 text-gray-600">
      No time tracked yet.
      <NuxtLink v-if="!project.clockifyProjectId" to="/clockify" class="link">
        Import from Clockify
      </NuxtLink>
    </p>

    <template v-else>
      <p class="px-4 pb-2 text-sm text-gray-700">
        Total <strong>{{ formatDuration(totalSeconds) }}</strong> h ({{
          toHours(totalSeconds)
        }}
        h), billable {{ formatDuration(billableSeconds) }} h, in
        {{ entries.length }} entries.
      </p>
      <table class="w-full text-sm">
        <tbody v-for="month in months" :key="month.key">
          <tr class="bg-gray-100">
            <th class="px-4 py-2 text-left" colspan="3">{{ month.label }}</th>
            <th class="px-4 py-2 text-right tabular-nums">
              {{ formatDuration(month.seconds) }}
            </th>
          </tr>
          <tr v-for="entry in month.entries" :key="entry.id" class="border-t">
            <td class="px-4 py-1 whitespace-nowrap">
              {{ formatDate(entry.start, 'EEE dd/MM') }}
            </td>
            <td class="px-4 py-1 whitespace-nowrap text-gray-600 tabular-nums">
              {{ formatDate(entry.start, 'HH:mm') }}–{{
                formatDate(entry.end, 'HH:mm')
              }}
            </td>
            <td class="w-full px-4 py-1">
              {{ entry.description || '—' }}
              <span
                v-if="!entry.billable"
                class="ml-1 rounded bg-gray-200 px-1 text-xs text-gray-600"
              >
                non-billable
              </span>
            </td>
            <td class="px-4 py-1 text-right tabular-nums">
              {{ formatDuration(entry.durationSeconds) }}
            </td>
          </tr>
        </tbody>
      </table>
    </template>
  </AppCard>
</template>

<script setup lang="ts">
import { DateTime } from 'luxon';

const props = defineProps<{ project: Project }>();
const store = useProjectsStore();

const entries = ref(await store.fetchTimeEntries(props.project.slug));
const syncing = ref(false);
const errors = ref<string[]>([]);
const message = ref('');

const sum = (list: TimeEntry[]) =>
  list.reduce((total, entry) => total + entry.durationSeconds, 0);

const totalSeconds = computed(() => sum(entries.value));
const billableSeconds = computed(() =>
  sum(entries.value.filter(entry => entry.billable))
);

// Entries are newest first; group them by local month.
const months = computed(() => {
  const groups = new Map<string, TimeEntry[]>();
  for (const entry of entries.value) {
    const key = DateTime.fromISO(entry.start).toFormat('yyyy-MM');
    groups.set(key, [...(groups.get(key) ?? []), entry]);
  }
  return [...groups].map(([key, list]) => ({
    key,
    label: DateTime.fromFormat(key, 'yyyy-MM').toFormat('LLLL yyyy'),
    seconds: sum(list),
    entries: list,
  }));
});

async function sync() {
  syncing.value = true;
  errors.value = [];
  message.value = '';
  try {
    const result = await store.syncProject(props.project.slug);
    entries.value = await store.fetchTimeEntries(props.project.slug);
    message.value = `Synced ${result.count} entries${
      result.removed ? `, removed ${result.removed}` : ''
    }.`;
  } catch (error) {
    errors.value = errorMessages(error);
  } finally {
    syncing.value = false;
  }
}
</script>
