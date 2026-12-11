-- WonderWorld account progress.
-- One private save row per authenticated user; no access is granted to guests.
begin;

create table if not exists public.worth_it_wonderworld_progress (
    user_id uuid primary key references auth.users(id) on delete cascade,
    progress jsonb not null default
        '{"version":1,"discoveredItems":["water","fire","earth","air"],"discoveredRecipes":[],"savedExperiments":[]}'::jsonb,
    updated_at timestamptz not null default now(),
    constraint worth_it_wonderworld_progress_object
        check (jsonb_typeof(progress) = 'object'),
    constraint worth_it_wonderworld_progress_discoveries
        check (
            case
                when jsonb_typeof(progress -> 'discoveredItems') = 'array'
                    then jsonb_array_length(progress -> 'discoveredItems') between 4 and 54
                else false
            end
        ),
    constraint worth_it_wonderworld_progress_recipes
        check (
            case
                when jsonb_typeof(progress -> 'discoveredRecipes') = 'array'
                    then jsonb_array_length(progress -> 'discoveredRecipes') <= 50
                else false
            end
        ),
    constraint worth_it_wonderworld_progress_experiments
        check (
            case
                when jsonb_typeof(progress -> 'savedExperiments') = 'array'
                    then jsonb_array_length(progress -> 'savedExperiments') <= 60
                else false
            end
        ),
    constraint worth_it_wonderworld_progress_size
        check (octet_length(progress::text) <= 65536)
);

alter table public.worth_it_wonderworld_progress enable row level security;

revoke all privileges on table public.worth_it_wonderworld_progress from public, anon, authenticated;
grant select, insert, update on table public.worth_it_wonderworld_progress to authenticated;

drop policy if exists "WonderWorld users can read their own progress"
    on public.worth_it_wonderworld_progress;
create policy "WonderWorld users can read their own progress"
    on public.worth_it_wonderworld_progress
    for select
    to authenticated
    using ((select auth.uid()) = user_id);

drop policy if exists "WonderWorld users can create their own progress"
    on public.worth_it_wonderworld_progress;
create policy "WonderWorld users can create their own progress"
    on public.worth_it_wonderworld_progress
    for insert
    to authenticated
    with check ((select auth.uid()) = user_id);

drop policy if exists "WonderWorld users can update their own progress"
    on public.worth_it_wonderworld_progress;
create policy "WonderWorld users can update their own progress"
    on public.worth_it_wonderworld_progress
    for update
    to authenticated
    using ((select auth.uid()) = user_id)
    with check ((select auth.uid()) = user_id);

commit;
