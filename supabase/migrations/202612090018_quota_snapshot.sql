-- Capture new submissions' department for quota accounting; existing facts remain unchanged.
alter table public.requests add column department_id_snapshot uuid references public.departments;
create function public.capture_submission_department() returns trigger language plpgsql security definer set search_path='' as $$begin
 if old.submitted_at is null and new.submitted_at is not null then
  select department_id into new.department_id_snapshot from public.profiles where id=new.requester_id;
 elsif old.submitted_at is not null and new.department_id_snapshot is distinct from old.department_id_snapshot then
  raise exception 'Departemen saat pengajuan bersifat tetap';
 end if;return new;
end$$;
create trigger submission_department before update on public.requests for each row execute function public.capture_submission_department();
revoke all on function public.capture_submission_department() from public,anon,authenticated;
do $$declare definition text;begin
 select pg_get_functiondef('public.policy_issues(uuid,jsonb,text,text)'::regprocedure) into definition;
 definition:=replace(definition,'select department_id into owner_dept from public.profiles where id=r.requester_id;','select coalesce(r.department_id_snapshot,department_id) into owner_dept from public.profiles where id=r.requester_id;');
 definition:=replace(definition,'where p.department_id=owner_dept','where coalesce(x.department_id_snapshot,p.department_id)=owner_dept');
 execute definition;
 select pg_get_functiondef('public.grafis_command_v03(text,jsonb)'::regprocedure) into definition;
 definition:=replace(definition,'(select department_id::text from public.profiles where id=r.requester_id)','(select coalesce(r.department_id_snapshot,department_id)::text from public.profiles where id=r.requester_id)');
 execute definition;
end$$;
