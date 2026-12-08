<template>
  <div>
    <h2 class="mb-4 text-2xl font-semibold">New invoice</h2>
    <p
      v-if="fromTime"
      class="mb-4 flex flex-wrap items-center gap-2 rounded bg-blue-50 p-3 text-sm text-blue-900"
    >
      <Icon name="fa6-solid:clock" />
      <span class="flex-1">
        From {{ fromTime.timeEntryIds.length }} time entries ({{
          formatDuration(fromTime.seconds)
        }}
        h) of
        <NuxtLink :to="`/projects/${fromTime.project.slug}`" class="link">
          {{ fromTime.project.name }}</NuxtLink
        >. They will be marked as invoiced.
      </span>
      <button type="button" class="btn-icon" @click="detach">
        <Icon name="fa6-solid:xmark" /> Start a blank invoice instead
      </button>
    </p>
    <InvoiceForm
      :key="fromTime ? 'time' : 'blank'"
      :default-number="store.nextNumber"
      :draft-key="fromTime ? undefined : 'zeithub:new-invoice-draft'"
      :prefill="fromTime ?? undefined"
      submit-label="Create invoice"
      :save="create"
    />
  </div>
</template>

<script setup lang="ts">
const route = useRoute();
const store = useInvoicesStore();
const timeInvoice = useTimeInvoiceStore();
await store.fetchInvoices();

// Only when coming from a project's time entries, so a stale selection never
// hijacks a plain "New invoice".
const fromTime = computed(() =>
  route.query.from === 'time' ? timeInvoice.draft : null
);

async function detach() {
  timeInvoice.clear();
  await navigateTo('/invoices/new', { replace: true });
}

async function create(input: InvoiceInput) {
  const draft = fromTime.value;
  const created = await store.createInvoice(
    draft ? { ...input, timeEntryIds: draft.timeEntryIds } : input
  );
  if (draft) timeInvoice.clear();
  await navigateTo(`/invoices/${created.invoice.id}`);
}
</script>
