\set ON_ERROR_STOP on

-- A warning with NULL duration remains pending until the user acknowledges it.
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
select set_config('request.jwt.claim.email','pedjasebez3545@gmail.com',false);
select public.admin_apply_worth_it_moderation(
    2,'warning','Please acknowledge this community warning',null,false,'',null
);

select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',false);
select set_config('request.jwt.claim.email','member@example.test',false);

do $$
declare
    notice jsonb;
    action_id uuid;
begin
    notice := public.get_my_worth_it_moderation_notice();
    action_id := nullif(notice->>'action_id','')::uuid;
    if action_id is null then
        raise exception 'A duration-free warning was not returned to the member';
    end if;
    if notice->>'expires_at' is not null then
        raise exception 'A duration-free warning unexpectedly has an expiry';
    end if;
    if not exists (
        select 1 from public.worth_it_moderation_actions
        where id = action_id
          and action_type = 'warning'
          and duration_seconds is null
          and expires_at is null
          and not is_permanent
          and acknowledged_at is null
          and revoked_at is null
    ) then
        raise exception 'The duration-free warning was not stored correctly';
    end if;
    if not (public.acknowledge_my_worth_it_warning(action_id)->>'success')::boolean then
        raise exception 'The duration-free warning could not be acknowledged';
    end if;
    if public.get_my_worth_it_moderation_notice()->>'action_id' is not null then
        raise exception 'The acknowledged duration-free warning was still returned';
    end if;
end
$$;
