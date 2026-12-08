// Types for API payloads, shared by the server and the app.
import type { InferSelectModel } from 'drizzle-orm';
import type * as schema from '../../server/db/schema';

export type Currency = InferSelectModel<typeof schema.currencies>;
export type BankAccount = Omit<
  InferSelectModel<typeof schema.bankAccounts>,
  'userId'
>;
export type Address = Omit<
  InferSelectModel<typeof schema.addresses>,
  'userId' | 'clientId'
>;
export type AddressFields = Pick<
  Address,
  'extra' | 'street' | 'city' | 'postcode' | 'country'
>;
export type Project = Omit<InferSelectModel<typeof schema.projects>, 'userId'>;
export type TimeEntry = Omit<
  InferSelectModel<typeof schema.timeEntries>,
  'userId'
>;
export interface TimeEntryListEntry extends TimeEntry {
  invoiceNumber: number | null;
}
export type Item = Omit<InferSelectModel<typeof schema.items>, 'userId'>;
export type Invoice = Omit<InferSelectModel<typeof schema.invoices>, 'userId'>;

export type Me = Omit<
  InferSelectModel<typeof schema.users>,
  'password' | 'admin' | 'createdAt' | 'clockifyApiKey'
>;

export interface ClockifyStatus {
  connected: boolean;
  // Set when connected and Clockify answered.
  account: { name: string; email: string } | null;
  workspaces: { id: string; name: string }[];
  activeWorkspaceId: string | null;
  // Set when connected but Clockify refused or failed.
  error: string | null;
}

export interface ClockifyProjectEntry {
  id: string;
  name: string;
  clientName: string | null;
  archived: boolean;
  // The Zeithub project it was imported into, if any.
  imported: { id: number; slug: string; name: string } | null;
}

export interface ClockifyImportResult {
  project: Project;
  count: number;
  removed: number;
}

export interface ClientInfo {
  id: number;
  name: string;
  taxNumber: string | null;
  vatNumber: string | null;
  address: AddressFields | null;
}

// Everything needed to render an invoice, on screen or as a PDF.
export interface InvoiceDocumentData {
  invoice: Invoice;
  items: Pick<Item, 'id' | 'title' | 'qty' | 'unitPriceCents' | 'projectId'>[];
  currency: Currency;
  client: ClientInfo | null;
  issuer: Pick<
    Me,
    | 'firstName'
    | 'lastName'
    | 'email'
    | 'tel'
    | 'website'
    | 'taxNumber'
    | 'vatNumber'
  >;
  userAddress: AddressFields | null;
  bankAccount: Pick<BankAccount, 'name' | 'owner' | 'iban' | 'bic'> | null;
}

export interface InvoiceListEntry {
  id: number;
  number: number;
  name: string;
  date: string;
  dueDate: string;
  currency: Currency;
  client: { id: number; name: string } | null;
  totals: {
    netCents: number;
    discountCents: number;
    taxCents: number;
    totalCents: number;
  };
}
