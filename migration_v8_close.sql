-- Month-end close: one row per month with the manual checklist ticks and the open or closed status.
-- Run once in the Supabase SQL Editor. Safe to run again.
create table if not exists month_close (
  id serial primary key,
  year integer not null,
  month integer not null check (month between 1 and 12),
  status text not null default 'open' check (status in ('open', 'closed')),
  ticks jsonb not null default '{}'::jsonb,
  notes text,
  closed_at timestamptz,
  closed_by text,
  reopened_at timestamptz,
  unique (year, month)
);
alter table month_close enable row level security;
select count(*) as rows from month_close;
