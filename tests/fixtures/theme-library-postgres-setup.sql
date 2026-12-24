-- Seed a pre-existing account theme before the Theme Library migration.
-- The migration must carry this design forward without deleting the active row.
insert into public.worth_it_user_themes (
    user_id, theme_name, primary_color, secondary_color, hover_color,
    header_color, theme_config, updated_at
) values (
    '22222222-2222-4222-8222-222222222222',
    'Legacy theme',
    '#112233',
    '#223344',
    '#334455',
    '#445566',
    '{"background":"#080D1A","surface":"#141D30","fontFamily":"inter"}'::jsonb,
    now()
)
on conflict (user_id) do update set
    theme_name = excluded.theme_name,
    primary_color = excluded.primary_color,
    secondary_color = excluded.secondary_color,
    hover_color = excluded.hover_color,
    header_color = excluded.header_color,
    theme_config = excluded.theme_config,
    updated_at = excluded.updated_at;
