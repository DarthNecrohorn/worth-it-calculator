-- Owner-only, read-only moderation history for CalcaInfo Admin Panel.
-- Adds a narrowly scoped RPC; does not alter or delete existing moderation records.
begin;

create or replace function public.admin_list_worth_it_moderation_actions(
    p_action_type text default 'all',
    p_status text default 'all',
    p_search text default '',
    p_limit integer default 100,
    p_offset integer default 0
)
returns table (
    action_id uuid,
    worth_it_id bigint,
    username text,
    display_name text,
    action_type text,
    reason text,
    admin_note text,
    duration_seconds bigint,
    is_permanent boolean,
    starts_at timestamptz,
    expires_at timestamptz,
    acknowledged_at timestamptz,
    created_at timestamptz,
    revoked_at timestamptz,
    report_id bigint,
    status text,
    total_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
    actor_id uuid := auth.uid();
    action_filter text := lower(trim(coalesce(p_action_type,'all')));
    status_filter text := lower(trim(coalesce(p_status,'all')));
    search_filter text := lower(left(trim(coalesce(p_search,'')),80));
begin
    if actor_id is null
       or lower(coalesce(auth.jwt()->>'email','')) <> 'pedjasebez3545@gmail.com' then
        raise exception 'Admin access required.' using errcode = '42501';
    end if;

    if action_filter not in ('all','ban','mute','warning') then
        raise exception 'Choose a valid moderation action filter.' using errcode = '22023';
    end if;
    if status_filter not in ('all','active','pending','acknowledged','expired','revoked') then
        raise exception 'Choose a valid moderation status filter.' using errcode = '22023';
    end if;

    return query
    with action_rows as (
        select
            a.id,
            profile.worth_it_id,
            profile.username,
            profile.display_name,
            a.action_type,
            a.reason,
            a.admin_note,
            a.duration_seconds,
            a.is_permanent,
            a.starts_at,
            a.expires_at,
            a.acknowledged_at,
            a.created_at,
            a.revoked_at,
            a.report_id,
            case
                when a.revoked_at is not null then 'revoked'
                when a.action_type = 'warning'
                     and a.acknowledged_at is null
                     and (a.expires_at is null or a.expires_at > now()) then 'pending'
                when a.expires_at is not null and a.expires_at <= now() then 'expired'
                when a.action_type = 'warning' then 'acknowledged'
                else 'active'
            end as computed_status
        from public.worth_it_moderation_actions a
        left join public.worth_it_profiles profile on profile.user_id = a.user_id
    )
    select
        r.id,
        r.worth_it_id,
        r.username,
        r.display_name,
        r.action_type,
        r.reason,
        r.admin_note,
        r.duration_seconds,
        r.is_permanent,
        r.starts_at,
        r.expires_at,
        r.acknowledged_at,
        r.created_at,
        r.revoked_at,
        r.report_id,
        r.computed_status,
        count(*) over ()::bigint
    from action_rows r
    where (action_filter = 'all' or r.action_type = action_filter)
      and (status_filter = 'all' or r.computed_status = status_filter)
      and (
          search_filter = ''
          or position(search_filter in lower(concat_ws(' ',
              r.username,
              r.display_name,
              r.worth_it_id::text,
              r.reason,
              r.admin_note,
              r.action_type,
              r.report_id::text
          ))) > 0
      )
    order by r.created_at desc, r.id desc
    limit least(greatest(coalesce(p_limit,100),1),200)
    offset greatest(coalesce(p_offset,0),0);
end;
$function$;

revoke all on function public.admin_list_worth_it_moderation_actions(text,text,text,integer,integer) from public, anon;
grant execute on function public.admin_list_worth_it_moderation_actions(text,text,text,integer,integer) to authenticated;

commit;
