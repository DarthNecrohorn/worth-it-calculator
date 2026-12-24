-- Multiple saved Custom Themes with entitlement-enforced access.
-- Apply after worth-it-community-extras.sql and worth-it-community-theme-premium-gate.sql.
begin;

-- Preserve the old single saved theme, but stop expired plans from reading it.
drop policy if exists "Users can view their own custom theme" on public.worth_it_user_themes;
create policy "Active Premium users can view their own custom theme"
    on public.worth_it_user_themes
    for select to authenticated
    using (
        (select auth.uid()) = user_id
        and (select private.worth_it_can_save_custom_theme())
    );

create table if not exists public.worth_it_user_theme_library (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    theme_name text not null check (char_length(btrim(theme_name)) between 1 and 24),
    theme_data jsonb not null check (jsonb_typeof(theme_data) = 'object'),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    unique (user_id, theme_name)
);

create index if not exists worth_it_user_theme_library_user_updated_idx
    on public.worth_it_user_theme_library (user_id, updated_at desc);

alter table public.worth_it_user_theme_library enable row level security;
revoke all on public.worth_it_user_theme_library from public, anon, authenticated;
grant select, insert, update, delete on public.worth_it_user_theme_library to authenticated;

drop policy if exists "Active Premium users can view their own saved custom themes"
    on public.worth_it_user_theme_library;
create policy "Active Premium users can view their own saved custom themes"
    on public.worth_it_user_theme_library
    for select to authenticated
    using (
        (select auth.uid()) = user_id
        and (select private.worth_it_can_save_custom_theme())
    );

drop policy if exists "Premium users can create their own saved custom themes"
    on public.worth_it_user_theme_library;
create policy "Premium users can create their own saved custom themes"
    on public.worth_it_user_theme_library
    for insert to authenticated
    with check (
        (select auth.uid()) = user_id
        and (select private.worth_it_can_save_custom_theme())
    );

drop policy if exists "Premium users can update their own saved custom themes"
    on public.worth_it_user_theme_library;
create policy "Premium users can update their own saved custom themes"
    on public.worth_it_user_theme_library
    for update to authenticated
    using (
        (select auth.uid()) = user_id
        and (select private.worth_it_can_save_custom_theme())
    )
    with check (
        (select auth.uid()) = user_id
        and (select private.worth_it_can_save_custom_theme())
    );

-- A user can clean up their own library even when the subscription is inactive.
-- Reading, loading, duplicating and applying remain blocked until entitlement returns.
drop policy if exists "Users can remove their own saved custom themes"
    on public.worth_it_user_theme_library;
create policy "Users can remove their own saved custom themes"
    on public.worth_it_user_theme_library
    for delete to authenticated
    using ((select auth.uid()) = user_id);

-- Enforce the per-user cap at the table boundary as well as in the save RPC.
-- This closes the direct Data API INSERT path without bypassing RLS or using
-- SECURITY DEFINER. The same per-user transaction lock serializes concurrent
-- inserts from both the RPC and direct table requests.
create or replace function private.worth_it_guard_theme_library_write()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $
declare
    v_user_id uuid := auth.uid();
    v_name text;
    v_primary text;
    v_secondary text;
    v_hover text;
    v_header text;
    v_existing boolean := false;
    v_count integer;
begin
    if v_user_id is null or new.user_id is distinct from v_user_id then
        raise exception 'A saved theme must belong to the signed-in user'
            using errcode = '42501';
    end if;

    if not private.worth_it_can_save_custom_theme() then
        raise exception 'Active Premium Lite or Premium access is required to write saved themes'
            using errcode = '42501';
    end if;

    if new.theme_data is null
       or pg_catalog.jsonb_typeof(new.theme_data) is distinct from 'object' then
        raise exception 'A Custom Theme object is required'
            using errcode = '22023';
    end if;

    v_name := pg_catalog.btrim(coalesce(new.theme_name, ''));
    v_primary := pg_catalog.upper(coalesce(new.theme_data ->> 'primary', ''));
    v_secondary := pg_catalog.upper(coalesce(new.theme_data ->> 'secondary', ''));
    v_hover := pg_catalog.upper(coalesce(new.theme_data ->> 'hover', ''));
    v_header := pg_catalog.upper(coalesce(new.theme_data ->> 'header', ''));

    if v_name = '' or pg_catalog.char_length(v_name) > 24
       or v_primary !~ '^#[0-9A-F]{6}
-- existing active-theme row. Expiry removes local boot/cache state, not this record.
insert into public.worth_it_user_theme_library (
    user_id, theme_name, theme_data, created_at, updated_at
)
select
    current_theme.user_id,
    current_theme.theme_name,
    pg_catalog.jsonb_build_object(
        'name', current_theme.theme_name,
        'primary', current_theme.primary_color,
        'secondary', current_theme.secondary_color,
        'hover', current_theme.hover_color,
        'header', current_theme.header_color
    ) || coalesce(current_theme.theme_config, '{}'::jsonb),
    current_theme.updated_at,
    current_theme.updated_at
from public.worth_it_user_themes as current_theme
on conflict (user_id, theme_name) do nothing;

create or replace function public.save_worth_it_theme_library(p_theme jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
    v_user_id uuid := auth.uid();
    v_name text;
    v_theme jsonb;
    v_primary text;
    v_secondary text;
    v_hover text;
    v_header text;
    v_existing uuid;
    v_saved public.worth_it_user_theme_library%rowtype;
    v_count integer;
begin
    if v_user_id is null then
        raise exception 'Authentication required' using errcode = '28000';
    end if;
    if p_theme is null or pg_catalog.jsonb_typeof(p_theme) is distinct from 'object' then
        raise exception 'A Custom Theme object is required' using errcode = '22023';
    end if;
    if not private.worth_it_can_save_custom_theme() then
        raise exception 'Premium Lite or Premium access is required to save a Custom Theme' using errcode = '42501';
    end if;

    v_name := pg_catalog.left(pg_catalog.btrim(coalesce(p_theme ->> 'name', 'My theme')), 24);
    v_primary := pg_catalog.upper(coalesce(p_theme ->> 'primary', ''));
    v_secondary := pg_catalog.upper(coalesce(p_theme ->> 'secondary', ''));
    v_hover := pg_catalog.upper(coalesce(p_theme ->> 'hover', ''));
    v_header := pg_catalog.upper(coalesce(p_theme ->> 'header', ''));
    v_theme := p_theme || pg_catalog.jsonb_build_object('name', v_name);

    if v_name = '' then
        raise exception 'Theme name cannot be empty' using errcode = '22023';
    end if;
    if v_primary !~ '^#[0-9A-F]{6}$'
       or v_secondary !~ '^#[0-9A-F]{6}$'
       or v_hover !~ '^#[0-9A-F]{6}$'
       or v_header !~ '^#[0-9A-F]{6}$' then
        raise exception 'Custom Theme contains invalid colours' using errcode = '22023';
    end if;

    -- Serialize per-user count checks so simultaneous saves cannot exceed the cap.
    perform pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtextextended(v_user_id::text, 0)
    );

    select id into v_existing
      from public.worth_it_user_theme_library
     where user_id = v_user_id and theme_name = v_name
     for update;

    select pg_catalog.count(*)::integer into v_count
      from public.worth_it_user_theme_library
     where user_id = v_user_id;

    if v_existing is null and v_count >= 24 then
        raise exception 'Your theme library is full. Remove a saved theme before adding another.' using errcode = '54000';
    end if;

    insert into public.worth_it_user_theme_library (
        user_id, theme_name, theme_data, updated_at
    ) values (
        v_user_id, v_name, v_theme, pg_catalog.now()
    )
    on conflict (user_id, theme_name) do update set
        theme_data = excluded.theme_data,
        updated_at = excluded.updated_at
    returning * into v_saved;

    return pg_catalog.jsonb_build_object(
        'id', v_saved.id,
        'user_id', v_saved.user_id,
        'theme_name', v_saved.theme_name,
        'theme_data', v_saved.theme_data,
        'created_at', v_saved.created_at,
        'updated_at', v_saved.updated_at
    );
end;
$$;

revoke all on function public.save_worth_it_theme_library(jsonb) from public, anon;
grant execute on function public.save_worth_it_theme_library(jsonb) to authenticated;

notify pgrst, 'reload schema';

commit;

       or v_secondary !~ '^#[0-9A-F]{6}
-- existing active-theme row. Expiry removes local boot/cache state, not this record.
insert into public.worth_it_user_theme_library (
    user_id, theme_name, theme_data, created_at, updated_at
)
select
    current_theme.user_id,
    current_theme.theme_name,
    pg_catalog.jsonb_build_object(
        'name', current_theme.theme_name,
        'primary', current_theme.primary_color,
        'secondary', current_theme.secondary_color,
        'hover', current_theme.hover_color,
        'header', current_theme.header_color
    ) || coalesce(current_theme.theme_config, '{}'::jsonb),
    current_theme.updated_at,
    current_theme.updated_at
from public.worth_it_user_themes as current_theme
on conflict (user_id, theme_name) do nothing;

create or replace function public.save_worth_it_theme_library(p_theme jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
    v_user_id uuid := auth.uid();
    v_name text;
    v_theme jsonb;
    v_primary text;
    v_secondary text;
    v_hover text;
    v_header text;
    v_existing uuid;
    v_saved public.worth_it_user_theme_library%rowtype;
    v_count integer;
begin
    if v_user_id is null then
        raise exception 'Authentication required' using errcode = '28000';
    end if;
    if p_theme is null or pg_catalog.jsonb_typeof(p_theme) is distinct from 'object' then
        raise exception 'A Custom Theme object is required' using errcode = '22023';
    end if;
    if not private.worth_it_can_save_custom_theme() then
        raise exception 'Premium Lite or Premium access is required to save a Custom Theme' using errcode = '42501';
    end if;

    v_name := pg_catalog.left(pg_catalog.btrim(coalesce(p_theme ->> 'name', 'My theme')), 24);
    v_primary := pg_catalog.upper(coalesce(p_theme ->> 'primary', ''));
    v_secondary := pg_catalog.upper(coalesce(p_theme ->> 'secondary', ''));
    v_hover := pg_catalog.upper(coalesce(p_theme ->> 'hover', ''));
    v_header := pg_catalog.upper(coalesce(p_theme ->> 'header', ''));
    v_theme := p_theme || pg_catalog.jsonb_build_object('name', v_name);

    if v_name = '' then
        raise exception 'Theme name cannot be empty' using errcode = '22023';
    end if;
    if v_primary !~ '^#[0-9A-F]{6}$'
       or v_secondary !~ '^#[0-9A-F]{6}$'
       or v_hover !~ '^#[0-9A-F]{6}$'
       or v_header !~ '^#[0-9A-F]{6}$' then
        raise exception 'Custom Theme contains invalid colours' using errcode = '22023';
    end if;

    -- Serialize per-user count checks so simultaneous saves cannot exceed the cap.
    perform pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtextextended(v_user_id::text, 0)
    );

    select id into v_existing
      from public.worth_it_user_theme_library
     where user_id = v_user_id and theme_name = v_name
     for update;

    select pg_catalog.count(*)::integer into v_count
      from public.worth_it_user_theme_library
     where user_id = v_user_id;

    if v_existing is null and v_count >= 24 then
        raise exception 'Your theme library is full. Remove a saved theme before adding another.' using errcode = '54000';
    end if;

    insert into public.worth_it_user_theme_library (
        user_id, theme_name, theme_data, updated_at
    ) values (
        v_user_id, v_name, v_theme, pg_catalog.now()
    )
    on conflict (user_id, theme_name) do update set
        theme_data = excluded.theme_data,
        updated_at = excluded.updated_at
    returning * into v_saved;

    return pg_catalog.jsonb_build_object(
        'id', v_saved.id,
        'user_id', v_saved.user_id,
        'theme_name', v_saved.theme_name,
        'theme_data', v_saved.theme_data,
        'created_at', v_saved.created_at,
        'updated_at', v_saved.updated_at
    );
end;
$$;

revoke all on function public.save_worth_it_theme_library(jsonb) from public, anon;
grant execute on function public.save_worth_it_theme_library(jsonb) to authenticated;

notify pgrst, 'reload schema';

commit;

       or v_hover !~ '^#[0-9A-F]{6}
-- existing active-theme row. Expiry removes local boot/cache state, not this record.
insert into public.worth_it_user_theme_library (
    user_id, theme_name, theme_data, created_at, updated_at
)
select
    current_theme.user_id,
    current_theme.theme_name,
    pg_catalog.jsonb_build_object(
        'name', current_theme.theme_name,
        'primary', current_theme.primary_color,
        'secondary', current_theme.secondary_color,
        'hover', current_theme.hover_color,
        'header', current_theme.header_color
    ) || coalesce(current_theme.theme_config, '{}'::jsonb),
    current_theme.updated_at,
    current_theme.updated_at
from public.worth_it_user_themes as current_theme
on conflict (user_id, theme_name) do nothing;

create or replace function public.save_worth_it_theme_library(p_theme jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
    v_user_id uuid := auth.uid();
    v_name text;
    v_theme jsonb;
    v_primary text;
    v_secondary text;
    v_hover text;
    v_header text;
    v_existing uuid;
    v_saved public.worth_it_user_theme_library%rowtype;
    v_count integer;
begin
    if v_user_id is null then
        raise exception 'Authentication required' using errcode = '28000';
    end if;
    if p_theme is null or pg_catalog.jsonb_typeof(p_theme) is distinct from 'object' then
        raise exception 'A Custom Theme object is required' using errcode = '22023';
    end if;
    if not private.worth_it_can_save_custom_theme() then
        raise exception 'Premium Lite or Premium access is required to save a Custom Theme' using errcode = '42501';
    end if;

    v_name := pg_catalog.left(pg_catalog.btrim(coalesce(p_theme ->> 'name', 'My theme')), 24);
    v_primary := pg_catalog.upper(coalesce(p_theme ->> 'primary', ''));
    v_secondary := pg_catalog.upper(coalesce(p_theme ->> 'secondary', ''));
    v_hover := pg_catalog.upper(coalesce(p_theme ->> 'hover', ''));
    v_header := pg_catalog.upper(coalesce(p_theme ->> 'header', ''));
    v_theme := p_theme || pg_catalog.jsonb_build_object('name', v_name);

    if v_name = '' then
        raise exception 'Theme name cannot be empty' using errcode = '22023';
    end if;
    if v_primary !~ '^#[0-9A-F]{6}$'
       or v_secondary !~ '^#[0-9A-F]{6}$'
       or v_hover !~ '^#[0-9A-F]{6}$'
       or v_header !~ '^#[0-9A-F]{6}$' then
        raise exception 'Custom Theme contains invalid colours' using errcode = '22023';
    end if;

    -- Serialize per-user count checks so simultaneous saves cannot exceed the cap.
    perform pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtextextended(v_user_id::text, 0)
    );

    select id into v_existing
      from public.worth_it_user_theme_library
     where user_id = v_user_id and theme_name = v_name
     for update;

    select pg_catalog.count(*)::integer into v_count
      from public.worth_it_user_theme_library
     where user_id = v_user_id;

    if v_existing is null and v_count >= 24 then
        raise exception 'Your theme library is full. Remove a saved theme before adding another.' using errcode = '54000';
    end if;

    insert into public.worth_it_user_theme_library (
        user_id, theme_name, theme_data, updated_at
    ) values (
        v_user_id, v_name, v_theme, pg_catalog.now()
    )
    on conflict (user_id, theme_name) do update set
        theme_data = excluded.theme_data,
        updated_at = excluded.updated_at
    returning * into v_saved;

    return pg_catalog.jsonb_build_object(
        'id', v_saved.id,
        'user_id', v_saved.user_id,
        'theme_name', v_saved.theme_name,
        'theme_data', v_saved.theme_data,
        'created_at', v_saved.created_at,
        'updated_at', v_saved.updated_at
    );
end;
$$;

revoke all on function public.save_worth_it_theme_library(jsonb) from public, anon;
grant execute on function public.save_worth_it_theme_library(jsonb) to authenticated;

notify pgrst, 'reload schema';

commit;

       or v_header !~ '^#[0-9A-F]{6}
-- existing active-theme row. Expiry removes local boot/cache state, not this record.
insert into public.worth_it_user_theme_library (
    user_id, theme_name, theme_data, created_at, updated_at
)
select
    current_theme.user_id,
    current_theme.theme_name,
    pg_catalog.jsonb_build_object(
        'name', current_theme.theme_name,
        'primary', current_theme.primary_color,
        'secondary', current_theme.secondary_color,
        'hover', current_theme.hover_color,
        'header', current_theme.header_color
    ) || coalesce(current_theme.theme_config, '{}'::jsonb),
    current_theme.updated_at,
    current_theme.updated_at
from public.worth_it_user_themes as current_theme
on conflict (user_id, theme_name) do nothing;

create or replace function public.save_worth_it_theme_library(p_theme jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
    v_user_id uuid := auth.uid();
    v_name text;
    v_theme jsonb;
    v_primary text;
    v_secondary text;
    v_hover text;
    v_header text;
    v_existing uuid;
    v_saved public.worth_it_user_theme_library%rowtype;
    v_count integer;
begin
    if v_user_id is null then
        raise exception 'Authentication required' using errcode = '28000';
    end if;
    if p_theme is null or pg_catalog.jsonb_typeof(p_theme) is distinct from 'object' then
        raise exception 'A Custom Theme object is required' using errcode = '22023';
    end if;
    if not private.worth_it_can_save_custom_theme() then
        raise exception 'Premium Lite or Premium access is required to save a Custom Theme' using errcode = '42501';
    end if;

    v_name := pg_catalog.left(pg_catalog.btrim(coalesce(p_theme ->> 'name', 'My theme')), 24);
    v_primary := pg_catalog.upper(coalesce(p_theme ->> 'primary', ''));
    v_secondary := pg_catalog.upper(coalesce(p_theme ->> 'secondary', ''));
    v_hover := pg_catalog.upper(coalesce(p_theme ->> 'hover', ''));
    v_header := pg_catalog.upper(coalesce(p_theme ->> 'header', ''));
    v_theme := p_theme || pg_catalog.jsonb_build_object('name', v_name);

    if v_name = '' then
        raise exception 'Theme name cannot be empty' using errcode = '22023';
    end if;
    if v_primary !~ '^#[0-9A-F]{6}$'
       or v_secondary !~ '^#[0-9A-F]{6}$'
       or v_hover !~ '^#[0-9A-F]{6}$'
       or v_header !~ '^#[0-9A-F]{6}$' then
        raise exception 'Custom Theme contains invalid colours' using errcode = '22023';
    end if;

    -- Serialize per-user count checks so simultaneous saves cannot exceed the cap.
    perform pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtextextended(v_user_id::text, 0)
    );

    select id into v_existing
      from public.worth_it_user_theme_library
     where user_id = v_user_id and theme_name = v_name
     for update;

    select pg_catalog.count(*)::integer into v_count
      from public.worth_it_user_theme_library
     where user_id = v_user_id;

    if v_existing is null and v_count >= 24 then
        raise exception 'Your theme library is full. Remove a saved theme before adding another.' using errcode = '54000';
    end if;

    insert into public.worth_it_user_theme_library (
        user_id, theme_name, theme_data, updated_at
    ) values (
        v_user_id, v_name, v_theme, pg_catalog.now()
    )
    on conflict (user_id, theme_name) do update set
        theme_data = excluded.theme_data,
        updated_at = excluded.updated_at
    returning * into v_saved;

    return pg_catalog.jsonb_build_object(
        'id', v_saved.id,
        'user_id', v_saved.user_id,
        'theme_name', v_saved.theme_name,
        'theme_data', v_saved.theme_data,
        'created_at', v_saved.created_at,
        'updated_at', v_saved.updated_at
    );
end;
$$;

revoke all on function public.save_worth_it_theme_library(jsonb) from public, anon;
grant execute on function public.save_worth_it_theme_library(jsonb) to authenticated;

notify pgrst, 'reload schema';

commit;
 then
        raise exception 'Saved theme name or required colours are invalid'
            using errcode = '22023';
    end if;

    -- Keep the display name and the exported JSON representation consistent.
    new.theme_name := v_name;
    new.theme_data := new.theme_data || pg_catalog.jsonb_build_object(
        'name', v_name,
        'primary', v_primary,
        'secondary', v_secondary,
        'hover', v_hover,
        'header', v_header
    );

    if tg_op = 'UPDATE' then
        if new.user_id is distinct from old.user_id then
            raise exception 'A saved theme cannot be transferred to another account'
                using errcode = '42501';
        end if;
        return new;
    end if;

    perform pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtextextended(v_user_id::text, 0)
    );

    -- A same-name upsert updates an existing slot, even when the library is full.
    select exists (
        select 1
          from public.worth_it_user_theme_library
         where user_id = v_user_id
           and theme_name = v_name
    ) into v_existing;

    if not v_existing then
        select pg_catalog.count(*)::integer
          into v_count
          from public.worth_it_user_theme_library
         where user_id = v_user_id;

        if v_count >= 24 then
            raise exception 'Your theme library is full. Remove a saved theme before adding another.'
                using errcode = '54000';
        end if;
    end if;

    return new;
end;
$;

revoke all on function private.worth_it_guard_theme_library_write() from public, anon, authenticated;
drop trigger if exists worth_it_user_theme_library_guard_write
    on public.worth_it_user_theme_library;
create trigger worth_it_user_theme_library_guard_write
    before insert or update on public.worth_it_user_theme_library
    for each row execute function private.worth_it_guard_theme_library_write();

-- Migrate each existing saved theme into the new library without deleting the
-- existing active-theme row. Expiry removes local boot/cache state, not this record.
insert into public.worth_it_user_theme_library (
    user_id, theme_name, theme_data, created_at, updated_at
)
select
    current_theme.user_id,
    current_theme.theme_name,
    pg_catalog.jsonb_build_object(
        'name', current_theme.theme_name,
        'primary', current_theme.primary_color,
        'secondary', current_theme.secondary_color,
        'hover', current_theme.hover_color,
        'header', current_theme.header_color
    ) || coalesce(current_theme.theme_config, '{}'::jsonb),
    current_theme.updated_at,
    current_theme.updated_at
from public.worth_it_user_themes as current_theme
on conflict (user_id, theme_name) do nothing;

create or replace function public.save_worth_it_theme_library(p_theme jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
    v_user_id uuid := auth.uid();
    v_name text;
    v_theme jsonb;
    v_primary text;
    v_secondary text;
    v_hover text;
    v_header text;
    v_existing uuid;
    v_saved public.worth_it_user_theme_library%rowtype;
    v_count integer;
begin
    if v_user_id is null then
        raise exception 'Authentication required' using errcode = '28000';
    end if;
    if p_theme is null or pg_catalog.jsonb_typeof(p_theme) is distinct from 'object' then
        raise exception 'A Custom Theme object is required' using errcode = '22023';
    end if;
    if not private.worth_it_can_save_custom_theme() then
        raise exception 'Premium Lite or Premium access is required to save a Custom Theme' using errcode = '42501';
    end if;

    v_name := pg_catalog.left(pg_catalog.btrim(coalesce(p_theme ->> 'name', 'My theme')), 24);
    v_primary := pg_catalog.upper(coalesce(p_theme ->> 'primary', ''));
    v_secondary := pg_catalog.upper(coalesce(p_theme ->> 'secondary', ''));
    v_hover := pg_catalog.upper(coalesce(p_theme ->> 'hover', ''));
    v_header := pg_catalog.upper(coalesce(p_theme ->> 'header', ''));
    v_theme := p_theme || pg_catalog.jsonb_build_object('name', v_name);

    if v_name = '' then
        raise exception 'Theme name cannot be empty' using errcode = '22023';
    end if;
    if v_primary !~ '^#[0-9A-F]{6}$'
       or v_secondary !~ '^#[0-9A-F]{6}$'
       or v_hover !~ '^#[0-9A-F]{6}$'
       or v_header !~ '^#[0-9A-F]{6}$' then
        raise exception 'Custom Theme contains invalid colours' using errcode = '22023';
    end if;

    -- Serialize per-user count checks so simultaneous saves cannot exceed the cap.
    perform pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtextextended(v_user_id::text, 0)
    );

    select id into v_existing
      from public.worth_it_user_theme_library
     where user_id = v_user_id and theme_name = v_name
     for update;

    select pg_catalog.count(*)::integer into v_count
      from public.worth_it_user_theme_library
     where user_id = v_user_id;

    if v_existing is null and v_count >= 24 then
        raise exception 'Your theme library is full. Remove a saved theme before adding another.' using errcode = '54000';
    end if;

    insert into public.worth_it_user_theme_library (
        user_id, theme_name, theme_data, updated_at
    ) values (
        v_user_id, v_name, v_theme, pg_catalog.now()
    )
    on conflict (user_id, theme_name) do update set
        theme_data = excluded.theme_data,
        updated_at = excluded.updated_at
    returning * into v_saved;

    return pg_catalog.jsonb_build_object(
        'id', v_saved.id,
        'user_id', v_saved.user_id,
        'theme_name', v_saved.theme_name,
        'theme_data', v_saved.theme_data,
        'created_at', v_saved.created_at,
        'updated_at', v_saved.updated_at
    );
end;
$$;

revoke all on function public.save_worth_it_theme_library(jsonb) from public, anon;
grant execute on function public.save_worth_it_theme_library(jsonb) to authenticated;

notify pgrst, 'reload schema';

commit;
