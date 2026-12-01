begin;

-- Before confirmation, the permanent public ID is reserved here. Only the
-- confirmation transaction adds it to the registry used by customer feedback.
create table public.tap_device_setups (
 id uuid primary key default gen_random_uuid(),
 product text not null check (product in ('Tap','Dot')),
 claim_digest text unique,
 workspace_id uuid references public.business_workspaces on delete cascade,
 location_id uuid references public.restaurants on delete cascade,
 placement text check (length(btrim(placement)) between 1 and 100),
 written_at timestamptz,
 verified_at timestamptz,
 handoff_digest text unique,
 handoff_expires timestamptz,
 test_digest text unique,
 test_user uuid,
 test_expires timestamptz,
 observed_at timestamptz,
 created_at timestamptz not null default now(),
 check ((workspace_id is null) = (location_id is null)),
 check ((location_id is null) = (placement is null))
);
create index tap_device_setups_workspace on public.tap_device_setups(workspace_id,created_at desc)
 where location_id is not null and verified_at is null;
create table public.tap_device_claim_limits (
 account_id uuid primary key references public.accounts on delete cascade,
 starts_at timestamptz not null,
 attempts int not null
);
alter table public.tap_device_setups enable row level security;
alter table public.tap_device_claim_limits enable row level security;
revoke all on public.tap_device_setups,public.tap_device_claim_limits from public,anon,authenticated;
grant all on public.tap_device_setups,public.tap_device_claim_limits to service_role;

create function public.tap_device_lookup(p_account uuid,p_workspaces uuid[],p_claim text)
returns table(id uuid,product text) language plpgsql set search_path='' as $$
declare hits int;
begin
 insert into public.tap_device_claim_limits(account_id,starts_at,attempts)
 values(p_account,now(),1) on conflict(account_id) do update set
 attempts=case when tap_device_claim_limits.starts_at <= now()-interval '10 minutes' then 1 else least(tap_device_claim_limits.attempts+1,11) end,
 starts_at=case when tap_device_claim_limits.starts_at <= now()-interval '10 minutes' then now() else tap_device_claim_limits.starts_at end
 returning attempts into hits;
 if hits>10 then return query select null::uuid,null::text; return; end if;
 return query select d.id,d.product from public.tap_device_setups d
  where d.claim_digest=p_claim and (d.workspace_id is null or d.workspace_id=any(p_workspaces));
end $$;

create function public.tap_device_save(p_workspace uuid,p_workspaces uuid[],p_location uuid,p_request uuid,p_claim text,p_product text,p_placement text)
returns uuid language plpgsql set search_path='' as $$
declare d public.tap_device_setups;
begin
 if not exists(select 1 from public.restaurants l join public.business_workspaces w on w.id=l.workspace_id
   where l.id=p_location and l.active and w.id=p_workspace and w.status='active')
  or coalesce(length(btrim(p_placement)),0) not between 1 and 100 then return null; end if;
 if p_claim is not null then
  select * into d from public.tap_device_setups where claim_digest=p_claim for update;
  if not found then return null; end if;
  if d.workspace_id is not null then
   return case when d.workspace_id=any(p_workspaces) then d.id else null end;
  end if;
  update public.tap_device_setups set workspace_id=p_workspace,location_id=p_location,placement=btrim(p_placement)
   where id=d.id;
  return d.id;
 end if;
 if p_product is null or p_product not in ('Tap','Dot') then return null; end if;
 insert into public.tap_device_setups(id,product,workspace_id,location_id,placement)
  values(p_request,p_product,p_workspace,p_location,btrim(p_placement))
  on conflict(id) do nothing;
 select * into d from public.tap_device_setups where id=p_request;
 return case when d.workspace_id=p_workspace and d.claim_digest is null then d.id else null end;
end $$;

create function public.tap_device_redeem(p_workspaces uuid[],p_digest text)
returns uuid language sql set search_path='' as $$
 update public.tap_device_setups set handoff_digest=null,handoff_expires=null
 where handoff_digest=p_digest and handoff_expires>now() and verified_at is null
  and workspace_id=any(p_workspaces)
  and exists(select 1 from public.restaurants l where l.id=location_id and l.active and l.workspace_id=tap_device_setups.workspace_id)
 returning id
$$;

-- A matching GET records an observation. A new challenge clears previous
-- observations. Confirmation requires the same signed-in user and browser.
create function public.tap_device_observe(p_user uuid,p_digest text,p_tapped uuid)
returns text language plpgsql set search_path='' as $$
declare d public.tap_device_setups;
begin
 select * into d from public.tap_device_setups where test_digest=p_digest and test_user=p_user
  and exists(select 1 from public.restaurants l join public.business_workspaces w on w.id=l.workspace_id
   join public.accounts a on a.id=w.account_id
   where l.id=location_id and l.active and w.id=tap_device_setups.workspace_id and w.status='active' and a.auth_user_id=p_user)
  for update;
 if not found or d.verified_at is not null then return null; end if;
 if d.test_expires<=now() then return 'expired'; end if;
 if d.id<>p_tapped then
  update public.tap_device_setups set observed_at=null where id=d.id;
  return 'wrong';
 end if;
 update public.tap_device_setups set observed_at=now() where id=d.id;
 return 'matched';
end $$;

create function public.tap_device_confirm(p_workspace uuid,p_user uuid,p_digest text)
returns uuid language plpgsql set search_path='' as $$
declare d public.tap_device_setups; spot uuid;
begin
 select * into d from public.tap_device_setups
  where workspace_id=p_workspace and test_user=p_user and test_digest=p_digest for update;
 if not found then return null; end if;
 if d.verified_at is not null then return d.id; end if;
 if d.test_expires<=now() or d.observed_at is null then return null; end if;
 perform 1 from public.restaurants l join public.business_workspaces w on w.id=l.workspace_id
  where l.id=d.location_id and l.active and w.id=d.workspace_id and w.status='active' for share of l,w;
 if not found then return null; end if;
 insert into public.tap_placements(location_id,name) values(d.location_id,d.placement)
  on conflict(location_id,lower(name)) do update set name=tap_placements.name returning id into spot;
 insert into public.tap_placards(id,location_id,device_name,product_type,placement_id,placement)
  values(d.id,d.location_id,'Replova ' || d.product,d.product,spot,d.placement);
 update public.tap_device_setups set verified_at=now(),handoff_digest=null,handoff_expires=null where id=d.id;
 return d.id;
end $$;

revoke all on function public.tap_device_lookup(uuid,uuid[],text),public.tap_device_save(uuid,uuid[],uuid,uuid,text,text,text),
 public.tap_device_redeem(uuid[],text),public.tap_device_observe(uuid,text,uuid),public.tap_device_confirm(uuid,uuid,text)
 from public,anon,authenticated;
grant execute on function public.tap_device_lookup(uuid,uuid[],text),public.tap_device_save(uuid,uuid[],uuid,uuid,text,text,text),
 public.tap_device_redeem(uuid[],text),public.tap_device_observe(uuid,text,uuid),public.tap_device_confirm(uuid,uuid,text)
 to service_role;
commit;
