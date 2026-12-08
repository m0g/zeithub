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
      <div class="flex flex-wrap items-center gap-x-4 gap-y-2 p-4 text-sm">
        <p class="flex-1 text-gray-700">
          Total <strong>{{ formatDuration(totalSeconds) }}</strong> h, not
          invoiced {{ formatDuration(openSeconds) }} h, in
          {{ entries.length }} entries.
        </p>
        <label class="flex items-center gap-2">
          <input v-model="showInvoiced" type="checkbox" /> Show invoiced
        </label>
        <button type="button" class="link" @click="selectOpenBillable">
          Select all billable
        </button>
        <button
          v-if="selected.size"
          type="button"
          class="link"
          @click="selected.clear()"
        >
          Clear selection
        </button>
      </div>

      <p v-if="!months.length" class="px-4 pb-4 text-gray-600">
        Everything is invoiced.
      </p>
      <table v-else class="w-full text-sm">
        <tbody v-for="month in months" :key="month.key">
          <tr class="bg-gray-100">
            <th class="w-0 py-2 pl-4">
              <input
                type="checkbox"
                :aria-label="`Select ${month.label}`"
                :checked="month.state === 'all'"
                :indeterminate="month.state === 'some'"
                :disabled="!month.selectable.length"
                @change="toggleMonth(month.selectable, month.state !== 'all')"
              />
            </th>
            <th class="px-4 py-2 text-left" colspan="3">{{ month.label }}</th>
            <th class="px-4 py-2 text-right tabular-nums">
              {{ formatDuration(month.seconds) }}
            </th>
          </tr>
          <tr
            v-for="entry in month.entries"
            :key="entry.id"
            class="border-t"
            :class="{
              'bg-blue-50': selected.has(entry.id),
              'text-gray-500': entry.invoiceId,
            }"
          >
            <td class="py-1 pl-4">
              <input
                type="checkbox"
                :aria-label="`Select ${entry.description || 'entry'}`"
                :checked="selected.has(entry.id)"
                :disabled="!!entry.invoiceId"
                @change="toggle(entry.id)"
              />
            </td>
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
              <NuxtLink
                v-if="entry.invoiceId"
                :to="`/invoices/${entry.invoiceId}`"
                class="ml-1 rounded bg-green-100 px-1 text-xs text-green-800 hover:underline"
              >
                invoice
                {{
                  entry.invoiceNumber
                    ? formatInvoiceNumber(entry.invoiceNumber)
                    : ''
                }}
              </NuxtLink>
            </td>
            <td class="px-4 py-1 text-right tabular-nums">
              {{ formatDuration(entry.durationSeconds) }}
            </td>
          </tr>
        </tbody>
      </table>

      <form
        v-if="selected.size"
        class="sticky bottom-0 flex flex-wrap items-end gap-4 border-t bg-gray-50 p-4"
        @submit.prevent="createInvoice"
      >
        <p class="w-full text-sm sm:w-auto sm:flex-1">
          <strong>{{ selected.size }}</strong> entries selected,
          <strong>{{ formatDuration(selectedSeconds) }}</strong> h ({{
            toHours(selectedSeconds)
          }}
          h)
          <template v-if="items.length">
            → {{ items.length }} invoice line{{ items.length > 1 ? 's' : '' }}
          </template>
        </p>
        <div>
          <label class="label" for="time-rate">Hourly rate</label>
          <input
            id="time-rate"
            v-model.number="hourlyRate"
            type="number"
            min="0"
            step="0.01"
            class="input w-28"
          />
        </div>
        <div>
          <label class="label" for="time-grouping">Invoice lines</label>
          <select id="time-grouping" v-model="grouping" class="select">
            <option
              v-for="option in timeGroupings"
              :key="option.value"
              :value="option.value"
            >
              {{ option.label }}
            </option>
          </select>
        </div>
        <button type="submit" class="btn-primary" :disabled="!items.length">
          <Icon name="fa6-solid:file-invoice" /> Create invoice
        </button>
      </form>
    </template>
  </AppCard>
</template>

<script setup lang="ts">
import { DateTime } from 'luxon';

const props = defineProps<{ project: Project }>();
const store = useProjectsStore();
const timeInvoice = useTimeInvoiceStore();

const entries = ref(await store.fetchTimeEntries(props.project.slug));
const syncing = ref(false);
const errors = ref<string[]>([]);
const message = ref('');
const showInvoiced = ref(false);
const selected = reactive(new Set<number>());

const sum = (list: TimeEntry[]) =>
  list.reduce((total, entry) => total + entry.durationSeconds, 0);

const totalSeconds = computed(() => sum(entries.value));
const openSeconds = computed(() =>
  sum(entries.value.filter(entry => !entry.invoiceId))
);
const selectedEntries = computed(() =>
  entries.value.filter(entry => selected.has(entry.id))
);
const selectedSeconds = computed(() => sum(selectedEntries.value));

// Entries are newest first; group them by local month.
const months = computed(() => {
  const groups = new Map<string, TimeEntryListEntry[]>();
  for (const entry of entries.value) {
    if (entry.invoiceId && !showInvoiced.value) continue;
    const key = DateTime.fromISO(entry.start).toFormat('yyyy-MM');
    groups.set(key, [...(groups.get(key) ?? []), entry]);
  }
  return [...groups].map(([key, list]) => {
    const selectable = list
      .filter(entry => !entry.invoiceId)
      .map(entry => entry.id);
    const count = selectable.filter(id => selected.has(id)).length;
    return {
      key,
      label: DateTime.fromFormat(key, 'yyyy-MM').toFormat('LLLL yyyy'),
      seconds: sum(list),
      entries: list,
      selectable,
      state: !count
        ? 'none'
        : count === selectable.length
          ? 'all'
          : ('some' as 'none' | 'some' | 'all'),
    };
  });
});

function toggle(id: number) {
  if (selected.has(id)) selected.delete(id);
  else selected.add(id);
}

function toggleMonth(ids: number[], on: boolean) {
  for (const id of ids) {
    if (on) selected.add(id);
    else selected.delete(id);
  }
}

function selectOpenBillable() {
  for (const entry of entries.value) {
    if (entry.billable && !entry.invoiceId) selected.add(entry.id);
  }
}

// Invoice settings, remembered per project.

const settingsKey = `zeithub:time-invoice:${props.project.id}`;
const saved = (() => {
  try {
    return JSON.parse(localStorage.getItem(settingsKey) ?? '{}');
  } catch {
    return {};
  }
})();
const hourlyRate = ref<number | ''>(saved.hourlyRate ?? '');
const grouping = ref<TimeGrouping>(saved.grouping ?? 'entry');
watch([hourlyRate, grouping], ([rate, group]) =>
  localStorage.setItem(
    settingsKey,
    JSON.stringify({ hourlyRate: rate, grouping: group })
  )
);

const items = computed(() =>
  timeEntriesToItems(selectedEntries.value, {
    grouping: grouping.value,
    hourlyRateCents: toCents(hourlyRate.value),
    projectId: props.project.id,
    projectName: props.project.name,
  })
);

async function createInvoice() {
  const list = selectedEntries.value;
  const months = [
    ...new Set(
      list
        .map(entry => DateTime.fromISO(entry.start).toFormat('MM/yyyy'))
        .reverse()
    ),
  ];
  timeInvoice.start({
    project: {
      id: props.project.id,
      slug: props.project.slug,
      name: props.project.name,
    },
    clientId: props.project.clientId,
    name: `${props.project.name} ${
      months.length > 1 ? `${months[0]} – ${months.at(-1)}` : months[0]
    }`,
    timeEntryIds: list.map(entry => entry.id),
    seconds: selectedSeconds.value,
    items: items.value,
  });
  await navigateTo('/invoices/new?from=time');
}

async function sync() {
  syncing.value = true;
  errors.value = [];
  message.value = '';
  try {
    const result = await store.syncProject(props.project.slug);
    entries.value = await store.fetchTimeEntries(props.project.slug);
    const ids = new Set(entries.value.map(entry => entry.id));
    for (const id of selected) if (!ids.has(id)) selected.delete(id);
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
