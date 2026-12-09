-- Fix internal function-label reference after v03 wrapper was renamed; retain history.
do $$declare definition text;begin
 select pg_get_functiondef('public.grafis_command_v03(text,jsonb)'::regprocedure) into definition;
 definition:=replace(definition,'grafis_command.responsibility','(payload->>''responsibility'')');
 execute definition;
 select pg_get_functiondef('public.policy_issues(uuid,jsonb,text,text)'::regprocedure) into definition;
 definition:=replace(definition,'select * into r from public.requests where id=rid;','select * into r from public.requests where id=rid; if r.policy_version_id is null and r.submitted_at is not null then return ''[]''::jsonb;end if;');
 execute definition;
end$$;
create function public.guard_policy_issues(rid uuid,operation text,issues jsonb,exceptions jsonb) returns void language plpgsql set search_path='' as $$declare issue jsonb;begin
 for issue in select * from jsonb_array_elements(issues) loop if issue->>'mode'='enforce' then if public.active_role()='super_admin' and length(coalesce(exceptions->>(issue->>'rule'),''))>=10 then insert into public.policy_exceptions(request_id,rule_code,reason,actor_id,action) values(rid,issue->>'rule',exceptions->>(issue->>'rule'),auth.uid(),operation);else raise exception 'Kebijakan %: %',issue->>'rule',issue->>'message';end if;end if;end loop;
end$$;
do $$declare definition text;begin
 select pg_get_functiondef('public.grafis_command_v03(text,jsonb)'::regprocedure) into definition;
 definition:=replace(definition,'issues:=public.policy_issues(r.id,r.submitted_brief,''queue'');','issues:=public.policy_issues(r.id,r.submitted_brief,''queue'');perform public.guard_policy_issues(r.id,action,issues,payload->''exceptions'');');
 execute definition;
end$$;
revoke all on function public.guard_policy_issues(uuid,text,jsonb,jsonb) from public,anon,authenticated;
