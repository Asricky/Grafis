create function public.eskalasi_admin(action text,payload jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare target uuid:=(payload->>'id')::uuid;conf jsonb:=payload->'config';k text;r jsonb;version_id uuid;member uuid;dept uuid;begin
 if public.active_role() is distinct from 'super_admin' then raise exception 'Hanya super admin' using errcode='42501';end if;
 if action='program' then
 if length(trim(coalesce(payload->>'name',''))) not between 1 and 160 or coalesce(payload->>'kind','') not in ('routine','non_routine','ad_hoc') then raise exception 'Proker tidak valid';end if;
 insert into public.work_programs(id,department_id,name,kind,period,event_date,recurrence,is_active) values(coalesce(target,gen_random_uuid()),(payload->>'department_id')::uuid,trim(payload->>'name'),payload->>'kind',nullif(payload->>'period',''),nullif(payload->>'event_date','')::date,left(payload->>'recurrence',500),coalesce((payload->>'is_active')::boolean,true)) on conflict(id) do update set name=excluded.name,kind=excluded.kind,period=excluded.period,event_date=excluded.event_date,recurrence=excluded.recurrence,is_active=excluded.is_active returning id into target;
 elsif action='liaison' then
 dept:=(payload->>'department_id')::uuid;member:=(payload->>'member_id')::uuid;
 perform pg_advisory_xact_lock(hashtextextended('liaison:'||dept,0));
 if member is not null and not exists(select 1 from public.profiles where id=member and is_active and role in ('dcm_admin','super_admin')) then raise exception 'Liaison harus anggota DCM aktif';end if;
 update public.department_liaisons set effective_to=now() where department_id=dept and effective_to is null;
 if member is not null then insert into public.department_liaisons(department_id,member_id,assigned_by) values(dept,member,auth.uid()) returning id into target;end if;
 elsif action in ('policy_save','policy_publish') then
 perform pg_advisory_xact_lock(909011);
 if action='policy_save' then
 if jsonb_typeof(conf) is distinct from 'object' or conf->>'timezone'<>'Asia/Jakarta' or jsonb_typeof(conf->'rules') is distinct from 'object' then raise exception 'Konfigurasi kebijakan tidak valid';end if;
 for k in select jsonb_object_keys(conf) loop if k not in ('timezone','workingDays','holidays','serviceHours','rules') then raise exception 'Field kebijakan tidak dikenal';end if;end loop;
 if jsonb_typeof(conf->'workingDays') is distinct from 'array' or jsonb_array_length(conf->'workingDays') not between 1 and 7 or exists(select 1 from jsonb_array_elements(conf->'workingDays') x where x::text !~ '^[1-7]$') or jsonb_typeof(conf->'holidays') is distinct from 'array' or jsonb_array_length(conf->'holidays')>366 then raise exception 'Hari kerja/libur tidak valid';end if;
 for r in select * from jsonb_array_elements(conf->'holidays') loop perform (r#>>'{}')::date;end loop;
 for k,r in select * from jsonb_each(conf->'rules') loop
 if k not in ('standardLead','liveReportLead','productionTarget','feedsSlideCap','designRevisionCap','copyRevisionCap','revisionCutoff','triageResponse','weeklyContentCap') or coalesce(r->>'mode','') not in ('off','warn','enforce') then raise exception 'Aturan kebijakan tidak valid';end if;
 if r ? 'days' and (r->>'days' !~ '^[0-9]{1,3}$' or (r->>'days')::integer>365) then raise exception 'Jumlah hari tidak valid';end if;
 if r ? 'max' and (r->>'max' !~ '^[1-9][0-9]?$') then raise exception 'Batas tidak valid';end if;
 if r ? 'basis' and r->>'basis' not in ('calendar','working') then raise exception 'Basis hari tidak valid';end if;
 if r ? 'anchor' and r->>'anchor' not in ('requested_due_at','upload_at','coverage_at','agreed_due_at') then raise exception 'Tanggal acuan tidak valid';end if;
 if k='weeklyContentCap' and (r->>'scope'<>'department' or (r->>'weekStartsOn')::integer<>1) then raise exception 'Kuota hanya mendukung departemen, Senin–Minggu WIB';end if;
 end loop;
 if target is not null and exists(select 1 from public.request_policy_versions where id=target and published_at is null) then update public.request_policy_versions set config=conf where id=target;
 else insert into public.request_policy_versions(version_no,config,created_by) select coalesce(max(version_no),0)+1,conf,auth.uid() from public.request_policy_versions returning id into target;end if;
 else
 select config into conf from public.request_policy_versions where id=target and published_at is null;
 if conf is null then raise exception 'Draft kebijakan tidak ditemukan';end if;
 if exists(select 1 from jsonb_each(conf->'rules') x where x.value->>'mode'='enforce') and (not coalesce((payload->>'confirmed')::boolean,false) or length(trim(coalesce(payload->>'confirmation','')))<10) then raise exception 'ENFORCE membutuhkan konfirmasi kebijakan kabinet saat ini dan alasan';end if;
 update public.request_policy_versions set published_at=now(),confirmation=left(payload->>'confirmation',1000) where id=target;
 update public.app_settings set value=to_jsonb(target::text) where key='active_policy_version';
 end if;
 else raise exception 'Perintah tidak didukung';end if;
 insert into public.audit_logs(actor_id,action,entity_id,reason,safe_payload) values(auth.uid(),'eskalasi.'||action,target,left(payload->>'reason',500),jsonb_build_object('configuration',action));return jsonb_build_object('id',target);
end$$;
drop function public.request_page(text,text,text,text,integer);
create function public.filtered_requests(scope text,filters jsonb default '{}') returns setof jsonb language plpgsql stable security definer set search_path='' as $$begin
 if public.active_role() is null or scope not in ('mine','all','tasks') or (scope<>'mine' and not public.is_staff()) then raise exception 'Akses ditolak' using errcode='42501';end if;
 if length(filters::text)>5000 then raise exception 'Filter terlalu panjang';end if;
 return query select v from public.list_requests() x(v)
 where case scope when 'mine' then v->>'requester_id'=auth.uid()::text when 'all' then v->>'status'<>'DRAFT' else exists(select 1 from public.request_assignments a where a.request_id=(v->>'id')::uuid and a.member_id=auth.uid() and a.ended_at is null) or exists(select 1 from public.operational_assignments a where a.request_id=(v->>'id')::uuid and a.member_id=auth.uid() and a.ended_at is null) end
 and (coalesce(filters->>'q','')='' or (coalesce(v->>'title','')||' '||coalesce(v->>'request_code','')) ilike '%'||left(filters->>'q',200)||'%')
 and (coalesce(filters->>'status','')='' or v->>'status'=filters->>'status')
 and (coalesce(filters->>'department','')='' or v->>'department_name_snapshot'=filters->>'department')
 and (coalesce(filters->>'request_type','')='' or v->'brief'->>'request_type_code'=filters->>'request_type')
 and (coalesce(filters->>'channel','')='' or v->'brief'->>'channel_code'=filters->>'channel')
 and (coalesce(filters->>'kind','')='' or v->'brief'->>'content_kind_code'=filters->>'kind')
 and (coalesce(filters->>'format','')='' or v->>'format_code'=filters->>'format')
 and (coalesce(filters->>'program','')='' or v->>'work_program_id'=filters->>'program')
 and (coalesce(filters->>'pic','')='' or exists(select 1 from public.request_assignments a where a.request_id=(v->>'id')::uuid and a.member_id::text=filters->>'pic' and a.assignment_role='pic' and a.ended_at is null))
 and (coalesce(filters->>'operational','')='' or exists(select 1 from public.operational_assignments a where a.request_id=(v->>'id')::uuid and a.member_id::text=filters->>'operational' and a.ended_at is null))
 and (coalesce(filters->>'from','')='' or (case when filters->>'date_kind'='planned' then coalesce((select p.planned_at from public.request_publication p where p.request_id=(v->>'id')::uuid),(v->>'upload_at')::timestamptz) when filters->>'date_kind'='actual' then (select p.actual_published_at from public.request_publication p where p.request_id=(v->>'id')::uuid) else coalesce((v->>'agreed_due_at')::timestamptz,(v->>'requested_due_at')::timestamptz) end)>=((filters->>'from')::date::timestamp at time zone 'Asia/Jakarta'))
 and (coalesce(filters->>'to','')='' or (case when filters->>'date_kind'='planned' then coalesce((select p.planned_at from public.request_publication p where p.request_id=(v->>'id')::uuid),(v->>'upload_at')::timestamptz) when filters->>'date_kind'='actual' then (select p.actual_published_at from public.request_publication p where p.request_id=(v->>'id')::uuid) else coalesce((v->>'agreed_due_at')::timestamptz,(v->>'requested_due_at')::timestamptz) end)<(((filters->>'to')::date+1)::timestamp at time zone 'Asia/Jakarta'));
end$$;
create function public.request_page(scope text,search_text text default '',status_filter text default '',sort_by text default '',page_no integer default 1,filters jsonb default '{}') returns jsonb language sql stable security definer set search_path='' as $$
with matched as materialized(select value from public.filtered_requests(scope,filters||jsonb_build_object('q',search_text,'status',status_filter)) x(value)),paged as (select value-'brief'-'submitted_brief' as value from matched order by case when sort_by='deadline' then coalesce(value->>'agreed_due_at',value->>'requested_due_at','9999') end,value->>'updated_at' desc,value->>'id' limit 15 offset (greatest(1,least(page_no,100000))-1)*15)
select jsonb_build_object('rows',coalesce((select jsonb_agg(value) from paged),'[]'),'total',(select count(*) from matched),'active',(select count(*) from matched where value->>'status' not in ('DRAFT','COMPLETED','CANCELLED')),'review',(select count(*) from matched where value->>'status'='IN_REVIEW'),'completed',(select count(*) from matched where value->>'status'='COMPLETED'))$$;
create function public.calendar_events(start_at timestamptz,end_at timestamptz) returns setof jsonb language sql stable security definer set search_path='' as $$
select jsonb_build_object('request_id',r.id,'title',r.title,'code',r.request_code,'kind',e.kind,'at',e.at,'state',r.status,'publication_state',p.state) from public.requests r left join public.request_publication p on p.request_id=r.id cross join lateral (values('design_due',r.agreed_due_at),('planned_publication',coalesce(p.planned_at,r.upload_at)),('actual_publication',p.actual_published_at)) e(kind,at) where public.can_read_request(r.id) and r.status not in ('DRAFT','CANCELLED') and e.at>=start_at and e.at<end_at and end_at<=start_at+interval '93 days' order by e.at,r.id$$;
create function public.operational_workload() returns setof jsonb language sql stable security definer set search_path='' as $$select jsonb_build_object('member_id',p.id,'name',p.full_name,'coordinator',(select count(distinct a.request_id) from public.operational_assignments a join public.requests r on r.id=a.request_id where a.member_id=p.id and a.responsibility='content_coordinator' and a.ended_at is null and r.status not in ('COMPLETED','CANCELLED')),'publisher',(select count(distinct a.request_id) from public.operational_assignments a join public.request_publication x on x.request_id=a.request_id where a.member_id=p.id and a.responsibility='social_publisher' and a.ended_at is null and x.state in ('scheduled','unscheduled')),'published',(select count(*) from public.request_publication x where x.recorded_by=p.id and x.state='published')) from public.profiles p where public.is_staff() and p.role in ('dcm_admin','super_admin')$$;
revoke all on function public.eskalasi_admin(text,jsonb),public.filtered_requests(text,jsonb),public.request_page(text,text,text,text,integer,jsonb),public.calendar_events(timestamptz,timestamptz),public.operational_workload() from public,anon;
grant execute on function public.eskalasi_admin(text,jsonb),public.filtered_requests(text,jsonb),public.request_page(text,text,text,text,integer,jsonb),public.calendar_events(timestamptz,timestamptz),public.operational_workload() to authenticated;
