begin;
create function public.tap_edit_device(p_workspace uuid,p_from uuid,p_location uuid,p_device uuid,p_name text,p_placement text)
returns boolean language plpgsql set search_path='' as $$
declare current_device public.tap_placards; spot uuid; target_name text;
begin
 if coalesce(length(btrim(p_name)),0) not between 1 and 100
    or coalesce(length(btrim(p_placement)),0) not between 1 and 100 then return false; end if;
 select d.* into current_device from public.tap_placards d
 join public.restaurants l on l.id=d.location_id
 where d.id=p_device and l.id=p_from and l.workspace_id=p_workspace and l.active and d.revoked_at is null
 for update of d;
 if not found then return false; end if;
 perform 1 from public.restaurants where id=p_location and workspace_id=p_workspace and active for share;
 if not found then return false; end if;
 insert into public.tap_placements(location_id,name) values(p_location,btrim(p_placement))
 on conflict(location_id,lower(name)) do update set name=tap_placements.name
 returning id,name into spot,target_name;
 if p_from<>p_location then
  -- A form opened at the prior location cannot be submitted as feedback for the new one.
  update public.tap_encounters set expires_at=least(expires_at,clock_timestamp())
   where placard_id=p_device and not consumed and expires_at>clock_timestamp();
 end if;
 update public.tap_placards set device_name=btrim(p_name),location_id=p_location,placement_id=spot,placement=target_name where id=p_device;
 update public.tap_device_setups set location_id=p_location,placement=target_name
 where id=p_device and workspace_id=p_workspace and verified_at is not null;
 return true;
end $$;
revoke all on function public.tap_edit_device(uuid,uuid,uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.tap_edit_device(uuid,uuid,uuid,uuid,text,text) to service_role;
commit;
