\set ON_ERROR_STOP on

-- A signed-in owner can read the history and filter by type, status and profile text.
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
select set_config('request.jwt.claim.email','pedjasebez3545@gmail.com',false);

do $$
declare
    total_rows integer;
    matching_bans integer;
    sample_name text;
begin
    select count(*)::integer into total_rows
    from public.admin_list_worth_it_moderation_actions('all','all','',100,0);
    if total_rows < 2 then
        raise exception 'Moderation history did not return the existing audit actions.';
    end if;

    select count(*)::integer, max(username)
      into matching_bans, sample_name
    from public.admin_list_worth_it_moderation_actions('ban','active','member',100,0);
    if matching_bans < 1 or sample_name <> 'member' then
        raise exception 'Action type/status/search filters did not return the active member ban.';
    end if;

    if not has_function_privilege('authenticated',
        'public.admin_list_worth_it_moderation_actions(text,text,text,integer,integer)','EXECUTE') then
        raise exception 'Authenticated role is missing the history RPC grant.';
    end if;
    if has_function_privilege('anon',
        'public.admin_list_worth_it_moderation_actions(text,text,text,integer,integer)','EXECUTE') then
        raise exception 'Anonymous role unexpectedly has the history RPC grant.';
    end if;
end
$$;

-- A regular authenticated member cannot read the moderation audit history.
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',false);
select set_config('request.jwt.claim.email','member@example.test',false);

do $$
begin
    begin
        perform 1 from public.admin_list_worth_it_moderation_actions('all','all','',100,0);
        raise exception 'Non-admin user was unexpectedly allowed to read moderation history.';
    exception when insufficient_privilege then
        null;
    end;
end
$$;
