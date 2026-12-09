create function public.is_owner_request(rid uuid) returns boolean language sql stable security definer set search_path='' as $$select public.active_role() is not null and exists(select 1 from public.requests where id=rid and requester_id=auth.uid())$$;
drop policy units_read on public.content_units;
drop policy references_read on public.brief_references;
create policy units_read on public.content_units for select to authenticated using(public.is_owner_request(request_id));
create policy references_read on public.brief_references for select to authenticated using(public.is_owner_request(request_id));
-- Read only through a projection that never exposes unsent edits or other members' KPI snapshots.
revoke select on public.requests from authenticated;
create or replace function public.list_requests() returns setof jsonb language sql stable security definer set search_path='' as $$
 select (to_jsonb(r)-'first_review_pic_id'-'accepted_pic_id')||jsonb_build_object('brief',case when r.requester_id=auth.uid() then r.brief else r.submitted_brief end,'title',case when r.requester_id=auth.uid() then coalesce(r.brief->>'title',r.title) else r.submitted_brief->>'title' end) from public.requests r where public.can_read_request(r.id) order by r.updated_at desc,r.id$$;
create function public.get_kpi(member_id uuid,period_start timestamptz,period_end timestamptz) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;begin
 if not public.is_staff() or (public.active_role()<>'super_admin' and member_id<>auth.uid()) or period_end<=period_start then raise exception 'KPI tidak diizinkan' using errcode='42501';end if;
 select jsonb_build_object(
 'completed_pic',(select count(*) from public.requests r where r.accepted_pic_id=member_id and r.status='COMPLETED' and r.accepted_at>=period_start and r.accepted_at<period_end),
 'participation',(select count(distinct a.request_id) from public.acceptance_members a join public.requests r on r.id=a.request_id where a.member_id=get_kpi.member_id and r.status='COMPLETED' and r.accepted_at>=period_start and r.accepted_at<period_end),
 'first_on_time',(select count(*) from public.requests r where r.first_review_pic_id=member_id and r.first_review_at>=period_start and r.first_review_at<period_end and r.first_review_at<=r.original_agreed_due_at),
 'first_sample',(select count(*) from public.requests r where r.first_review_pic_id=member_id and r.first_review_at>=period_start and r.first_review_at<period_end and r.original_agreed_due_at is not null),
 'final_on_time',(select count(*) from public.requests r where r.accepted_pic_id=member_id and r.status='COMPLETED' and r.accepted_at>=period_start and r.accepted_at<period_end and r.accepted_at<=r.accepted_due_at),
 'final_sample',(select count(*) from public.requests r where r.accepted_pic_id=member_id and r.status='COMPLETED' and r.accepted_at>=period_start and r.accepted_at<period_end and r.accepted_due_at is not null),
 'median_hours',(select percentile_cont(0.5) within group(order by extract(epoch from (r.first_review_at-r.first_started_at))/3600) from public.requests r where r.first_review_pic_id=member_id and r.first_review_at>=period_start and r.first_review_at<period_end and r.first_started_at is not null),
 'revision_rounds',(select count(*) from public.review_decisions d join public.requests r on r.id=d.request_id where d.decision='revision' and r.first_review_pic_id=member_id and r.first_review_at>=period_start and r.first_review_at<period_end),
 'review_wait_hours',(select coalesce(sum(extract(epoch from (coalesce(d.decided_at,now())-v.published_at))/3600),0) from public.review_versions v join public.requests r on r.id=v.request_id left join public.review_decisions d on d.review_version_id=v.id where r.first_review_pic_id=member_id and r.first_review_at>=period_start and r.first_review_at<period_end)
 ) into result;return result;
end$$;
revoke all on function public.is_owner_request(uuid),public.get_kpi(uuid,timestamptz,timestamptz) from public,anon;
grant execute on function public.is_owner_request(uuid),public.get_kpi(uuid,timestamptz,timestamptz) to authenticated;
