-- Warning actions do not need a duration: they remain pending until the user acknowledges them.
-- Existing timed warnings remain valid for compatibility with older clients.
-- Safe to re-run.

begin;

alter table public.worth_it_moderation_actions
    drop constraint if exists worth_it_moderation_duration_check;

alter table public.worth_it_moderation_actions
    add constraint worth_it_moderation_duration_check check (
        (
            action_type = 'warning'
            and not is_permanent
            and (
                (duration_seconds is null and expires_at is null)
                or (duration_seconds is not null and duration_seconds > 0 and expires_at is not null)
            )
        )
        or (
            action_type = 'ban'
            and is_permanent
            and duration_seconds is null
            and expires_at is null
        )
        or (
            action_type in ('ban','mute')
            and not is_permanent
            and duration_seconds is not null
            and duration_seconds > 0
            and expires_at is not null
        )
    );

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

    if cleaned_type = 'warning' then
        if p_is_permanent then
            raise exception 'Warnings do not use permanent-ban mode.' using errcode = '22023';
        end if;
        -- A NULL duration means this warning stays pending until acknowledged.
        -- A positive duration is still accepted for older clients.
        if p_duration_seconds is not null
           and (p_duration_seconds < 60 or p_duration_seconds > 315360000) then
            raise exception 'A timed warning must be between one minute and ten years.' using errcode = '22023';
        end if;
    else
        if p_is_permanent and cleaned_type <> 'ban' then
            raise exception 'Only account bans can be permanent.' using errcode = '22023';
        end if;
        if not p_is_permanent
           and (p_duration_seconds is null or p_duration_seconds < 60 or p_duration_seconds > 315360000) then
            raise exception 'Choose a duration between one minute and ten years.' using errcode = '22023';
        end if;
    end if;

    if p_report_id is not null and not exists (
        select 1 from public.worth_it_user_reports where id = p_report_id
    ) then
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

    if p_is_permanent or (cleaned_type = 'warning' and p_duration_seconds is null) then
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
      and (a.is_permanent or a.expires_at is null or a.expires_at > now())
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
       and (is_permanent or expires_at is null or expires_at > now());
    if not found then return jsonb_build_object('success',false,'code','WARNING_NOT_FOUND'); end if;
    return jsonb_build_object('success',true);
end;
$function$;

commit;
