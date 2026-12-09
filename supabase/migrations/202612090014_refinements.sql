-- Canonical labels are always derived server-side, including after a saved draft reload.
do $$declare definition text;begin
 select pg_get_functiondef('public.grafis_command_v03(text,jsonb)'::regprocedure) into definition;
 definition:=replace(definition,'b:=payload->''brief'';','b:=(payload->''brief'')-array[''program_name'',''format_label''];');
 execute definition;
end$$;
create or replace function public.operational_workload() returns setof jsonb language sql stable security definer set search_path='' as $$select jsonb_build_object('member_id',p.id,'name',p.full_name,'coordinator',(select count(distinct a.request_id) from public.operational_assignments a join public.requests r on r.id=a.request_id where a.member_id=p.id and a.responsibility='content_coordinator' and a.ended_at is null and r.status not in ('COMPLETED','CANCELLED')),'publisher',(select count(distinct a.request_id) from public.operational_assignments a join public.request_publication x on x.request_id=a.request_id where a.member_id=p.id and a.responsibility='social_publisher' and a.ended_at is null and x.state in ('scheduled','unscheduled')),'published',case when public.active_role()='super_admin' or p.id=auth.uid() then (select count(*) from public.request_publication x where x.recorded_by=p.id and x.state='published') else null end) from public.profiles p where public.is_staff() and p.role in ('dcm_admin','super_admin')$$;
-- Protect service-hour configuration from executable/unbounded schema values.
alter function public.eskalasi_admin(text,jsonb) rename to eskalasi_admin_core;
create function public.eskalasi_admin(action text,payload jsonb) returns jsonb language plpgsql security definer set search_path='' as $$declare conf jsonb;k text;r jsonb;issues jsonb:='[]';distance integer;begin
 if public.active_role() is distinct from 'super_admin' then raise exception 'Hanya super admin' using errcode='42501';end if;
 if action='policy_save' then
 conf:=payload->'config';
 if (select count(*) from jsonb_object_keys(conf->'rules'))<>9 then raise exception 'Kesembilan aturan harus tersedia';end if;
 foreach k in array array['weekday','saturday'] loop r:=conf->'serviceHours'->k;if jsonb_typeof(r) is distinct from 'array' or jsonb_array_length(r)<>2 or coalesce(r->>0,'') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or coalesce(r->>1,'') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or r->>0>=r->>1 then raise exception 'Jam layanan tidak valid';end if;end loop;
 for k,r in select * from jsonb_each(conf->'rules') loop
 if k in ('standardLead','liveReportLead','productionTarget','revisionCutoff','triageResponse') and not(r ? 'days') then raise exception 'Ambang hari wajib diisi';end if;
 if k in ('feedsSlideCap','designRevisionCap','copyRevisionCap','weeklyContentCap') and not(r ? 'max') then raise exception 'Batas jumlah wajib diisi';end if;
 end loop;
 elsif action='policy_preview' then
 select config into conf from public.request_policy_versions where id=(payload->>'id')::uuid;if conf is null then raise exception 'Versi kebijakan tidak ditemukan';end if;
 distance:=(payload->>'due_date')::date-(now() at time zone 'Asia/Jakarta')::date;r:=conf->'rules'->'standardLead';
 if r->>'basis'='working' then distance:=public.working_days((now() at time zone 'Asia/Jakarta')::date,(payload->>'due_date')::date,conf);end if;
 if r->>'mode'<>'off' and distance<(r->>'days')::integer then issues:=issues||jsonb_build_array(jsonb_build_object('rule','standardLead','mode',r->>'mode','message','Contoh sintetis: jarak '||distance||' hari; acuan '||(r->>'days')||'.'));end if;
 r:=conf->'rules'->'feedsSlideCap';if r->>'mode'<>'off' and (payload->>'units')::integer>(r->>'max')::integer then issues:=issues||jsonb_build_array(jsonb_build_object('rule','feedsSlideCap','mode',r->>'mode','message','Contoh sintetis: jumlah unit melebihi acuan '||(r->>'max')||'.'));end if;
 return issues;
 end if;
 return public.eskalasi_admin_core(action,payload);
end$$;
revoke all on function public.eskalasi_admin_core(text,jsonb) from public,anon,authenticated;
revoke all on function public.eskalasi_admin(text,jsonb) from public,anon;
grant execute on function public.eskalasi_admin(text,jsonb) to authenticated;
