-- Keeps a copy of every deleted entry for 30 days, so Ledger > Recently deleted can restore it.
-- Run once in the Supabase SQL Editor. Safe to run again.
create table if not exists deleted_entries (
  id serial primary key,
  kind text not null check (kind in ('expense', 'transfer')),
  original_id integer,
  snapshot jsonb not null,
  deleted_by bigint,
  deleted_at timestamptz not null default now()
);
alter table deleted_entries enable row level security;
create index if not exists deleted_entries_deleted_at on deleted_entries (deleted_at);
select count(*) as copies from deleted_entries;
