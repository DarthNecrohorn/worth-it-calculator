\set ON_ERROR_STOP on
do $roles$
begin
  if not exists (select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
end
$roles$;

create schema if not exists auth;
create table if not exists auth.users (
  id uuid primary key,
  email text,
  email_confirmed_at timestamptz,
  banned_until timestamptz
);
create table if not exists auth.sessions (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade
);
create or replace function auth.uid()
returns uuid language sql stable
as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
create or replace function auth.jwt()
returns jsonb language sql stable
as $$ select jsonb_build_object('email',current_setting('request.jwt.claim.email',true)) $$;
grant usage on schema auth to authenticated;
grant execute on function auth.uid() to authenticated;
grant execute on function auth.jwt() to authenticated;

create table if not exists public.worth_it_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  worth_it_id bigint not null unique,
  username text,
  display_name text
);
create table if not exists public.worth_it_user_reports (
  id bigint generated always as identity primary key,
  reporter_user_id uuid not null,
  reported_user_id uuid not null,
  reporter_worth_it_id bigint,
  reported_worth_it_id bigint not null,
  reported_username text not null,
  reason text not null,
  details text not null default '',
  status text not null default 'open',
  admin_note text not null default '',
  reviewed_by uuid,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists public.feedback (
  id bigint generated always as identity primary key,
  type text not null,
  message text not null,
  page text,
  user_id uuid,
  created_at timestamptz not null default now()
);
create table if not exists public.worth_it_chat_messages (
  id bigint generated always as identity primary key,
  sender_user_id uuid not null references auth.users(id),
  conversation_id uuid not null,
  body text not null default ''
);
insert into auth.users(id,email,email_confirmed_at) values
('00000000-0000-4000-8000-000000000001','pedjasebez3545@gmail.com',now()),
('00000000-0000-4000-8000-000000000002','member@example.test',now())
on conflict(id) do nothing;
insert into public.worth_it_profiles(user_id,worth_it_id,username,display_name) values
('00000000-0000-4000-8000-000000000001',1,'admin','CalcaInfo Owner'),
('00000000-0000-4000-8000-000000000002',2,'member','Test Member')
on conflict(user_id) do nothing;
insert into auth.sessions(id,user_id) values
('10000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000002')
on conflict(id) do nothing;
insert into public.worth_it_user_reports(reporter_user_id,reported_user_id,reported_worth_it_id,reported_username,reason)
values('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002',2,'member','spam');
insert into public.feedback(type,message,user_id) values('bug','test feedback','00000000-0000-4000-8000-000000000002');
