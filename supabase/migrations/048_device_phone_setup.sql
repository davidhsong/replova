begin;
alter table public.tap_device_setups
 add column phone_digest text unique,
 add column phone_expires timestamptz;

create function public.tap_device_phone_redeem(p_handoff text,p_phone text,p_user uuid)
returns text language plpgsql set search_path='' as $$
declare d public.tap_device_setups; owner_id uuid;
begin
 select * into d from public.tap_device_setups where handoff_digest=p_handoff for update;
 if not found or d.handoff_expires is null or d.handoff_expires<=now() or d.verified_at is not null then return 'unavailable'; end if;
 if d.claim_digest is not null then return 'packaged'; end if;
 select a.auth_user_id into owner_id
 from public.business_workspaces w join public.accounts a on a.id=w.account_id
 join public.restaurants l on l.workspace_id=w.id
 where w.id=d.workspace_id and w.status='active' and l.id=d.location_id and l.active;
 if owner_id is null or (p_user is not null and owner_id<>p_user) then return 'unavailable'; end if;
 update public.tap_device_setups set handoff_digest=null,handoff_expires=null,
  phone_digest=p_phone,phone_expires=now()+interval '30 minutes',
  test_digest=null,test_expires=null,test_user=null,observed_at=null
 where id=d.id;
 return 'phone';
end $$;

-- Scope the NFC receipt and confirmation to the phone session and its current
-- challenge. Lock the row so replacement QR codes revoke the old phone atomically.
create function public.tap_device_phone_test(p_phone text,p_test text,p_tapped uuid,p_confirm boolean)
returns text language plpgsql set search_path='' as $$
declare d public.tap_device_setups; owner_id uuid;
begin
 select * into d from public.tap_device_setups where phone_digest=p_phone
  and phone_expires>now() and test_digest=p_test and claim_digest is null for update;
 if not found then return null; end if;
 select a.auth_user_id into owner_id
 from public.business_workspaces w join public.accounts a on a.id=w.account_id
 join public.restaurants l on l.workspace_id=w.id and l.id=d.location_id
 where w.id=d.workspace_id and w.status='active' and l.active;
 if owner_id is null or d.test_user is distinct from owner_id then return null; end if;
 if p_confirm then
  if d.id<>p_tapped then return null; end if;
  return public.tap_device_confirm(d.workspace_id,owner_id,p_test)::text;
 end if;
 return public.tap_device_observe(owner_id,p_test,p_tapped);
end $$;

revoke all on function public.tap_device_phone_redeem(text,text,uuid),
 public.tap_device_phone_test(text,text,uuid,boolean) from public,anon,authenticated;
grant execute on function public.tap_device_phone_redeem(text,text,uuid),
 public.tap_device_phone_test(text,text,uuid,boolean) to service_role;
commit;
