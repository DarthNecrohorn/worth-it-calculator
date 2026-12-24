-- Exercise the Theme Library backfill, entitlement RLS and hard 24-theme cap.
begin;

-- Add a normal Premium Lite member to the disposable database.
insert into auth.users(id,email)
values ('33333333-3333-4333-8333-333333333333','premium@example.test')
on conflict (id) do update set email = excluded.email;

insert into private.worth_it_calc_wallets(user_id,premium_plan,premium_expires_at)
values ('33333333-3333-4333-8333-333333333333','premium_lite',now()+interval '30 days')
on conflict (user_id) do update set
    premium_plan = excluded.premium_plan,
    premium_expires_at = excluded.premium_expires_at;

-- A separate Premium Lite member exercises the actual save RPC independently
-- from the direct-table security tests below.
insert into auth.users(id,email)
values ('66666666-6666-4666-8666-666666666666','library-rpc@example.test')
on conflict (id) do update set email = excluded.email;

insert into private.worth_it_calc_wallets(user_id,premium_plan,premium_expires_at)
values ('66666666-6666-4666-8666-666666666666','premium_lite',now()+interval '30 days')
on conflict (user_id) do update set
    premium_plan = excluded.premium_plan,
    premium_expires_at = excluded.premium_expires_at;

-- A separate full Premium member verifies the same entitlement path for Premium.
insert into auth.users(id,email)
values ('77777777-7777-4777-8777-777777777777','full-premium@example.test')
on conflict (id) do update set email = excluded.email;

insert into private.worth_it_calc_wallets(user_id,premium_plan,premium_expires_at)
values ('77777777-7777-4777-8777-777777777777','premium',now()+interval '30 days')
on conflict (user_id) do update set
    premium_plan = excluded.premium_plan,
    premium_expires_at = excluded.premium_expires_at;

set local role authenticated;

-- The previously saved active theme is copied into My Themes exactly once.
select set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',true);
select set_config('request.jwt.claims','{"email":"pedjasebez3545@gmail.com"}',true);

do $legacy_backfill$
declare
    v_theme jsonb;
    v_count integer;
begin
    select count(*)::integer into v_count
      from public.worth_it_user_theme_library
     where user_id = auth.uid() and theme_name = 'Legacy theme';
    select theme_data into v_theme
      from public.worth_it_user_theme_library
     where user_id = auth.uid() and theme_name = 'Legacy theme';

    if not exists (
        select 1 from public.worth_it_user_themes
         where user_id = auth.uid() and theme_name = 'Legacy theme'
    ) then
        raise exception 'The legacy active-theme row was deleted during migration.';
    end if;

    if v_count <> 1
       or v_theme ->> 'name' <> 'Legacy theme'
       or v_theme ->> 'primary' <> '#112233'
       or v_theme ->> 'secondary' <> '#223344'
       or v_theme ->> 'hover' <> '#334455'
       or v_theme ->> 'header' <> '#445566'
       or v_theme ->> 'background' <> '#080D1A' then
        raise exception 'The existing active Custom Theme was not copied completely into My Themes: %',v_theme;
    end if;
end;
$legacy_backfill$;

-- Only authenticated users can reach the table; the trigger helper itself stays private.
do $table_acl$
begin
    if not has_table_privilege('authenticated','public.worth_it_user_theme_library','SELECT')
       or not has_table_privilege('authenticated','public.worth_it_user_theme_library','INSERT')
       or not has_table_privilege('authenticated','public.worth_it_user_theme_library','UPDATE')
       or not has_table_privilege('authenticated','public.worth_it_user_theme_library','DELETE')
       or has_table_privilege('anon','public.worth_it_user_theme_library','SELECT')
       or has_function_privilege('authenticated','private.worth_it_guard_theme_library_write()','EXECUTE') then
        raise exception 'Theme Library table or helper privileges are too broad or incomplete.';
    end if;
end;
$table_acl$;

-- Exercise the production RPC as an authenticated Premium Lite account.
-- This covers its own insert/update/cap/validation path, not only the table trigger.
select set_config('request.jwt.claim.sub','66666666-6666-4666-8666-666666666666',true);
select set_config('request.jwt.claims','{"email":"library-rpc@example.test"}',true);

do $rpc_library_path$
declare
    v_theme jsonb;
    v_result jsonb;
    v_first_id uuid;
    v_count integer;
    v_blocked boolean := false;
    v_i integer;
begin
    if not has_function_privilege('authenticated','public.save_worth_it_theme_library(jsonb)','EXECUTE')
       or has_function_privilege('anon','public.save_worth_it_theme_library(jsonb)','EXECUTE') then
        raise exception 'The Theme Library save RPC grants execution to the wrong roles.';
    end if;

    for v_i in 1..24 loop
        v_theme := pg_catalog.jsonb_build_object(
            'name','RPC Theme ' || pg_catalog.lpad(v_i::text,2,'0'),
            'primary','#112233',
            'secondary','#223344',
            'hover','#334455',
            'header','#445566',
            'background','#080D1A'
        );
        v_result := public.save_worth_it_theme_library(v_theme);
        if v_result ->> 'theme_name' <> ('RPC Theme ' || pg_catalog.lpad(v_i::text,2,'0'))
           or nullif(v_result ->> 'id','') is null then
            raise exception 'The save RPC did not return the saved theme identity: %',v_result;
        end if;
        if v_i = 1 then
            v_first_id := (v_result ->> 'id')::uuid;
        end if;
    end loop;

    select count(*)::integer into v_count
      from public.worth_it_user_theme_library
     where user_id = auth.uid();
    if v_count <> 24 then
        raise exception 'The save RPC did not create exactly 24 theme records; found %.',v_count;
    end if;

    -- Updating a same-name theme must preserve its row identity at capacity.
    v_result := public.save_worth_it_theme_library(
        pg_catalog.jsonb_build_object(
            'name','RPC Theme 01',
            'primary','#AABBCC',
            'secondary','#223344',
            'hover','#334455',
            'header','#445566',
            'background','#080D1A'
        )
    );
    if (v_result ->> 'id')::uuid <> v_first_id
       or v_result -> 'theme_data' ->> 'primary' <> '#AABBCC' then
        raise exception 'The save RPC failed to update the existing theme at capacity: %',v_result;
    end if;

    begin
        perform public.save_worth_it_theme_library(
            pg_catalog.jsonb_build_object(
                'name','RPC Theme 25',
                'primary','#112233',
                'secondary','#223344',
                'hover','#334455',
                'header','#445566'
            )
        );
    exception when sqlstate '54000' then
        v_blocked := true;
    end;
    if not v_blocked then
        raise exception 'The save RPC accepted a 25th unique theme.';
    end if;

    v_blocked := false;
    begin
        perform public.save_worth_it_theme_library(
            pg_catalog.jsonb_build_object(
                'name','RPC Invalid',
                'primary','#GGGGGG',
                'secondary','#223344',
                'hover','#334455',
                'header','#445566'
            )
        );
    exception when sqlstate '22023' then
        v_blocked := true;
    end;
    if not v_blocked then
        raise exception 'The save RPC accepted an invalid required colour.';
    end if;
end;
$rpc_library_path$;

-- Full Premium receives the same write access while its own subscription is active.
select set_config('request.jwt.claim.sub','77777777-7777-4777-8777-777777777777',true);
select set_config('request.jwt.claims','{"email":"full-premium@example.test"}',true);

do $full_premium_access$
declare
    v_result jsonb;
    v_count integer;
begin
    v_result := public.save_worth_it_theme_library(
        pg_catalog.jsonb_build_object(
            'name','Full Premium Theme',
            'primary','#112233',
            'secondary','#223344',
            'hover','#334455',
            'header','#445566',
            'background','#080D1A'
        )
    );
    if v_result ->> 'theme_name' <> 'Full Premium Theme'
       or nullif(v_result ->> 'id','') is null then
        raise exception 'An active Premium account could not save a theme: %',v_result;
    end if;
    select count(*)::integer into v_count
      from public.worth_it_user_theme_library
     where user_id = auth.uid() and theme_name = 'Full Premium Theme';
    if v_count <> 1 then
        raise exception 'The active Premium theme was not independently readable.';
    end if;
end;
$full_premium_access$;

-- Fill a second Premium Lite account through direct table INSERTs, not the RPC.
-- The trigger must enforce the same cap for every exposed write path.
select set_config('request.jwt.claim.sub','33333333-3333-4333-8333-333333333333',true);
select set_config('request.jwt.claims','{"email":"premium@example.test"}',true);

do $direct_limit$
declare
    v_name text;
    v_blocked boolean := false;
    v_count integer;
    v_i integer;
    v_theme jsonb;
begin
    for v_i in 1..24 loop
        v_name := 'Theme ' || pg_catalog.lpad(v_i::text,2,'0');
        v_theme := pg_catalog.jsonb_build_object(
            'name',v_name,
            'primary','#112233',
            'secondary','#223344',
            'hover','#334455',
            'header','#445566',
            'background','#080D1A'
        );
        insert into public.worth_it_user_theme_library(user_id,theme_name,theme_data)
        values (auth.uid(),v_name,v_theme);
    end loop;

    select count(*)::integer into v_count
      from public.worth_it_user_theme_library
     where user_id = auth.uid();
    if v_count <> 24 then
        raise exception 'Expected 24 direct saved themes, found %.',v_count;
    end if;

    begin
        insert into public.worth_it_user_theme_library(user_id,theme_name,theme_data)
        values (
            auth.uid(),
            'Theme 25',
            pg_catalog.jsonb_build_object(
                'name','Theme 25','primary','#112233','secondary','#223344',
                'hover','#334455','header','#445566'
            )
        );
    exception when sqlstate '54000' then
        v_blocked := true;
    end;
    if not v_blocked then
        raise exception 'A direct table INSERT bypassed the 24-theme library cap.';
    end if;

    -- At capacity, an upsert for an existing name updates its slot rather than
    -- being incorrectly rejected as a 25th design.
    insert into public.worth_it_user_theme_library(user_id,theme_name,theme_data)
    values (
        auth.uid(),
        'Theme 01',
        pg_catalog.jsonb_build_object(
            'name','Theme 01','primary','#AABBCC','secondary','#223344',
            'hover','#334455','header','#445566'
        )
    )
    on conflict (user_id,theme_name) do update
       set theme_data = excluded.theme_data,
           updated_at = now();

    if not exists (
        select 1 from public.worth_it_user_theme_library
         where user_id = auth.uid()
           and theme_name = 'Theme 01'
           and theme_data ->> 'primary' = '#AABBCC'
    ) then
        raise exception 'Updating an existing library entry at capacity failed.';
    end if;

    v_blocked := false;
    begin
        insert into public.worth_it_user_theme_library(user_id,theme_name,theme_data)
        values (
            auth.uid(),
            'Invalid theme',
            pg_catalog.jsonb_build_object(
                'name','Invalid theme','primary','#GGGGGG','secondary','#223344',
                'hover','#334455','header','#445566'
            )
        );
    exception when invalid_parameter_value then
        v_blocked := true;
    end;
    if not v_blocked then
        raise exception 'The database accepted invalid required theme colours.';
    end if;

    v_blocked := false;
    begin
        insert into public.worth_it_user_theme_library(user_id,theme_name,theme_data)
        values (
            '22222222-2222-4222-8222-222222222222',
            'Cross-account write',
            pg_catalog.jsonb_build_object(
                'name','Cross-account write','primary','#112233','secondary','#223344',
                'hover','#334455','header','#445566'
            )
        );
    exception when insufficient_privilege then
        v_blocked := true;
    end;
    if not v_blocked then
        raise exception 'A user wrote a saved theme to another account.';
    end if;
end;
$direct_limit$;

-- A free account cannot read or write another user's library.
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
select set_config('request.jwt.claims','{"email":"free@example.test"}',true);

do $free_access$
declare
    v_count integer;
    v_blocked boolean := false;
begin
    select count(*)::integer into v_count
      from public.worth_it_user_theme_library;
    if v_count <> 0 then
        raise exception 'A free account can read saved Premium themes.';
    end if;

    begin
        insert into public.worth_it_user_theme_library(user_id,theme_name,theme_data)
        values (
            auth.uid(),
            'Free theme',
            pg_catalog.jsonb_build_object(
                'name','Free theme','primary','#112233','secondary','#223344',
                'hover','#334455','header','#445566'
            )
        );
    exception when insufficient_privilege then
        v_blocked := true;
    end;
    if not v_blocked then
        raise exception 'A free account wrote to the saved theme library.';
    end if;

    v_blocked := false;
    begin
        perform public.save_worth_it_theme_library(
            pg_catalog.jsonb_build_object(
                'name','Free RPC theme',
                'primary','#112233',
                'secondary','#223344',
                'hover','#334455',
                'header','#445566'
            )
        );
    exception when sqlstate '42501' then
        v_blocked := true;
    end;
    if not v_blocked then
        raise exception 'A Free account called the save RPC successfully.';
    end if;
end;
$free_access$;

-- An expired account loses read/write access, but its saved rows remain stored.
reset role;
update private.worth_it_calc_wallets
   set premium_expires_at = now() - interval '1 second'
 where user_id = '33333333-3333-4333-8333-333333333333';
set local role authenticated;

select set_config('request.jwt.claim.sub','33333333-3333-4333-8333-333333333333',true);
select set_config('request.jwt.claims','{"email":"premium@example.test"}',true);

do $expired_lock$
declare
    v_count integer;
    v_blocked boolean := false;
begin
    select count(*)::integer into v_count
      from public.worth_it_user_theme_library;
    if v_count <> 0 then
        raise exception 'An expired account can still read its saved theme library.';
    end if;

    delete from public.worth_it_user_theme_library where user_id = auth.uid();
    get diagnostics v_count = row_count;
    if v_count <> 0 then
        raise exception 'An expired account removed saved themes while its library should be locked.';
    end if;

    begin
        insert into public.worth_it_user_theme_library(user_id,theme_name,theme_data)
        values (
            auth.uid(),
            'Expired write',
            pg_catalog.jsonb_build_object(
                'name','Expired write','primary','#112233','secondary','#223344',
                'hover','#334455','header','#445566'
            )
        );
    exception when insufficient_privilege then
        v_blocked := true;
    end;
    if not v_blocked then
        raise exception 'An expired account wrote to its saved theme library.';
    end if;

    v_blocked := false;
    begin
        perform public.save_worth_it_theme_library(
            pg_catalog.jsonb_build_object(
                'name','Expired RPC theme',
                'primary','#112233',
                'secondary','#223344',
                'hover','#334455',
                'header','#445566'
            )
        );
    exception when sqlstate '42501' then
        v_blocked := true;
    end;
    if not v_blocked then
        raise exception 'An expired account called the save RPC successfully.';
    end if;
end;
$expired_lock$;

-- Full Premium is also locked immediately after its recorded expiry.
reset role;
update private.worth_it_calc_wallets
   set premium_expires_at = now() - interval '1 second'
 where user_id = '77777777-7777-4777-8777-777777777777';
set local role authenticated;
select set_config('request.jwt.claim.sub','77777777-7777-4777-8777-777777777777',true);
select set_config('request.jwt.claims','{"email":"full-premium@example.test"}',true);

do $expired_full_premium_lock$
declare
    v_count integer;
    v_blocked boolean := false;
begin
    select count(*)::integer into v_count
      from public.worth_it_user_theme_library;
    if v_count <> 0 then
        raise exception 'An expired Premium account can still read its saved library.';
    end if;

    begin
        perform public.save_worth_it_theme_library(
            pg_catalog.jsonb_build_object(
                'name','Expired Full Premium Theme',
                'primary','#112233',
                'secondary','#223344',
                'hover','#334455',
                'header','#445566'
            )
        );
    exception when sqlstate '42501' then
        v_blocked := true;
    end;
    if not v_blocked then
        raise exception 'An expired Premium account called the save RPC successfully.';
    end if;
end;
$expired_full_premium_lock$;

-- The owner keeps permanent access without relying on a Premium wallet row.
select set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',true);
select set_config('request.jwt.claims','{"email":"pedjasebez3545@gmail.com"}',true);

do $owner_access$
declare
    v_count integer;
begin
    select count(*)::integer into v_count
      from public.worth_it_user_theme_library
     where user_id = auth.uid();
    if v_count < 1 then
        raise exception 'The owner lost access to the migrated saved theme library.';
    end if;

    if not has_function_privilege('authenticated','public.save_worth_it_theme_library(jsonb)','EXECUTE') then
        raise exception 'The owner cannot execute the Theme Library save RPC.';
    end if;

    perform public.save_worth_it_theme_library(
        pg_catalog.jsonb_build_object(
            'name','Owner RPC Theme',
            'primary','#112233',
            'secondary','#223344',
            'hover','#334455',
            'header','#445566',
            'background','#080D1A'
        )
    );
end;
$owner_access$;

reset role;

do $retained_rows$
declare
    v_count integer;
begin
    select count(*)::integer into v_count
      from public.worth_it_user_theme_library
     where user_id = '33333333-3333-4333-8333-333333333333';
    if v_count <> 24 then
        raise exception 'Expired Premium themes were deleted instead of locked; rows=%',v_count;
    end if;
end;
$retained_rows$;

do $retained_full_premium_rows$
declare
    v_count integer;
begin
    select count(*)::integer into v_count
      from public.worth_it_user_theme_library
     where user_id = '77777777-7777-4777-8777-777777777777';
    if v_count <> 1 then
        raise exception 'Expired Premium theme was deleted instead of locked; rows=%',v_count;
    end if;
end;
$retained_full_premium_rows$;

rollback;
