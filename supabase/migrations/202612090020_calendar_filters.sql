alter function public.calendar_events(timestamptz,timestamptz) rename to calendar_events_unfiltered;
create function public.calendar_events(start_at timestamptz,end_at timestamptz,filters jsonb default '{}') returns setof jsonb language sql stable security definer set search_path='' as $$
 with allowed as materialized(select v->>'id' id from public.filtered_requests(case when public.is_staff() then 'all' else 'mine' end,filters) x(v))
 select event from public.calendar_events_unfiltered(start_at,end_at) x(event) join allowed a on a.id=event->>'request_id'
$$;
revoke all on function public.calendar_events_unfiltered(timestamptz,timestamptz) from public,anon,authenticated;
revoke all on function public.calendar_events(timestamptz,timestamptz,jsonb) from public,anon;
grant execute on function public.calendar_events(timestamptz,timestamptz,jsonb) to authenticated;
