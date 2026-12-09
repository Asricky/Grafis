create table public.policy_exception_grants(id uuid primary key default gen_random_uuid(),request_id uuid not null references public.requests,rule_code text not null,operation text not null check(operation in ('submit','queue','revision')),request_row_version integer not null,reason text not null check(length(trim(reason))>=10),granted_by uuid not null references public.profiles,expires_at timestamptz not null default now()+interval '1 day',used_at timestamptz,created_at timestamptz not null default now());
alter table public.policy_exception_grants enable row level security;revoke all on public.policy_exception_grants from anon,authenticated;grant select on public.policy_exception_grants to authenticated;
create policy grant_read on public.policy_exception_grants for select to authenticated using(public.can_read_request(request_id));
alter function public.eskalasi_admin(text,jsonb) rename to eskalasi_admin_before_exceptions;
create function public.eskalasi_admin(action text,payload jsonb) returns jsonb language plpgsql security definer set search_path='' as $$declare r public.requests;target uuid;begin
 if public.active_role() is distinct from 'super_admin' then raise exception 'Hanya super admin' using errcode='42501';end if;
 if action='policy_exception' then
 select * into r from public.requests where id=(payload->>'request_id')::uuid for update;
 if not public.can_read_request(r.id) or r.status in ('COMPLETED','CANCELLED') or payload->>'rule_code' not in ('standardLead','liveReportLead','productionTarget','feedsSlideCap','designRevisionCap','copyRevisionCap','revisionCutoff','weeklyContentCap','triageResponse') then raise exception 'Pengecualian tidak valid';end if;
 insert into public.policy_exception_grants(request_id,rule_code,operation,request_row_version,reason,granted_by) values(r.id,payload->>'rule_code',payload->>'operation',r.row_version,trim(payload->>'reason'),auth.uid()) returning id into target;
 insert into public.audit_logs(actor_id,action,entity_id,reason,safe_payload) values(auth.uid(),'policy_exception_granted',r.id,trim(payload->>'reason'),jsonb_build_object('grant_id',target,'rule',payload->>'rule_code','operation',payload->>'operation'));
 return jsonb_build_object('id',target);
 end if;return public.eskalasi_admin_before_exceptions(action,payload);
end$$;
create or replace function public.guard_policy_issues(rid uuid,operation text,issues jsonb,exceptions jsonb) returns void language plpgsql set search_path='' as $$declare issue jsonb;g public.policy_exception_grants;version integer;begin
 select row_version into version from public.requests where id=rid;
 for issue in select * from jsonb_array_elements(issues) loop if issue->>'mode'='enforce' then
 select * into g from public.policy_exception_grants where request_id=rid and rule_code=issue->>'rule' and policy_exception_grants.operation=guard_policy_issues.operation and used_at is null and expires_at>now() and request_row_version=version-case when guard_policy_issues.operation='queue' then 1 else 0 end order by created_at limit 1 for update;
 if g.id is not null then update public.policy_exception_grants set used_at=now() where id=g.id;insert into public.policy_exceptions(request_id,rule_code,reason,actor_id,action) values(rid,issue->>'rule',g.reason,g.granted_by,operation);
 elsif public.active_role()='super_admin' and length(coalesce(exceptions->>(issue->>'rule'),''))>=10 then insert into public.policy_exceptions(request_id,rule_code,reason,actor_id,action) values(rid,issue->>'rule',exceptions->>(issue->>'rule'),auth.uid(),operation);
 else raise exception 'Kebijakan %: %',issue->>'rule',issue->>'message';end if;end if;end loop;
end$$;
do $$declare definition text;start_pos integer;end_pos integer;begin
 select pg_get_functiondef('public.grafis_command_v03(text,jsonb)'::regprocedure) into definition;
 start_pos:=position(' for issue in select * from jsonb_array_elements(issues) loop' in definition);end_pos:=position(' if action in (''responsibility'',''record_publication''' in definition);
 if start_pos=0 or end_pos<=start_pos then raise exception 'Unexpected command definition; inspect migration';end if;
 definition:=substring(definition from 1 for start_pos-1)||' perform public.guard_policy_issues(r.id,action,issues,payload->''exceptions'');'||substring(definition from end_pos);
 execute definition;
 -- Clarification can change Non-Content to Content; preserve first-submit week and serialize this case too.
 select pg_get_functiondef('public.policy_issues(uuid,jsonb,text,text)'::regprocedure) into definition;
 definition:=replace(definition,'key=''weeklyContentCap'' and r.submitted_at is null','key=''weeklyContentCap'' and (r.submitted_at is null or r.submitted_brief->>''content_kind_code'' is distinct from b->>''content_kind_code'')');
 definition:=replace(definition,'date_trunc(''week'',now() at time zone ''Asia/Jakarta'')','date_trunc(''week'',coalesce(r.submitted_at,now()) at time zone ''Asia/Jakarta'')');execute definition;
 select pg_get_functiondef('public.grafis_command_v03(text,jsonb)'::regprocedure) into definition;
 definition:=replace(definition,'if action=''submit'' then','if action=''submit'' then perform pg_advisory_xact_lock(hashtextextended(''grafis-quota:''||(select department_id::text from public.profiles where id=r.requester_id)||'':''||date_trunc(''week'',coalesce(r.submitted_at,now()) at time zone ''Asia/Jakarta'')::text,0));');execute definition;
end$$;
revoke all on function public.eskalasi_admin_before_exceptions(text,jsonb) from public,anon,authenticated;
revoke all on function public.eskalasi_admin(text,jsonb) from public,anon;
grant execute on function public.eskalasi_admin(text,jsonb) to authenticated;
