create function public.grafis_command(action text,payload jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor public.profiles; r public.requests; conf jsonb;b jsonb;u jsonb;ref jsonb;m jsonb;idx integer;pos integer;rid uuid;vid uuid;rev uuid;aid uuid;did uuid;pid uuid;member uuid;old_state public.request_status;next_state public.request_status;why text:=trim(coalesce(payload->>'reason','')); summary text;due timestamptz;mapping_count integer;vno integer;
begin
 select * into actor from public.profiles where id=auth.uid() and is_active;
 if actor.id is null then raise exception 'Akun tidak diizinkan' using errcode='42501';end if;
 if action='create' then
 select tv.config,tv.id into conf,vid from public.template_versions tv join public.templates t on t.id=tv.template_id where t.is_active and tv.published_at is not null order by tv.published_at desc limit 1;
 if vid is null then raise exception 'Template aktif belum tersedia';end if;
 if payload->>'previous_request_id' is not null and not exists(select 1 from public.requests x where x.id=(payload->>'previous_request_id')::uuid and x.status='COMPLETED' and public.can_read_request(x.id)) then raise exception 'Request sumber tidak diizinkan';end if;
 insert into public.requests(requester_id,template_version_id,previous_request_id) values(actor.id,vid,(payload->>'previous_request_id')::uuid) returning * into r;return to_jsonb(r);
 end if;
 rid:=(payload->>'request_id')::uuid;
 select * into r from public.requests where id=rid for update;
 if r.id is null or not public.can_read_request(r.id) then raise exception 'Request tidak ditemukan' using errcode='42501';end if;
 if payload->>'expected_version' is null or r.row_version<>(payload->>'expected_version')::integer then raise exception 'Data berubah. Muat ulang halaman.' using errcode='40001';end if;
 old_state:=r.status;next_state:=r.status;
 select config into conf from public.template_versions where id=r.template_version_id;
 if action in ('save','submit') then
 if r.requester_id<>actor.id or r.status not in ('DRAFT','NEEDS_INFO') then raise exception 'Brief tidak dapat diubah' using errcode='42501';end if;
 b:=payload->'brief';
 if coalesce((conf->>'hide_non_content_caption')::boolean,true) and b->>'content_kind_code'='non_content' then b:=jsonb_set(b,'{caption_doc}','{"type":"doc","content":[{"type":"paragraph"}]}');end if;
 perform public.validate_brief(b,conf,case when r.status='NEEDS_INFO' then r.submitted_brief end,action='submit');
 -- Check guessed UUIDs before replacing mutable normalized rows.
 for u in select * from jsonb_array_elements(b->'units') loop
 if exists(select 1 from public.content_units where id=(u->>'id')::uuid and request_id<>rid) then raise exception 'Unit berasal dari request lain';end if;
 if jsonb_array_length(u->'references')>20 then raise exception 'Maksimum 20 referensi per unit';end if;
 end loop;
 if jsonb_array_length(b->'references')>20 then raise exception 'Maksimum 20 referensi global';end if;
 for ref in select value from jsonb_array_elements(b->'references') union all select rr.value from jsonb_array_elements(b->'units') uu cross join lateral jsonb_array_elements(uu->'references') rr loop
 if exists(select 1 from public.brief_references where id=(ref->>'id')::uuid and request_id<>rid) then raise exception 'Referensi berasal dari request lain';end if;
 if ref->>'asset_id' is not null and not exists(select 1 from public.assets where id=(ref->>'asset_id')::uuid and request_id=rid and purpose='reference' and ready) then raise exception 'File referensi tidak diizinkan';end if;
 end loop;
 delete from public.brief_references where request_id=rid;
 delete from public.request_deliverables where request_id=rid;
 delete from public.content_units where request_id=rid;
 idx:=0;
 for u in select * from jsonb_array_elements(b->'units') loop
 idx:=idx+1;
 insert into public.content_units(id,request_id,sort_order,unit_kind,title,copy_doc,notes_doc,no_copywriting) values((u->>'id')::uuid,rid,idx,coalesce(conf->'unitModes'->>(b->>'request_type_code'),'item'),u->>'title',u->'copy_doc',u->'notes_doc',(u->>'no_copywriting')::boolean);
 pos:=0;for ref in select * from jsonb_array_elements(u->'references') loop pos:=pos+1;insert into public.brief_references(id,request_id,content_unit_id,label,external_url,asset_id,sort_order) values((ref->>'id')::uuid,rid,(u->>'id')::uuid,ref->>'label',ref->>'external_url',(ref->>'asset_id')::uuid,pos);end loop;
 end loop;
 pos:=0;for ref in select * from jsonb_array_elements(b->'references') loop pos:=pos+1;insert into public.brief_references(id,request_id,label,external_url,asset_id,sort_order) values((ref->>'id')::uuid,rid,ref->>'label',ref->>'external_url',(ref->>'asset_id')::uuid,pos);end loop;
 update public.requests set brief=b,title=b->>'title' where id=rid;
 if action='submit' then
 if r.status='DRAFT' and not exists(select 1 from public.template_versions tv join public.templates t on t.id=tv.template_id where tv.id=r.template_version_id and t.is_active and tv.published_at is not null) then raise exception 'Template sudah tidak aktif';end if;
 select coalesce(max(revision_no),0)+1 into vno from public.request_brief_revisions where request_id=rid;
 insert into public.request_brief_revisions(request_id,revision_no,template_version_id,snapshot_json,created_by) values(rid,vno,r.template_version_id,b||jsonb_build_object('template_config',conf),actor.id) returning id into rev;
 insert into public.brief_revision_assets(request_id,brief_revision_id,asset_id) select distinct rid,rev,asset_id from public.brief_references where request_id=rid and asset_id is not null;
 if conf->'unitModes'->>(b->>'request_type_code')='scene' then insert into public.request_deliverables(request_id,label,sort_order) values(rid,'Video',1);
 else insert into public.request_deliverables(request_id,content_unit_id,label,sort_order) select rid,id,initcap(unit_kind)||' '||sort_order,sort_order from public.content_units where request_id=rid;end if;
 next_state:='SUBMITTED';summary:='Brief diajukan';
 update public.requests set request_code=coalesce(request_code,'GRF-'||to_char(now() at time zone 'Asia/Jakarta','YYYY')||'-'||lpad(nextval('public.request_number')::text,5,'0')),submitted_at=coalesce(submitted_at,now()),submitted_brief=b,upload_at=(b->>'upload_at')::timestamptz,requested_due_at=(b->>'requested_due_at')::timestamptz,requester_name_snapshot=actor.full_name,requester_email_snapshot=actor.email,department_name_snapshot=(select name from public.departments where id=actor.department_id) where id=rid;
 end if;
 elsif action='clarify' then
 if not public.is_staff() or r.status<>'SUBMITTED' or length(why)<3 then raise exception 'Klarifikasi memerlukan alasan dan request diajukan';end if;
 next_state:='NEEDS_INFO';summary:='Klarifikasi: '||why;
 elsif action in ('queue','assign') then
 if not public.is_staff() or (action='queue' and r.status<>'SUBMITTED') or (action='assign' and (r.status not in ('QUEUED','IN_PROGRESS','IN_REVIEW','REVISION_REQUESTED') or not public.is_team(rid,true) or length(why)<3)) then raise exception 'Penugasan tidak diizinkan' using errcode='42501';end if;
 pid:=(payload->>'pic_id')::uuid;due:=(payload->>'agreed_due_at')::timestamptz;
 if pid is null or due is null then raise exception 'PIC dan deadline wajib diisi';end if;
 if (due<>r.requested_due_at or due>r.upload_at or (r.agreed_due_at is not null and due<>r.agreed_due_at)) and length(why)<3 then raise exception 'Perubahan deadline memerlukan alasan';end if;
 if jsonb_typeof(payload->'contributors')<>'array' or jsonb_array_length(payload->'contributors')>50 then raise exception 'Kontributor tidak valid';end if;
 if exists(select 1 from jsonb_array_elements_text(payload->'contributors') x where x::uuid=pid) or (select count(*) from jsonb_array_elements_text(payload->'contributors'))<>(select count(distinct value) from jsonb_array_elements_text(payload->'contributors')) then raise exception 'Anggota duplikat';end if;
 for member in select pid union all select value::uuid from jsonb_array_elements_text(payload->'contributors') loop if not exists(select 1 from public.profiles where id=member and is_active and role in ('dcm_admin','super_admin')) then raise exception 'Anggota tidak aktif atau tidak memenuhi syarat';end if;end loop;
 update public.request_assignments set ended_at=now() where request_id=rid and ended_at is null;
 insert into public.request_assignments(request_id,member_id,assignment_role) values(rid,pid,'pic');
 insert into public.request_assignments(request_id,member_id,assignment_role) select rid,value::uuid,'contributor' from jsonb_array_elements_text(payload->'contributors');
 update public.requests set agreed_due_at=due,original_agreed_due_at=coalesce(original_agreed_due_at,due) where id=rid;
 if action='queue' then next_state:='QUEUED';end if;summary:='Tim dan deadline ditetapkan ('||coalesce(r.agreed_due_at::text,r.requested_due_at::text)||' → '||due::text||'). '||why;
 elsif action='start' then
 if not public.is_team(rid) or r.status not in ('QUEUED','REVISION_REQUESTED') then raise exception 'Mulai produksi tidak diizinkan' using errcode='42501';end if;
 next_state:='IN_PROGRESS';summary:='Produksi dimulai';update public.requests set first_started_at=coalesce(first_started_at,now()) where id=rid;
 elsif action='publish' then
 if not public.is_team(rid,true) or r.status<>'IN_PROGRESS' then raise exception 'Hanya PIC dapat menerbitkan review' using errcode='42501';end if;
 if jsonb_typeof(payload->'mappings')<>'array' then raise exception 'Pemetaan output wajib diisi';end if;
 select count(*) into mapping_count from public.request_deliverables where request_id=rid;
 if mapping_count=0 or jsonb_array_length(payload->'mappings')<>mapping_count or (select count(distinct x->>'deliverable_id') from jsonb_array_elements(payload->'mappings') x)<>mapping_count then raise exception 'Semua output wajib dipetakan';end if;
 select coalesce(max(version_no),0)+1 into vno from public.review_versions where request_id=rid;
 insert into public.review_versions(request_id,version_no,note,created_by) values(rid,vno,left(coalesce(payload->>'note',''),2000),actor.id) returning id into vid;
 for m in select * from jsonb_array_elements(payload->'mappings') loop
 aid:=(m->>'asset_id')::uuid;did:=(m->>'deliverable_id')::uuid;
 if not exists(select 1 from public.assets where id=aid and request_id=rid and purpose='review' and ready) then raise exception 'Asset review tidak valid';end if;
 if exists(select 1 from public.assets where id=aid and mime_type='application/pdf') and (m->>'page_number') is null then raise exception 'Pemetaan PDF memerlukan nomor halaman';end if;
 if (select count(*) from jsonb_array_elements(payload->'mappings') x where x->>'asset_id'=aid::text)>1 and not exists(select 1 from public.assets where id=aid and mime_type='application/pdf') then raise exception 'Satu gambar tidak dapat mewakili beberapa output';end if;
 insert into public.version_assets(request_id,review_version_id,asset_id,deliverable_id,page_number) values(rid,vid,aid,did,(m->>'page_number')::integer);
 end loop;
 select member_id into pid from public.request_assignments where request_id=rid and assignment_role='pic' and ended_at is null;
 update public.requests set first_review_pic_id=case when first_review_at is null then pid else first_review_pic_id end,first_review_at=coalesce(first_review_at,now()) where id=rid;
 next_state:='IN_REVIEW';summary:='Versi '||vno||' siap direview';
 elsif action in ('approve','revision') then
 vid:=(payload->>'version_id')::uuid;
 if actor.id<>r.requester_id or r.status<>'IN_REVIEW' or vid is null or vid<>(select id from public.review_versions where request_id=rid order by version_no desc limit 1) then raise exception 'Keputusan atau versi tidak valid' using errcode='40001';end if;
 if action='approve' and coalesce((payload->>'checked')::boolean,false)=false then raise exception 'Konfirmasi persetujuan seluruh versi';end if;
 if action='revision' and length(why)<3 then raise exception 'Alasan revisi wajib diisi';end if;
 insert into public.review_decisions(request_id,review_version_id,actor_id,decision,reason,checklist_confirmed) values(rid,vid,actor.id,action,why,action='approve');
 if action='approve' then
 next_state:='COMPLETED';summary:='Seluruh versi disetujui requester';
 select member_id into pid from public.request_assignments where request_id=rid and assignment_role='pic' and ended_at is null;
 update public.requests set accepted_at=now(),accepted_version_id=vid,accepted_pic_id=pid,accepted_due_at=agreed_due_at where id=rid;
 insert into public.acceptance_members(request_id,member_id,role_at_acceptance) select rid,member_id,assignment_role from public.request_assignments where request_id=rid and ended_at is null;
 insert into public.integration_jobs(request_id,review_version_id,idempotency_key) values(rid,vid,'final:'||vid) on conflict(idempotency_key) do nothing;
 else next_state:='REVISION_REQUESTED';summary:='Revisi diminta: '||why;end if;
 elsif action='cancel' then
 if length(why)<3 or r.status in ('DRAFT','COMPLETED','CANCELLED') or (r.status in ('SUBMITTED','NEEDS_INFO') and actor.id<>r.requester_id and not public.is_staff()) or (r.status not in ('SUBMITTED','NEEDS_INFO') and not public.is_team(rid,true)) then raise exception 'Pembatalan tidak diizinkan' using errcode='42501';end if;
 next_state:='CANCELLED';summary:='Dibatalkan: '||why;update public.requests set cancel_reason=why where id=rid;
 elsif action='comment' then
 if length(trim(payload->>'body')) not between 1 and 5000 or payload->>'visibility' not in ('shared','internal') or (payload->>'visibility'='internal' and not public.is_staff()) or (payload->>'version_id' is null and not public.is_staff()) then raise exception 'Komentar tidak diizinkan';end if;
 vid:=(payload->>'version_id')::uuid;did:=(payload->>'deliverable_id')::uuid;
 if did is not null and not exists(select 1 from public.version_assets where request_id=rid and review_version_id=vid and deliverable_id=did) then raise exception 'Output tidak ada dalam versi';end if;
 insert into public.review_comments(request_id,review_version_id,deliverable_id,author_id,body,visibility) values(rid,vid,did,actor.id,trim(payload->>'body'),payload->>'visibility');
 if payload->>'visibility'='shared' then summary:='Komentar baru';end if;
 elsif action='archive' then
 if not public.is_team(rid,true) or r.status<>'COMPLETED' or not coalesce((payload->>'checked')::boolean,false) then raise exception 'Konfirmasi arsip tidak diizinkan';end if;
 if payload->>'drive_url' !~ '^https://(drive|docs)\.google\.com/(file/d/|drive/folders/|document/d/|presentation/d/|spreadsheets/d/)[A-Za-z0-9_-]+' then raise exception 'Tautan Drive tidak valid';end if;
 update public.integration_jobs set drive_url=payload->>'drive_url',confirmed_by=actor.id,confirmed_at=now(),status='succeeded',attempts=attempts+1 where request_id=rid and review_version_id=r.accepted_version_id;
 summary:='Arsip versi final dikonfirmasi manual oleh DCM (bukan verifikasi API)';
 else raise exception 'Perintah tidak dikenal';end if;
 update public.requests set status=next_state,row_version=row_version+1,updated_at=now() where id=rid returning * into r;
 if summary is not null then perform public.emit_event(rid,action,summary,old_state,next_state);end if;
 return to_jsonb(r);
end$$;

create function public.register_asset(payload jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.requests;a public.assets;rid uuid:=(payload->>'request_id')::uuid;purpose text:=payload->>'purpose';url text:=payload->>'drive_url';aid uuid:=gen_random_uuid();mime text:=payload->>'mime_type';begin
 select * into r from public.requests where id=rid for update;
 if public.active_role() is null or r.id is null or (purpose='reference' and (r.requester_id<>auth.uid() or r.status not in ('DRAFT','NEEDS_INFO'))) or (purpose in ('review','working') and (not public.is_team(rid) or r.status<>'IN_PROGRESS')) or purpose not in ('reference','review','working') then raise exception 'Upload tidak diizinkan' using errcode='42501';end if;
 if url is not null then
 if url !~ '^https://(drive|docs)\.google\.com/(file/d/|drive/folders/|document/d/|presentation/d/|spreadsheets/d/)[A-Za-z0-9_-]+' then raise exception 'Tautan Drive tidak valid';end if;
 else
 if mime not in ('image/png','image/jpeg','image/webp','application/pdf') or (payload->>'byte_size')::bigint not between 1 and (case when mime='application/pdf' then 26214400 else 10485760 end) then raise exception 'Jenis atau ukuran file tidak diizinkan';end if;
 end if;
 insert into public.assets(id,request_id,uploaded_by,purpose,filename,mime_type,byte_size,private_object_path,drive_url,ready) values(aid,rid,auth.uid(),purpose,left(payload->>'filename',200),mime,(payload->>'byte_size')::bigint,case when url is null then rid||'/'||aid end,url,url is not null) returning * into a;
 return to_jsonb(a);
end$$;

create function public.finalize_asset(asset_id uuid) returns void language plpgsql security definer set search_path='' as $$begin
 if public.active_role() is null or not exists(select 1 from public.assets a join storage.objects o on o.name=a.private_object_path and o.bucket_id='grafis-private' where a.id=asset_id and a.uploaded_by=auth.uid() and not a.ready and (o.metadata->>'size')::bigint=a.byte_size and o.metadata->>'mimetype'=a.mime_type) then raise exception 'File belum terverifikasi';end if;
 update public.assets set ready=true where id=asset_id;
end$$;

create function public.admin_command(action text,payload jsonb) returns void language plpgsql security definer set search_path='' as $$
declare target uuid:=(payload->>'id')::uuid;conf jsonb;k text;option jsonb;tid uuid;next_no integer;begin
 if public.active_role()<>'super_admin' or public.active_role() is null then raise exception 'Hanya super admin' using errcode='42501';end if;
 -- Global account lock makes last-admin validation atomic even across two different profile rows.
 if action='user' then
 perform pg_advisory_xact_lock(814778);
 if exists(select 1 from public.profiles where id=target and is_active and role='super_admin') and (payload->>'role'<>'super_admin' or not (payload->>'is_active')::boolean) and (select count(*) from public.profiles where is_active and role='super_admin')<=1 then raise exception 'Super admin aktif terakhir harus dipertahankan';end if;
 if not (payload->>'is_active')::boolean and exists(select 1 from public.request_assignments a join public.requests r on r.id=a.request_id where a.member_id=target and a.ended_at is null and r.status not in ('COMPLETED','CANCELLED')) then raise exception 'Alihkan semua tugas aktif sebelum menonaktifkan akun';end if;
 update public.profiles set role=(payload->>'role')::public.account_role,is_active=(payload->>'is_active')::boolean,department_id=(payload->>'department_id')::uuid where id=target;
 elsif action='department' then
 if length(trim(payload->>'name')) not between 1 and 100 or payload->>'code' !~ '^[A-Z0-9_-]{2,20}$' then raise exception 'Departemen tidak valid';end if;
 insert into public.departments(id,name,code,is_active) values(coalesce(target,gen_random_uuid()),trim(payload->>'name'),payload->>'code',(payload->>'is_active')::boolean) on conflict(id) do update set name=excluded.name,code=excluded.code,is_active=excluded.is_active;
 elsif action in ('template_save','template_publish','template_active') then
 perform pg_advisory_xact_lock(814779);
 if action='template_active' then update public.templates set is_active=(payload->>'is_active')::boolean where id=target;
 elsif action='template_publish' then update public.template_versions set published_at=now() where id=target and published_at is null;
 else
 conf:=payload->'config';
 if jsonb_typeof(conf)<>'object' or (select count(*) from jsonb_object_keys(conf))>6 then raise exception 'Konfigurasi tidak valid';end if;
 if (conf->>'max_units')::integer not between 1 and 50 or jsonb_typeof(conf->'digital_upload_required')<>'boolean' or jsonb_typeof(conf->'hide_non_content_caption')<>'boolean' then raise exception 'Aturan template tidak valid';end if;
 foreach k in array array['request_type_code','channel_code','content_kind_code','orientation_code'] loop
 if jsonb_array_length(conf->'options'->k) not between 1 and 30 then raise exception 'Pilihan tidak valid';end if;
 for option in select * from jsonb_array_elements(conf->'options'->k) loop if option->>'value' !~ '^[a-z][a-z0-9_]{0,59}$' or length(option->>'label') not between 1 and 100 then raise exception 'Pilihan tidak valid';end if;
 if k='request_type_code' and conf->'unitModes'->>(option->>'value') not in ('slide','frame','scene','item') then raise exception 'Mode unit wajib diisi';end if;end loop;
 end loop;
 select template_id into tid from public.template_versions where id=target;
 if tid is null then select id into tid from public.templates where slug='content-request';end if;
 if exists(select 1 from public.template_versions where id=target and published_at is null) then update public.template_versions set config=conf where id=target;
 else select coalesce(max(version_no),0)+1 into next_no from public.template_versions where template_id=tid;insert into public.template_versions(template_id,version_no,config,created_by) values(tid,next_no,conf,auth.uid());end if;
 end if;
 elsif action='settings' then
 if not exists(select 1 from pg_timezone_names where name=payload->>'timezone') then raise exception 'Zona waktu tidak valid';end if;
 update public.app_settings set value=to_jsonb(payload->>'timezone') where key='display_timezone';
 else raise exception 'Perintah admin tidak dikenal';end if;
 insert into public.audit_logs(actor_id,action,entity_id,reason,safe_payload) values(auth.uid(),action,target,left(payload->>'reason',500),payload-'config');
end$$;

create function public.read_notifications() returns void language sql security definer set search_path='' as $$update public.notifications set read_at=now() where recipient_id=auth.uid() and public.active_role() is not null and read_at is null$$;

-- Bucket is private, object paths generated by the database, uploads never overwrite.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('grafis-private','grafis-private',false,26214400,array['image/png','image/jpeg','image/webp','application/pdf']);
create policy asset_upload on storage.objects for insert to authenticated with check(bucket_id='grafis-private' and exists(select 1 from public.assets a where a.private_object_path=name and a.uploaded_by=auth.uid() and not a.ready and public.active_role() is not null));
create policy asset_download on storage.objects for select to authenticated using(bucket_id='grafis-private' and exists(select 1 from public.assets a where a.private_object_path=name and public.can_read_asset(a.id)));
-- No UPDATE/DELETE storage policies: immutable bytes including historical revisions.
revoke all on all functions in schema public from public,anon,authenticated;
grant execute on function public.active_role(),public.is_staff(),public.can_read_request(uuid),public.is_team(uuid,boolean),public.can_read_asset(uuid),public.list_requests(),public.team_directory(),public.grafis_command(text,jsonb),public.register_asset(jsonb),public.finalize_asset(uuid),public.admin_command(text,jsonb),public.read_notifications() to authenticated;
