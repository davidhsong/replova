begin;

create table public.assistant_conversations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.business_workspaces on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  title text not null check (length(title) between 1 and 100),
  location_ids uuid[] not null,
  location_id uuid,
  start_day date not null,
  end_day date not null check (end_day >= start_day),
  focus text not null check (focus in ('auto','feedback','knowledge','actions','team')),
  pinned boolean not null default false,
  archived boolean not null default false,
  updated_at timestamptz not null default now()
);
create index assistant_conversations_owner on public.assistant_conversations(workspace_id,user_id,pinned desc,updated_at desc) where not archived;

create table public.assistant_turns (
  id uuid primary key,
  conversation_id uuid not null references public.assistant_conversations on delete cascade,
  question text not null check (length(question) between 1 and 1000),
  status text not null check (status in ('retrieving','generating','complete','failed','stopped')),
  answer text not null default '',
  evidence jsonb not null default '{}',
  snapshot jsonb,
  follow_ups jsonb not null default '[]',
  message text,
  lease uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index assistant_turns_history on public.assistant_turns(conversation_id,created_at);
create unique index assistant_turns_one_running on public.assistant_turns(conversation_id) where status in ('retrieving','generating');
alter table public.assistant_conversations enable row level security;
alter table public.assistant_turns enable row level security;
revoke all on public.assistant_conversations, public.assistant_turns from public, anon, authenticated;
grant select, insert, update, delete on public.assistant_conversations, public.assistant_turns to service_role;

commit;
