-- One row per Gemini request: what the AI limits count, and the token use.
-- Run once by the owner in the Supabase SQL Editor; `src/db/schema.ts` mirrors it for typed queries.

create table ai_requests (
  id            bigint generated always as identity primary key,
  -- Whose data was asked about; for a demo visitor, the demo profile.
  user_id       uuid not null references users (id) on delete cascade,
  -- The demo visitor's random browser id; null for a normal sign-in.
  visitor_id    uuid,
  kind          text not null check (kind in ('overview', 'chat')),
  -- 'started' when the slot is taken; 'ok' or 'error' once Gemini is done.
  status        text not null default 'started' check (status in ('started', 'ok', 'error')),
  model         text,                        -- the model that answered
  input_tokens  integer,
  output_tokens integer,                     -- thinking included
  created_at    timestamptz not null default now()
);

create index ai_requests_created_at_idx on ai_requests (created_at desc);

-- Same lock-down as the other tables (todo/03-database.md): only the server, as the table owner,
-- reads and writes it.
alter table ai_requests enable row level security;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon')
     and exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on table ai_requests from anon, authenticated;
    revoke all on sequence ai_requests_id_seq from anon, authenticated;
  end if;
end $$;
