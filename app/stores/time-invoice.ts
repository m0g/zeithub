// Hands selected time entries from a project page to the new invoice form.
// Kept in sessionStorage so a reload of the form doesn't lose the link to the
// entries.
export interface TimeInvoiceDraft {
  project: { id: number; slug: string; name: string };
  clientId: number | null;
  name: string;
  timeEntryIds: number[];
  seconds: number;
  items: InvoiceItemInput[];
}

const KEY = 'zeithub:time-invoice';

export const useTimeInvoiceStore = defineStore('time-invoice', () => {
  const draft = ref<TimeInvoiceDraft | null>(load());

  function load(): TimeInvoiceDraft | null {
    try {
      return JSON.parse(sessionStorage.getItem(KEY) ?? 'null');
    } catch {
      return null;
    }
  }

  function start(value: TimeInvoiceDraft) {
    draft.value = value;
    sessionStorage.setItem(KEY, JSON.stringify(value));
  }

  function clear() {
    draft.value = null;
    sessionStorage.removeItem(KEY);
  }

  return { draft, start, clear };
});
