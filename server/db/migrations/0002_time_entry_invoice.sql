ALTER TABLE `time_entries` ADD `invoice_id` integer REFERENCES invoices(id) ON DELETE set null;--> statement-breakpoint
CREATE INDEX `time_entries_invoice_id_idx` ON `time_entries` (`invoice_id`);