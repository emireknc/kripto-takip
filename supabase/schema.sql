-- The shared live record. Run once in the SQL editor of the Supabase project.

create table public.estimates (
  id text primary key,
  due bigint not null,
  done boolean not null default false,
  data jsonb not null,
  created_at timestamptz not null default now()
);
create index estimates_due on public.estimates (due desc);

-- One row: the last four-hour slot that was calculated, so extra calls cost nothing.
create table public.runs (id int primary key check (id = 1), slot bigint not null);
insert into public.runs values (1, 0);

-- Row level security without policies: only the server's secret key gets in.
alter table public.estimates enable row level security;
alter table public.runs enable row level security;
revoke all on public.estimates, public.runs from anon, authenticated;
grant select, insert, update, delete on public.estimates to service_role;
grant select, update on public.runs to service_role;

-- The trade journal, one random code per person.
create table public.trades (
  code uuid not null,
  id uuid not null,
  done boolean not null default false,
  removed boolean not null default false,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (code, id)
);
create index trades_open on public.trades (updated_at) where not done;
alter table public.trades enable row level security;
revoke all on public.trades from anon, authenticated;
grant select, insert, update, delete on public.trades to service_role;
