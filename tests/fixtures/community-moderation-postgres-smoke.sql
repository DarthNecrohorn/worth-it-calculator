\\set ON_ERROR_STOP on
-- Admin applies a temporary mute; its audit row is recorded.
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
select set_config('request.jwt.claim.email','pedjasebez3545@gmail.com',false);
select public.admin_apply_worth_it_moderation(2,'mute','Repeated unwanted messages',3600,false,'Test note',1);
do $$
begin
  if not exists(select 1 from public.worth_it_moderation_actions where user_id='00000000-0000-4000-8000-000000000002' and action_type='mute' and revoked_at is null) then
    raise exception 'Mute action was not stored';
  end if;
  begin
    insert into public.worth_it_chat_messages(sender_user_id,conversation_id,body)
    values('00000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002','blocked message');
    raise exception 'Muted user was allowed to send chat';
  exception when insufficient_privilege then
    null;
  end;
end $$;

-- Revoke the mute, then apply a warning and verify acknowledgment lifecycle.
select public.admin_revoke_worth_it_moderation((select id from public.worth_it_moderation_actions where action_type='mute' limit 1),'Test revoke');
select public.admin_apply_worth_it_moderation(2,'warning','Please follow community rules',604800,false,'Warning test',1);
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',false);
select set_config('request.jwt.claim.email','member@example.test',false);
do $$
declare notice jsonb;
begin
  notice:=public.get_my_worth_it_moderation_notice();
  if notice->>'action_id' is null then raise exception 'Unacknowledged warning was not returned'; end if;
  if not (public.acknowledge_my_worth_it_warning((notice->>'action_id')::uuid)->>'success')::boolean then
    raise exception 'Warning acknowledgment failed';
  end if;
  if public.get_my_worth_it_moderation_notice()->>'action_id' is not null then
    raise exception 'Acknowledged warning was still returned';
  end if;
end $$;

-- Admin bans revoke active sessions and set Auth's banned_until.
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
select set_config('request.jwt.claim.email','pedjasebez3545@gmail.com',false);
select public.admin_apply_worth_it_moderation(2,'ban','Repeated serious violations',3600,false,'Ban test',1);
do $$
begin
  if exists(select 1 from auth.sessions where user_id='00000000-0000-4000-8000-000000000002') then
    raise exception 'Ban did not revoke existing sessions';
  end if;
  if not exists(select 1 from auth.users where id='00000000-0000-4000-8000-000000000002' and banned_until>now()) then
    raise exception 'Ban did not set Auth banned_until';
  end if;
end $$;

-- Feedback deletion is admin-only and returns a success marker.
select public.admin_delete_worth_it_feedback((select id from public.feedback limit 1));
do $$
begin
  if exists(select 1 from public.feedback) then raise exception 'Feedback delete did not remove the selected item'; end if;
end $$;
