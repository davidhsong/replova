import assert from 'node:assert/strict'
import test from 'node:test'
import { createDatabase } from './helpers/pilotDatabase'

test('owner email changes require authorization and preserve stable ownership', async () => {
  const db = await createDatabase(57)
  try {
    await db.exec('alter table auth.users add column email_change_confirm_status smallint default 0')
    await assert.doesNotReject(db.exec(`
      do $test$
      declare
        owner_id uuid := gen_random_uuid();
        other_id uuid := gen_random_uuid();
        account_id uuid;
        workspace_id uuid;
        location_id uuid;
        old_email text := owner_id::text || '@example.test';
        new_email text := 'new-' || old_email;
        other_email text := other_id::text || '@example.test';
      begin
        insert into auth.users(id,email,email_confirmed_at) values(owner_id,old_email,now()),(other_id,other_email,now());
        insert into public.accounts(owner_email,auth_user_id) values(old_email,owner_id) returning id into account_id;
        insert into public.accounts(owner_email,auth_user_id) values(other_email,other_id);
        insert into public.business_workspaces(account_id,name) values(account_id,'Rollback test') returning id into workspace_id;
        insert into public.restaurants(owner_email,workspace_id,name) values(old_email,workspace_id,'Rollback test') returning id into location_id;
        update auth.users set email_change_confirm_status=1 where id=owner_id;
        begin
          update auth.users set email=new_email where id=owner_id;
          raise exception 'Unprepared email change was allowed';
        exception when raise_exception then
          if SQLERRM <> 'owner_email_change_not_authorized' then raise; end if;
        end;
        if not public.prepare_owner_email_change(owner_id,new_email) then raise exception 'Could not prepare'; end if;
        if public.prepare_owner_email_change(owner_id,other_email) then raise exception 'Cooldown can be bypassed'; end if;
        update auth.users set email_change_confirm_status=0 where id=owner_id;
        begin
          update auth.users set email=new_email where id=owner_id;
          raise exception 'Email changed without both confirmations';
        exception when raise_exception then
          if SQLERRM <> 'owner_email_requires_both_confirmations' then raise; end if;
        end;
        update auth.users set email_change_confirm_status=1 where id=owner_id;
        update auth.users set email=new_email where id=owner_id;
        if (select a.owner_email from public.accounts a where a.id=account_id) is distinct from new_email
          or (select r.owner_email from public.restaurants r where r.id=location_id) is distinct from new_email
          or (select a.owner_email from public.accounts a where a.auth_user_id=other_id) is distinct from other_email
          or exists(select 1 from public.owner_email_change_requests q where q.auth_user_id=owner_id) then
          raise exception 'Ownership sync failed';
        end if;
        perform set_config('request.jwt.claim.sub',owner_id::text,true);
        perform set_config('request.jwt.claim.email',old_email,true);
        if not replova_private.owns_restaurant(location_id) then raise exception 'Stale JWT lost valid ownership'; end if;
        insert into public.restaurants(owner_email,name) values(old_email,'Recycled email fixture') returning id into location_id;
        if replova_private.owns_restaurant(location_id) then raise exception 'Stale JWT gained access to recycled email'; end if;
      end
      $test$;
    `))
  } finally {
    await db.close()
  }
})
