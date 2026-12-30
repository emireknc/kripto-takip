-- What the AI model said about each news item, and what people typed in the extension's guide.
-- Run once in the SQL editor of the Supabase project.

create table public.news_labels (
  id text primary key,
  data jsonb not null,
  created_at timestamptz not null default now()
);
create index news_labels_created on public.news_labels (created_at desc);

create table public.wishes (
  id bigint generated always as identity primary key,
  text text not null check (length(text) <= 500),
  created_at timestamptz not null default now()
);

-- Row level security without policies: only the server's secret key gets in.
alter table public.news_labels enable row level security;
alter table public.wishes enable row level security;
revoke all on public.news_labels, public.wishes from anon, authenticated;
grant select, insert, update, delete on public.news_labels, public.wishes to service_role;
