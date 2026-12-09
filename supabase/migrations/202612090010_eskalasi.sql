-- Additive upgrade. Never infer approval/publication from historical spreadsheet states.
create table public.work_programs(id uuid primary key default gen_random_uuid(),department_id uuid not null references public.departments,name text not null check(length(trim(name)) between 1 and 160),kind text not null check(kind in ('routine','non_routine','ad_hoc')),period text,event_date date,recurrence text,is_active boolean not null default true);
create table public.content_formats(code text primary key,label text not null,content_kind text not null,request_type text not null,channel text,unit_mode text not null,strategy text not null check(strategy in ('per_unit','single','video','plan')));
insert into public.content_formats values
('ig_reels','[IG] Reels','content','reels','ig_genbi_telu','scene','video'),('ig_story','[IG] Story','content','story','ig_genbi_telu','frame','per_unit'),('ig_feed_carousel','[IG] Feed - Carousel','content','feeds','ig_genbi_telu','slide','per_unit'),('ig_single_feed','[IG] Single Feed','content','feeds','ig_genbi_telu','slide','single'),('tiktok','Tiktok','content','reels','tiktok','scene','video'),('live_report','Live Report','content','live_report',null,'item','plan'),
('template_live_report','Template Live Report','non_content','others',null,'item','per_unit'),('vbg','VBG','non_content','vbg',null,'item','per_unit'),('banner','Banner','non_content','others',null,'item','per_unit'),('certificate','Sertifikat','non_content','others',null,'item','per_unit'),('vertical_video','Video Vertikal','non_content','reels',null,'scene','video'),('poster','Poster','non_content','cue_card_poster',null,'item','per_unit'),('other_non_content','Etc (Detailin di Content Brief)','non_content','others',null,'item','per_unit');
alter table public.template_versions add column format_enabled boolean not null default false;
insert into public.template_versions(template_id,version_no,config,published_at,format_enabled)
select template_id,(select max(version_no)+1 from public.template_versions),jsonb_set(jsonb_set(config,'{options,channel_code}',config->'options'->'channel_code'||'[{"value":"tiktok","label":"TikTok"}]'::jsonb),'{options,request_type_code}',config->'options'->'request_type_code'||'[{"value":"live_report","label":"Live Report"}]'::jsonb)||jsonb_build_object('unitModes',config->'unitModes'||'{"live_report":"item"}'::jsonb),now(),true from public.template_versions where published_at is not null order by published_at desc limit 1;
create table public.operational_assignments(id uuid primary key default gen_random_uuid(),request_id uuid not null references public.requests,member_id uuid not null references public.profiles,responsibility text not null check(responsibility in ('content_coordinator','social_publisher')),assigned_by uuid not null references public.profiles,assigned_at timestamptz not null default now(),ended_at timestamptz);
create unique index operational_one_current on public.operational_assignments(request_id,responsibility) where ended_at is null;
create table public.department_liaisons(id uuid primary key default gen_random_uuid(),department_id uuid not null references public.departments,member_id uuid not null references public.profiles,effective_from timestamptz not null default now(),effective_to timestamptz,assigned_by uuid not null references public.profiles,check(effective_to is null or effective_to>effective_from));
create table public.request_policy_versions(id uuid primary key default gen_random_uuid(),version_no integer unique not null,config jsonb not null,published_at timestamptz,created_by uuid references public.profiles,confirmation text);
insert into public.request_policy_versions(version_no,config,published_at) values(1,'{"timezone":"Asia/Jakarta","workingDays":[1,2,3,4,5],"holidays":[],"serviceHours":{"weekday":["08:00","20:00"],"saturday":["08:00","15:00"]},"rules":{"standardLead":{"mode":"warn","days":9,"basis":"calendar","anchor":"requested_due_at"},"liveReportLead":{"mode":"warn","days":7,"basis":"calendar","anchor":"coverage_at"},"productionTarget":{"mode":"warn","days":7,"basis":"working","anchor":"agreed_due_at"},"feedsSlideCap":{"mode":"warn","max":7},"designRevisionCap":{"mode":"warn","max":2},"copyRevisionCap":{"mode":"warn","max":2},"revisionCutoff":{"mode":"warn","days":2,"basis":"calendar","anchor":"upload_at"},"triageResponse":{"mode":"warn","days":2,"basis":"calendar"},"weeklyContentCap":{"mode":"off","max":4,"scope":"department","weekStartsOn":1}}}',now());
insert into public.app_settings(key,value) select 'active_policy_version',to_jsonb(id::text) from public.request_policy_versions where version_no=1;
alter table public.requests add column work_program_id uuid references public.work_programs,add column program_name_snapshot text,add column format_code text references public.content_formats,add column policy_version_id uuid references public.request_policy_versions,add column policy_warnings jsonb not null default '[]';
alter table public.review_decisions add column revision_kind text check(revision_kind in ('design','copy','both'));
create table public.policy_evaluations(id uuid primary key default gen_random_uuid(),request_id uuid not null references public.requests,policy_version_id uuid references public.request_policy_versions,action text not null,issues jsonb not null,actor_id uuid not null references public.profiles,created_at timestamptz not null default now());
create table public.policy_exceptions(id uuid primary key default gen_random_uuid(),request_id uuid not null references public.requests,rule_code text not null,reason text not null check(length(trim(reason))>=10),actor_id uuid not null references public.profiles,action text not null,created_at timestamptz not null default now());
create table public.request_publication(request_id uuid primary key references public.requests,state text not null check(state in ('not_applicable','unscheduled','scheduled','published','skipped')),planned_at timestamptz,actual_published_at timestamptz,posting_url text,accepted_version_id uuid,recorded_by uuid references public.profiles,foreign key(request_id,accepted_version_id) references public.review_versions(request_id,id));
create table public.publication_events(id uuid primary key default gen_random_uuid(),request_id uuid not null references public.requests,actor_id uuid not null references public.profiles,before_json jsonb,after_json jsonb not null,reason text,created_at timestamptz not null default now());
create index programs_department on public.work_programs(department_id,is_active);
create index operations_member on public.operational_assignments(member_id,responsibility) where ended_at is null;
create index request_format_program on public.requests(format_code,work_program_id);
create index publication_schedule on public.request_publication(planned_at,state);
do $$declare t text;begin foreach t in array array['work_programs','content_formats','operational_assignments','department_liaisons','request_policy_versions','policy_evaluations','policy_exceptions','request_publication','publication_events'] loop execute format('alter table public.%I enable row level security',t);execute format('revoke all on public.%I from anon,authenticated',t);execute format('grant select on public.%I to authenticated',t);end loop;end$$;
create policy program_read on public.work_programs for select to authenticated using(public.active_role() is not null and (public.is_staff() or department_id=(select department_id from public.profiles where id=auth.uid())));
create policy formats_read on public.content_formats for select to authenticated using(public.active_role() is not null);
create policy liaisons_read on public.department_liaisons for select to authenticated using(public.is_staff());
create policy policies_read on public.request_policy_versions for select to authenticated using(public.active_role() is not null and (published_at is not null or public.active_role()='super_admin'));
do $$declare t text;begin foreach t in array array['operational_assignments','policy_evaluations','policy_exceptions','request_publication','publication_events'] loop execute format('create policy parent_read on public.%I for select to authenticated using(public.can_read_request(request_id))',t);end loop;foreach t in array array['policy_evaluations','policy_exceptions','publication_events'] loop execute format('create trigger immutable_history before update or delete on public.%I for each row execute function public.immutable_record()',t);end loop;end$$;
create trigger policy_immutable before update or delete on public.request_policy_versions for each row execute function public.template_immutable();

alter function public.validate_brief(jsonb,jsonb,jsonb,boolean) rename to validate_brief_v02;
create function public.validate_brief(b jsonb,conf jsonb,old jsonb,submitting boolean) returns void language plpgsql set search_path='' as $$declare f public.content_formats;begin
 perform public.validate_brief_v02(b-array['work_program_id','format_code','external_brief_url','coverage_at','program_name','format_label'],conf,old,submitting);
 if b->>'external_brief_url' is not null and b->>'external_brief_url'<>'' then perform public.assert_https(b->>'external_brief_url');end if;
 if b->>'format_code' is not null and b->>'format_code'<>'' then
 select * into f from public.content_formats where code=b->>'format_code';
 if f.code is null or f.content_kind<>b->>'content_kind_code' then raise exception 'Format tidak sesuai Jenis';end if;
 if f.channel is not null and f.channel<>b->>'channel_code' then raise exception 'Channel tidak sesuai Format';end if;
 if f.code in ('ig_reels','ig_story','ig_feed_carousel','ig_single_feed','tiktok','live_report','vbg','vertical_video') and f.request_type<>b->>'request_type_code' then raise exception 'Request tidak sesuai Format';end if;
 if f.code='poster' and b->>'request_type_code' not in ('cue_card_poster','physical') then raise exception 'Poster membutuhkan Request Cue Card/Poster atau Physical';end if;
 if f.code in ('banner','certificate','template_live_report','other_non_content') and b->>'request_type_code' not in ('physical','others','cue_card_poster') then raise exception 'Request tidak sesuai format item';end if;
 if submitting and f.strategy='single' and jsonb_array_length(b->'units')<>1 then raise exception 'Single Feed memerlukan tepat satu unit';end if;
 end if;
end$$;
create function public.revision_category() returns trigger language plpgsql set search_path='' as $$begin new.revision_kind:=case when new.decision='revision' then nullif(current_setting('grafis.revision_kind',true),'') end;return new;end$$;
create trigger decision_category before insert on public.review_decisions for each row execute function public.revision_category();
create function public.working_days(start_day date,end_day date,conf jsonb) returns integer language sql stable set search_path='' as $$select count(*)::integer from generate_series(start_day+1,end_day,interval '1 day') d where conf->'workingDays' @> to_jsonb(extract(isodow from d)::integer) and not(conf->'holidays' @> to_jsonb(to_char(d,'YYYY-MM-DD')))$$;

create function public.policy_issues(rid uuid,b jsonb,phase text,revision_category text default null) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare r public.requests;conf jsonb;rule jsonb;key text;issues jsonb:='[]';detail text;today date:=(now() at time zone 'Asia/Jakarta')::date;anchor date;n integer;unknowns integer;maximum integer;owner_dept uuid;begin
 if not public.can_read_request(rid) then raise exception 'Akses ditolak' using errcode='42501';end if;
 select * into r from public.requests where id=rid;
 select config into conf from public.request_policy_versions where id=coalesce(r.policy_version_id,(select (value#>>'{}')::uuid from public.app_settings where app_settings.key='active_policy_version'));
 for key,rule in select * from jsonb_each(conf->'rules') loop
 if rule->>'mode'='off' then continue;end if;detail:=null;
 if phase='submit' and key in ('standardLead','liveReportLead') and (r.submitted_at is null or (b->>(rule->>'anchor')) is distinct from (r.submitted_brief->>(rule->>'anchor'))) then
 if key='liveReportLead' and coalesce(b->>'format_code','')<>'live_report' then continue;end if;
 anchor:=((b->>(rule->>'anchor'))::timestamptz at time zone 'Asia/Jakarta')::date;
 if anchor is null then detail:='Tanggal acuan belum tersedia; aturan belum dapat dihitung.';
 else n:=case when rule->>'basis'='working' then public.working_days(today,anchor,conf) else anchor-today end;if n<(rule->>'days')::integer then detail:='Jarak ke tanggal acuan '||n||' hari; acuan kebijakan '||(rule->>'days')||' hari ('||(rule->>'basis')||', WIB).';end if;end if;
 elsif phase='submit' and key='feedsSlideCap' and b->>'request_type_code'='feeds' and jsonb_array_length(b->'units')>(rule->>'max')::integer then detail:=jsonb_array_length(b->'units')||' slide termasuk cover; acuan maksimal '||(rule->>'max')||'.';
 elsif phase='submit' and key='weeklyContentCap' and r.submitted_at is null and b->>'content_kind_code'='content' then
 select department_id into owner_dept from public.profiles where id=r.requester_id;
 select count(*) into n from public.requests x join public.profiles p on p.id=x.requester_id where p.department_id=owner_dept and x.id<>rid and x.status not in ('DRAFT','CANCELLED') and x.submitted_brief->>'content_kind_code'='content' and date_trunc('week',x.submitted_at at time zone 'Asia/Jakarta')=date_trunc('week',now() at time zone 'Asia/Jakarta');
 if n>=(rule->>'max')::integer then detail:='Departemen memiliki '||n||' Content pada minggu Senin–Minggu WIB; acuan '||(rule->>'max')||'.';end if;
 elsif phase='revision' and key in ('designRevisionCap','copyRevisionCap') and (revision_category='both' or revision_category=case key when 'designRevisionCap' then 'design' else 'copy' end) then
 select count(*) filter(where revision_kind is null),count(*) filter(where revision_kind in ('both',case key when 'designRevisionCap' then 'design' else 'copy' end)) into unknowns,n from public.review_decisions where request_id=rid and decision='revision';
 if unknowns>0 then detail:='Ada revisi lama tanpa kategori; batas tidak dapat dipastikan.';elsif n>=(rule->>'max')::integer then detail:='Kategori revisi telah digunakan '||n||' kali; acuan '||(rule->>'max')||'.';end if;
 elsif phase='revision' and key='revisionCutoff' and r.upload_at is not null and today>(r.upload_at at time zone 'Asia/Jakarta')::date-(rule->>'days')::integer then detail:='Revisi melewati H-'||(rule->>'days')||' jadwal awal upload (akhir hari WIB).';
 elsif phase='queue' and key='productionTarget' and r.agreed_due_at is not null and public.working_days(today,(r.agreed_due_at at time zone 'Asia/Jakarta')::date,conf)<(rule->>'days')::integer then detail:='Deadline lebih singkat dari acuan '||(rule->>'days')||' hari kerja; hari kerja tidak termasuk Sabtu secara default.';
 end if;
 if detail is not null then issues:=issues||jsonb_build_array(jsonb_build_object('rule',key,'mode',rule->>'mode','message',detail));end if;
 end loop;return issues;
end$$;

alter function public.grafis_command(text,jsonb) rename to grafis_command_v02;
create function public.grafis_command(action text,payload jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.requests;result jsonb;b jsonb;wp public.work_programs;f public.content_formats;issues jsonb:='[]';issue jsonb;why text:=trim(coalesce(payload->>'reason',''));p public.request_publication;after_p jsonb;member uuid;responsibility text;new_policy uuid;begin
 if public.active_role() is null then raise exception 'Akun tidak diizinkan' using errcode='42501';end if;
 if action='create' then return public.grafis_command_v02(action,payload);end if;
 select * into r from public.requests where id=(payload->>'request_id')::uuid for update;
 if r.id is null or not public.can_read_request(r.id) then raise exception 'Request tidak ditemukan' using errcode='42501';end if;
 if r.row_version is distinct from (payload->>'expected_version')::integer then raise exception 'Data berubah. Muat ulang halaman.' using errcode='40001';end if;
 if action in ('save','submit') then
 b:=payload->'brief';
 if b->>'work_program_id' is not null then select * into wp from public.work_programs where id=(b->>'work_program_id')::uuid and is_active and department_id=(select department_id from public.profiles where id=r.requester_id);if wp.id is null then raise exception 'Proker tidak aktif atau departemen tidak sesuai';end if;b:=b||jsonb_build_object('program_name',wp.name);end if;
 if b->>'format_code' is not null then
 if not exists(select 1 from public.template_versions where id=r.template_version_id and format_enabled) then raise exception 'Format v0.3 tidak tersedia pada template lama';end if;
 select * into f from public.content_formats where code=b->>'format_code';b:=b||jsonb_build_object('format_label',f.label);
 end if;
 payload:=jsonb_set(payload,'{brief}',b);
 if action='submit' then
 if r.submitted_at is null then select (value#>>'{}')::uuid into new_policy from public.app_settings where app_settings.key='active_policy_version';update public.requests set policy_version_id=new_policy where id=r.id;
 perform pg_advisory_xact_lock(hashtextextended('grafis-quota:'||(select department_id::text from public.profiles where id=r.requester_id)||':'||date_trunc('week',now() at time zone 'Asia/Jakarta')::text,0));end if;
 issues:=public.policy_issues(r.id,b,'submit');
 end if;
 elsif action='revision' then
 if payload->>'revision_kind' is not null and payload->>'revision_kind' not in ('design','copy','both') then raise exception 'Kategori revisi tidak valid';end if;
 if r.policy_version_id is not null and payload->>'revision_kind' is null then raise exception 'Pilih kategori revisi';end if;
 perform set_config('grafis.revision_kind',coalesce(payload->>'revision_kind',''),true);issues:=public.policy_issues(r.id,r.submitted_brief,'revision',payload->>'revision_kind');
 elsif action='responsibility' then
 if not public.is_staff() or r.status in ('DRAFT','CANCELLED') then raise exception 'Penugasan tidak diizinkan' using errcode='42501';end if;
 responsibility:=payload->>'responsibility';member:=(payload->>'member_id')::uuid;
 if responsibility not in ('content_coordinator','social_publisher') or length(why)<3 then raise exception 'Tanggung jawab dan alasan wajib diisi';end if;
 if member is not null and not exists(select 1 from public.profiles where id=member and is_active and role in ('dcm_admin','super_admin')) then raise exception 'Anggota tidak aktif';end if;
 update public.operational_assignments set ended_at=now() where request_id=r.id and operational_assignments.responsibility=grafis_command.responsibility and ended_at is null;
 if member is not null then insert into public.operational_assignments(request_id,member_id,responsibility,assigned_by) values(r.id,member,responsibility,auth.uid());end if;
 perform public.emit_event(r.id,action,'Tanggung jawab '||responsibility||' diperbarui: '||why,r.status,r.status);
 elsif action in ('record_publication','reschedule','skip_publication') then
 if not public.is_staff() or r.status in ('DRAFT','CANCELLED') then raise exception 'Publikasi tidak diizinkan' using errcode='42501';end if;
 select * into p from public.request_publication where request_id=r.id;
 if action<>'reschedule' and not(public.active_role()='super_admin' or exists(select 1 from public.operational_assignments a where a.request_id=r.id and a.member_id=auth.uid() and a.responsibility='social_publisher' and a.ended_at is null)) then raise exception 'Hanya PJ Sosmed dapat mencatat publikasi' using errcode='42501';end if;
 if action='reschedule' then
 if length(why)<3 then raise exception 'Alasan perubahan jadwal wajib diisi';end if;
 update public.request_publication set planned_at=(payload->>'planned_at')::timestamptz,state=case when state in ('published','not_applicable','skipped') then state when payload->>'planned_at' is null then 'unscheduled' else 'scheduled' end where request_id=r.id;
 elsif action='record_publication' then
 if r.status<>'COMPLETED' or r.accepted_version_id is null or r.accepted_version_id is distinct from (payload->>'accepted_version_id')::uuid or p.state='not_applicable' then raise exception 'Publikasi memerlukan versi yang disetujui';end if;
 if payload->>'actual_at' is null or (payload->>'actual_at')::timestamptz>now() then raise exception 'Tanggal aktual tidak boleh di masa depan';end if;
 if p.state='published' and length(why)<3 then raise exception 'Koreksi publikasi memerlukan alasan';end if;
 perform public.assert_https(payload->>'url');update public.request_publication set state='published',actual_published_at=(payload->>'actual_at')::timestamptz,posting_url=payload->>'url',accepted_version_id=r.accepted_version_id,recorded_by=auth.uid() where request_id=r.id;
 else if length(why)<3 or r.status<>'COMPLETED' then raise exception 'Alasan skip dan desain selesai wajib';end if;update public.request_publication set state='skipped',recorded_by=auth.uid() where request_id=r.id;end if;
 select to_jsonb(x) into after_p from public.request_publication x where request_id=r.id;
 insert into public.publication_events(request_id,actor_id,before_json,after_json,reason) values(r.id,auth.uid(),to_jsonb(p),after_p,why);
 perform public.emit_event(r.id,action,case action when 'record_publication' then 'Publikasi dicatat manual; tautan belum diverifikasi eksternal' when 'reschedule' then 'Jadwal publikasi diperbarui: '||why else 'Publikasi dilewati: '||why end,r.status,r.status);
 end if;
 for issue in select * from jsonb_array_elements(issues) loop
 if issue->>'mode'='enforce' then
 if public.active_role()='super_admin' and length(coalesce(payload->'exceptions'->>(issue->>'rule'),''))>=10 then insert into public.policy_exceptions(request_id,rule_code,reason,actor_id,action) values(r.id,issue->>'rule',payload->'exceptions'->>(issue->>'rule'),auth.uid(),action);
 else raise exception 'Kebijakan %: %',issue->>'rule',issue->>'message';end if;end if;end loop;
 if action in ('responsibility','record_publication','reschedule','skip_publication') then update public.requests set row_version=row_version+1,updated_at=now() where id=r.id returning to_jsonb(requests.*) into result;
 else result:=public.grafis_command_v02(action,payload);end if;
 if action='submit' then
 update public.requests set work_program_id=wp.id,program_name_snapshot=wp.name,format_code=f.code where id=r.id;
 if r.submitted_at is null then
 insert into public.request_publication(request_id,state,planned_at) values(r.id,case when b->>'content_kind_code'='non_content' then 'not_applicable' when b->>'upload_at' is null then 'unscheduled' else 'scheduled' end,(b->>'upload_at')::timestamptz);
 insert into public.operational_assignments(request_id,member_id,responsibility,assigned_by) select r.id,l.member_id,'content_coordinator',auth.uid() from public.department_liaisons l join public.profiles eligible_profile on eligible_profile.id=l.member_id where l.department_id=(select department_id from public.profiles where id=r.requester_id) and l.effective_from<=now() and (l.effective_to is null or l.effective_to>now()) and eligible_profile.is_active and eligible_profile.role in ('dcm_admin','super_admin') order by l.effective_from desc limit 1;
 end if;
 elsif action='queue' then issues:=public.policy_issues(r.id,r.submitted_brief,'queue');end if;
 if action in ('submit','revision','queue') then
 update public.requests set policy_warnings=issues where id=r.id;
 insert into public.policy_evaluations(request_id,policy_version_id,action,issues,actor_id) select r.id,policy_version_id,action,issues,auth.uid() from public.requests where id=r.id;
 end if;
 return result||jsonb_build_object('policy_warnings',issues);
end$$;
revoke all on function public.grafis_command_v02(text,jsonb),public.validate_brief(jsonb,jsonb,jsonb,boolean),public.revision_category(),public.working_days(date,date,jsonb) from public,anon,authenticated;
revoke all on function public.grafis_command(text,jsonb),public.policy_issues(uuid,jsonb,text,text) from public,anon;
grant execute on function public.grafis_command(text,jsonb),public.policy_issues(uuid,jsonb,text,text) to authenticated;
