-- Worth It community moderation: auditable bans, mutes, warnings and feedback deletion.
-- Safe to re-run. Apply in the Worth It Supabase SQL Editor before enabling moderation UI.

begin;

create table if not exists public.worth_it_moderation_actions (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    report_id bigint references public.worth_it_user_reports(id) on delete set null,
    action_type text not null check (action_type in ('ban','mute','warning')),
    reason text not null check (char_length(btrim(reason)) between 3 and 1000),
    admin_note text not null default '' check (char_length(admin_note) <= 2000),
    duration_seconds bigint,
    is_permanent boolean not null default false,
    starts_at timestamptz not null default now(),
    expires_at timestamptz,
    acknowledged_at timestamptz,
    created_by uuid references auth.users(id) on delete set null,
    created_at timestamptz not null default now(),
    revoked_at timestamptz,
    revoked_by uuid references auth.users(id) on delete set null,
    constraint worth_it_moderation_duration_check check (
        (is_permanent and duration_seconds is null and expires_at is null)
        or (not is_permanent and duration_seconds is not null and duration_seconds > 0 and expires_at is not null)
    )
);

create index if not exists worth_it_moderation_active_user_idx
    on public.worth_it_moderation_actions(user_id, action_type, expires_at desc)
    where revoked_at is null;
create index if not exists worth_it_moderation_report_idx
    on public.worth_it_moderation_actions(report_id, created_at desc)
    where report_id is not null;

alter table public.worth_it_moderation_actions enable row level security;
revoke all on public.worth_it_moderation_actions from public, anon, authenticated;

create or replace function public.admin_apply_worth_it_moderation(
    p_user_worth_it_id bigint,
    p_action_type text,
    p_reason text,
    p_duration_seconds bigint default null,
    p_is_permanent boolean default false,
    p_admin_note text default '',
    p_report_id bigint default null
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
    actor_id uuid := auth.uid();
    target_user_id uuid;
    cleaned_type text := lower(trim(coalesce(p_action_type,'')));
    cleaned_reason text := left(trim(coalesce(p_reason,'')),1000);
    cleaned_note text := left(trim(coalesce(p_admin_note,'')),2000);
    action_id uuid;
    end_at timestamptz;
begin
    if actor_id is null or lower(coalesce(auth.jwt()->>'email','')) <> 'pedjasebez3545@gmail.com' then
        raise exception 'Admin access required.' using errcode = '42501';
    end if;
    if p_user_worth_it_id is null or p_user_worth_it_id < 1 then
        raise exception 'Choose a valid Worth It user ID.' using errcode = '22023';
    end if;
    if cleaned_type not in ('ban','mute','warning') then
        raise exception 'Choose a valid moderation action.' using errcode = '22023';
    end if;
    if char_length(cleaned_reason) < 3 then
        raise exception 'Enter a reason of at least 3 characters.' using errcode = '22023';
    end if;
    if p_is_permanent and cleaned_type <> 'ban' then
        raise exception 'Only account bans can be permanent.' using errcode = '22023';
    end if;
    if not p_is_permanent and (p_duration_seconds is null or p_duration_seconds < 60 or p_duration_seconds > 315360000) then
        raise exception 'Choose a duration between one minute and ten years.' using errcode = '22023';
    end if;
    if p_report_id is not null and not exists (select 1 from public.worth_it_user_reports where id = p_report_id) then
        raise exception 'The linked user report no longer exists.' using errcode = '22023';
    end if;

    select user_id into target_user_id
    from public.worth_it_profiles
    where worth_it_id = p_user_worth_it_id;

    if target_user_id is null then
        raise exception 'Worth It user not found.' using errcode = 'P0002';
    end if;
    if target_user_id = actor_id then
        raise exception 'You cannot moderate your own administrator account.' using errcode = '22023';
    end if;

    if p_is_permanent then
        end_at := null;
    else
        end_at := now() + make_interval(secs => p_duration_seconds::double precision);
    end if;

    insert into public.worth_it_moderation_actions(
        user_id,report_id,action_type,reason,admin_note,duration_seconds,is_permanent,expires_at,created_by
    ) values (
        target_user_id,p_report_id,cleaned_type,cleaned_reason,cleaned_note,
        case when p_is_permanent then null else p_duration_seconds end,
        coalesce(p_is_permanent,false),end_at,actor_id
    ) returning id into action_id;

    if cleaned_type = 'ban' then
        update auth.users
           set banned_until = case when p_is_permanent then now() + interval '100 years' else end_at end
         where id = target_user_id;
        delete from auth.sessions where user_id = target_user_id;
    end if;

    if p_report_id is not null then
        update public.worth_it_user_reports
           set status = 'resolved', admin_note = left(cleaned_note,1000),
               reviewed_by = actor_id, reviewed_at = now()
         where id = p_report_id;
    end if;

    return jsonb_build_object(
        'success',true,'action_id',action_id,'action_type',cleaned_type,
        'expires_at',end_at,'is_permanent',coalesce(p_is_permanent,false)
    );
end;
$function$;

create or replace function public.admin_revoke_worth_it_moderation(p_action_id uuid, p_admin_note text default '')
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
    actor_id uuid := auth.uid();
    action_row public.worth_it_moderation_actions%rowtype;
begin
    if actor_id is null or lower(coalesce(auth.jwt()->>'email','')) <> 'pedjasebez3545@gmail.com' then
        raise exception 'Admin access required.' using errcode = '42501';
    end if;
    update public.worth_it_moderation_actions
       set revoked_at = now(), revoked_by = actor_id,
           admin_note = left(trim(coalesce(p_admin_note,'')),2000)
     where id = p_action_id and revoked_at is null
     returning * into action_row;
    if not found then return jsonb_build_object('success',false,'code','ACTION_NOT_FOUND'); end if;

    if action_row.action_type = 'ban' then
        update auth.users u
           set banned_until = null
         where u.id = action_row.user_id
           and not exists (
               select 1 from public.worth_it_moderation_actions a
                where a.user_id = u.id and a.action_type = 'ban' and a.revoked_at is null
                  and (a.is_permanent or a.expires_at > now())
           );
    end if;
    return jsonb_build_object('success',true,'action_id',p_action_id);
end;
$function$;

create or replace function public.get_my_worth_it_moderation_notice()
returns jsonb
language plpgsql
security definer
stable
set search_path = ''
as $function$
declare actor_id uuid := auth.uid(); result jsonb;
begin
    if actor_id is null then return jsonb_build_object('success',false,'code','AUTH_REQUIRED'); end if;
    select jsonb_build_object(
        'success',true,'action_id',a.id,'reason',a.reason,'admin_note',a.admin_note,
        'created_at',a.created_at,'expires_at',a.expires_at
    ) into result
    from public.worth_it_moderation_actions a
    where a.user_id = actor_id and a.action_type = 'warning'
      and a.acknowledged_at is null and a.revoked_at is null
      and (a.is_permanent or a.expires_at > now())
    order by a.created_at desc limit 1;
    return coalesce(result,jsonb_build_object('success',true,'action_id',null));
end;
$function$;

create or replace function public.acknowledge_my_worth_it_warning(p_action_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare actor_id uuid := auth.uid();
begin
    if actor_id is null then raise exception 'Authentication required.' using errcode = '42501'; end if;
    update public.worth_it_moderation_actions
       set acknowledged_at = now()
     where id = p_action_id and user_id = actor_id and action_type = 'warning'
       and acknowledged_at is null and revoked_at is null
       and (is_permanent or expires_at > now());
    if not found then return jsonb_build_object('success',false,'code','WARNING_NOT_FOUND'); end if;
    return jsonb_build_object('success',true);
end;
$function$;

create or replace function public.worth_it_enforce_chat_moderation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
    if exists (
        select 1 from public.worth_it_moderation_actions a
        where a.user_id = new.sender_user_id and a.revoked_at is null
          and (a.is_permanent or a.expires_at > now())
          and a.action_type = 'ban'
    ) then
        raise exception 'Your Worth It account is currently suspended.' using errcode = '42501';
    end if;
    if exists (
        select 1 from public.worth_it_moderation_actions a
        where a.user_id = new.sender_user_id and a.revoked_at is null
          and a.expires_at > now() and a.action_type = 'mute'
    ) then
        raise exception 'Your chat access is temporarily muted.' using errcode = '42501';
    end if;
    return new;
end;
$function$;

drop trigger if exists worth_it_chat_moderation_guard on public.worth_it_chat_messages;
create trigger worth_it_chat_moderation_guard
before insert on public.worth_it_chat_messages
for each row execute function public.worth_it_enforce_chat_moderation();

create or replace function public.admin_delete_worth_it_feedback(p_feedback_id bigint)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare actor_id uuid := auth.uid();
begin
    if actor_id is null or lower(coalesce(auth.jwt()->>'email','')) <> 'pedjasebez3545@gmail.com' then
        raise exception 'Admin access required.' using errcode = '42501';
    end if;
    if p_feedback_id is null or p_feedback_id < 1 then
        raise exception 'Invalid feedback item.' using errcode = '22023';
    end if;
    delete from public.feedback where id = p_feedback_id;
    if not found then return jsonb_build_object('success',false,'code','FEEDBACK_NOT_FOUND'); end if;
    return jsonb_build_object('success',true,'feedback_id',p_feedback_id);
end;
$function$;

revoke all on function public.admin_apply_worth_it_moderation(bigint,text,text,bigint,boolean,text,bigint) from public,anon;
revoke all on function public.admin_revoke_worth_it_moderation(uuid,text) from public,anon;
revoke all on function public.get_my_worth_it_moderation_notice() from public,anon;
revoke all on function public.acknowledge_my_worth_it_warning(uuid) from public,anon;
revoke all on function public.worth_it_enforce_chat_moderation() from public,anon,authenticated;
revoke all on function public.admin_delete_worth_it_feedback(bigint) from public,anon;
grant execute on function public.admin_apply_worth_it_moderation(bigint,text,text,bigint,boolean,text,bigint) to authenticated;
grant execute on function public.admin_revoke_worth_it_moderation(uuid,text) to authenticated;
grant execute on function public.get_my_worth_it_moderation_notice() to authenticated;
grant execute on function public.acknowledge_my_worth_it_warning(uuid) to authenticated;
grant execute on function public.admin_delete_worth_it_feedback(bigint) to authenticated;

commit;
