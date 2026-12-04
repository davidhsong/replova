-- Summarize the full location history before the API applies its response row limit.
create function public.review_center_summary(p_actor uuid, p_location uuid)
returns table(total bigint, unreplied bigint, urgent bigint, positive bigint,
              rated bigint, average numeric, this_month bigint)
language sql stable security invoker set search_path = '' as $$
  select count(r.id), count(r.id) filter (where r.status <> 'replied'),
    count(r.id) filter (where r.status <> 'replied' and r.rating <= 2),
    count(r.id) filter (where r.rating >= 4),
    count(r.rating) filter (where r.review_timestamp >= extract(epoch from now() - interval '90 days')),
    avg(r.rating) filter (where r.review_timestamp >= extract(epoch from now() - interval '90 days')),
    count(r.id) filter (where r.review_timestamp >= extract(epoch from date_trunc('month', now(), coalesce(l.pilot_timezone, 'UTC'))))
  from public.accounts a
  join public.restaurants l on l.owner_email = a.owner_email and l.id = p_location
  left join public.reviews r on r.restaurant_id = l.id
  where a.auth_user_id = p_actor
  group by l.id
$$;
revoke all on function public.review_center_summary(uuid,uuid) from public, anon, authenticated;
grant execute on function public.review_center_summary(uuid,uuid) to service_role;

create function public.review_center_intelligence(p_actor uuid, p_location uuid)
returns table(keywords text[], mentions text[], sentiment double precision, weeks jsonb, competitors boolean)
language sql stable security invoker set search_path = '' as $$
  with site as (
    select l.id from public.accounts a join public.restaurants l on l.owner_email = a.owner_email
    where l.id = p_location and a.auth_user_id = p_actor and a.plan in ('growth','agency')
  ), recent as (
    select r.review_timestamp, r.keywords, r.staff_mentions, r.sentiment_label, r.sentiment_score
    from public.reviews r join site s on s.id=r.restaurant_id
    where r.review_timestamp >= extract(epoch from now() - interval '30 days')
  ), weekly as (
    select date_trunc('week',to_timestamp(review_timestamp) at time zone 'UTC')::date as week,
      avg(sentiment_score) as score from recent where sentiment_score is not null group by 1
  )
  select array(select k from recent cross join lateral unnest(keywords) k where trim(k)<>'' group by k order by count(*) desc,k limit 8),
    array(select n from recent cross join lateral unnest(staff_mentions) n where sentiment_label='positive' and trim(n)<>'' group by n order by count(*) desc,n limit 8),
    (select avg(sentiment_score) from recent),
    coalesce((select jsonb_agg(jsonb_build_object('week',week,'score',score) order by week) from weekly),'[]'::jsonb),
    exists(select from public.competitors c where c.restaurant_id=site.id)
  from site
$$;
revoke all on function public.review_center_intelligence(uuid,uuid) from public, anon, authenticated;
grant execute on function public.review_center_intelligence(uuid,uuid) to service_role;
