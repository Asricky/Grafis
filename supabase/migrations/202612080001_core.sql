-- All writes are authorized transaction commands. No browser service key required.
create type public.account_role as enum ('requester','dcm_admin','super_admin');
create type public.request_status as enum ('DRAFT','SUBMITTED','NEEDS_INFO','QUEUED','IN_PROGRESS','IN_REVIEW','REVISION_REQUESTED','COMPLETED','CANCELLED');
create table public.departments(id uuid primary key default gen_random_uuid(),name text not null,code text unique not null,is_active boolean not null default true);
create table public.profiles(id uuid primary key references auth.users(id),email text unique not null,full_name text not null,department_id uuid not null references public.departments,role public.account_role not null,is_active boolean not null default true);
create table public.templates(id uuid primary key default gen_random_uuid(),slug text unique not null,name text not null,is_active boolean not null default true);
create table public.template_versions(id uuid primary key default gen_random_uuid(),template_id uuid not null references public.templates,version_no integer not null check(version_no>0),config jsonb not null,published_at timestamptz,created_by uuid references public.profiles,unique(template_id,version_no));
create sequence public.request_number;
create table public.requests(
 id uuid primary key default gen_random_uuid(),request_code text unique,requester_id uuid not null references public.profiles,
 template_version_id uuid not null references public.template_versions,status public.request_status not null default 'DRAFT',title text not null default '',
 brief jsonb not null default '{}',submitted_brief jsonb, row_version integer not null default 1,
 requester_name_snapshot text,requester_email_snapshot text,department_name_snapshot text,
 upload_at timestamptz,requested_due_at timestamptz,agreed_due_at timestamptz,original_agreed_due_at timestamptz,
 submitted_at timestamptz,first_started_at timestamptz,first_review_at timestamptz,first_review_pic_id uuid references public.profiles,
 accepted_at timestamptz,accepted_version_id uuid,accepted_pic_id uuid references public.profiles,accepted_due_at timestamptz,
 previous_request_id uuid references public.requests,cancel_reason text,created_at timestamptz not null default now(),updated_at timestamptz not null default now()
);
create table public.content_units(id uuid primary key,request_id uuid not null references public.requests,sort_order integer not null check(sort_order>0),unit_kind text not null check(unit_kind in ('slide','frame','scene','item')),title text not null,copy_doc jsonb not null,notes_doc jsonb not null,no_copywriting boolean not null,unique(request_id,id),unique(request_id,sort_order) deferrable initially deferred);
create table public.assets(id uuid primary key default gen_random_uuid(),request_id uuid not null references public.requests,uploaded_by uuid not null references public.profiles,purpose text not null check(purpose in ('reference','working','review')),filename text not null,mime_type text,byte_size bigint,private_object_path text unique,drive_url text,ready boolean not null default false,created_at timestamptz not null default now(),unique(request_id,id),check((private_object_path is null)<>(drive_url is null)));
create table public.brief_references(id uuid primary key,request_id uuid not null references public.requests,content_unit_id uuid,label text not null,external_url text,asset_id uuid,sort_order integer not null,foreign key(request_id,content_unit_id) references public.content_units(request_id,id),foreign key(request_id,asset_id) references public.assets(request_id,id),check((external_url is null)<>(asset_id is null)));
create table public.request_brief_revisions(id uuid primary key default gen_random_uuid(),request_id uuid not null references public.requests,revision_no integer not null,template_version_id uuid not null references public.template_versions,snapshot_json jsonb not null,created_by uuid not null references public.profiles,created_at timestamptz not null default now(),unique(request_id,revision_no),unique(request_id,id));
create table public.brief_revision_assets(request_id uuid not null,brief_revision_id uuid not null,asset_id uuid not null,primary key(brief_revision_id,asset_id),foreign key(request_id,brief_revision_id) references public.request_brief_revisions(request_id,id),foreign key(request_id,asset_id) references public.assets(request_id,id));
create table public.request_deliverables(id uuid primary key default gen_random_uuid(),request_id uuid not null references public.requests,content_unit_id uuid,label text not null,sort_order integer not null,unique(request_id,id),foreign key(request_id,content_unit_id) references public.content_units(request_id,id));
create table public.request_assignments(id uuid primary key default gen_random_uuid(),request_id uuid not null references public.requests,member_id uuid not null references public.profiles,assignment_role text not null check(assignment_role in ('pic','contributor')),assigned_at timestamptz not null default now(),ended_at timestamptz);
create unique index one_pic on public.request_assignments(request_id) where ended_at is null and assignment_role='pic';
create unique index one_member on public.request_assignments(request_id,member_id) where ended_at is null;
create table public.review_versions(id uuid primary key default gen_random_uuid(),request_id uuid not null references public.requests,version_no integer not null,note text not null default '',published_at timestamptz not null default now(),created_by uuid not null references public.profiles,unique(request_id,version_no),unique(request_id,id));
alter table public.requests add foreign key(id,accepted_version_id) references public.review_versions(request_id,id);
create table public.version_assets(id uuid primary key default gen_random_uuid(),request_id uuid not null,review_version_id uuid not null,asset_id uuid not null,deliverable_id uuid not null,page_number integer check(page_number>0),foreign key(request_id,review_version_id) references public.review_versions(request_id,id),foreign key(request_id,asset_id) references public.assets(request_id,id),foreign key(request_id,deliverable_id) references public.request_deliverables(request_id,id),unique(review_version_id,deliverable_id));
create table public.review_comments(id uuid primary key default gen_random_uuid(),request_id uuid not null references public.requests,review_version_id uuid,deliverable_id uuid,author_id uuid not null references public.profiles,body text not null check(length(trim(body)) between 1 and 5000),visibility text not null check(visibility in ('shared','internal')),created_at timestamptz not null default now(),foreign key(request_id,review_version_id) references public.review_versions(request_id,id),foreign key(request_id,deliverable_id) references public.request_deliverables(request_id,id));
create table public.review_decisions(id uuid primary key default gen_random_uuid(),request_id uuid not null,review_version_id uuid unique not null,actor_id uuid not null references public.profiles,decision text not null check(decision in ('approve','revision')),reason text,checklist_confirmed boolean not null,decided_at timestamptz not null default now(),foreign key(request_id,review_version_id) references public.review_versions(request_id,id));
create table public.acceptance_members(request_id uuid not null references public.requests,member_id uuid not null references public.profiles,role_at_acceptance text not null,accepted_at timestamptz not null default now(),primary key(request_id,member_id));
create table public.request_events(id uuid primary key default gen_random_uuid(),request_id uuid not null references public.requests,actor_id uuid not null references public.profiles,event_type text not null,from_status public.request_status,to_status public.request_status,summary text not null,occurred_at timestamptz not null default now());
create table public.notifications(id uuid primary key default gen_random_uuid(),recipient_id uuid not null references public.profiles,request_id uuid not null references public.requests,event_id uuid not null references public.request_events,message text not null,read_at timestamptz,created_at timestamptz not null default now(),unique(recipient_id,event_id));
create table public.audit_logs(id uuid primary key default gen_random_uuid(),actor_id uuid not null references public.profiles,action text not null,entity_id uuid,reason text,safe_payload jsonb not null default '{}',created_at timestamptz not null default now());
create table public.app_settings(key text primary key,value jsonb not null);
insert into public.app_settings values ('display_timezone','"Asia/Jakarta"'),('drive_mode','"manual"');
create table public.integration_jobs(id uuid primary key default gen_random_uuid(),request_id uuid not null references public.requests,review_version_id uuid not null references public.review_versions,idempotency_key text unique not null,status text not null default 'needs_action' check(status in ('needs_action','pending','running','failed','succeeded')),attempts integer not null default 0,drive_url text,last_error_safe text,confirmed_by uuid references public.profiles,confirmed_at timestamptz,created_at timestamptz not null default now());
create index request_owner on public.requests(requester_id,updated_at desc);
create index request_queue on public.requests(status,agreed_due_at);
create index assignment_member on public.request_assignments(member_id,ended_at);
create index units_order on public.content_units(request_id,sort_order);
create index reference_request on public.brief_references(request_id,content_unit_id);
create index event_order on public.request_events(request_id,occurred_at);
create index notification_recipient on public.notifications(recipient_id,read_at);

create function public.active_role() returns public.account_role language sql stable security definer set search_path='' as $$select role from public.profiles where id=auth.uid() and is_active$$;
create function public.is_staff() returns boolean language sql stable security definer set search_path='' as $$select coalesce(public.active_role() in ('dcm_admin','super_admin'),false)$$;
create function public.can_read_request(rid uuid) returns boolean language sql stable security definer set search_path='' as $$select public.active_role() is not null and exists(select 1 from public.requests r where r.id=rid and (r.requester_id=auth.uid() or (public.is_staff() and r.status<>'DRAFT')))$$;
create function public.is_team(rid uuid,pic_only boolean default false) returns boolean language sql stable security definer set search_path='' as $$select public.active_role()='super_admin' or (public.is_staff() and exists(select 1 from public.request_assignments where request_id=rid and member_id=auth.uid() and ended_at is null and (not pic_only or assignment_role='pic')))$$;
create function public.can_read_asset(aid uuid) returns boolean language sql stable security definer set search_path='' as $$
 select public.active_role() is not null and exists(select 1 from public.assets a join public.requests r on r.id=a.request_id where a.id=aid and public.can_read_request(r.id) and (
 (a.purpose='reference' and (r.requester_id=auth.uid() or exists(select 1 from public.brief_revision_assets x where x.asset_id=a.id)))
 or (a.purpose in ('working','review') and (public.is_staff() or exists(select 1 from public.version_assets v where v.asset_id=a.id)))))$$;

-- Sensitive draft JSON cannot be selected directly by staff. Read projection substitutes last submitted snapshot.
revoke all on all tables in schema public from anon,authenticated;
do $$declare t text;begin foreach t in array array['departments','profiles','templates','template_versions','requests','content_units','assets','brief_references','request_brief_revisions','brief_revision_assets','request_deliverables','request_assignments','review_versions','version_assets','review_comments','review_decisions','acceptance_members','request_events','notifications','audit_logs','app_settings','integration_jobs'] loop execute format('alter table public.%I enable row level security',t);execute format('grant select on public.%I to authenticated',t);end loop;end$$;
revoke select on public.requests from authenticated;
grant select(id,request_code,requester_id,template_version_id,status,title,row_version,submitted_brief,requester_name_snapshot,requester_email_snapshot,department_name_snapshot,upload_at,requested_due_at,agreed_due_at,original_agreed_due_at,submitted_at,first_started_at,first_review_at,first_review_pic_id,accepted_at,accepted_version_id,accepted_pic_id,accepted_due_at,previous_request_id,cancel_reason,created_at,updated_at) on public.requests to authenticated;
create policy requests_read on public.requests for select to authenticated using(public.can_read_request(id));
create policy profiles_read on public.profiles for select to authenticated using(public.active_role()='super_admin' or id=auth.uid());
create policy departments_read on public.departments for select to authenticated using(public.active_role() is not null);
create policy templates_read on public.templates for select to authenticated using(public.active_role() is not null);
create policy template_versions_read on public.template_versions for select to authenticated using(public.active_role() is not null and (published_at is not null or public.active_role()='super_admin'));
create policy units_read on public.content_units for select to authenticated using(public.active_role() is not null and exists(select 1 from public.requests r where r.id=request_id and r.requester_id=auth.uid()));
create policy references_read on public.brief_references for select to authenticated using(public.active_role() is not null and exists(select 1 from public.requests r where r.id=request_id and r.requester_id=auth.uid()));
create policy assets_read on public.assets for select to authenticated using(public.can_read_asset(id));
do $$declare t text;begin foreach t in array array['request_brief_revisions','brief_revision_assets','request_deliverables','request_assignments','review_versions','version_assets','review_decisions','request_events','integration_jobs'] loop execute format('create policy parent_read on public.%I for select to authenticated using(public.can_read_request(request_id))',t);end loop;end$$;
create policy comments_read on public.review_comments for select to authenticated using(public.can_read_request(request_id) and (visibility='shared' or public.is_staff()));
create policy acceptance_read on public.acceptance_members for select to authenticated using(public.active_role()='super_admin' or (public.is_staff() and member_id=auth.uid()));
create policy notifications_read on public.notifications for select to authenticated using(public.active_role() is not null and recipient_id=auth.uid());
create policy audit_read on public.audit_logs for select to authenticated using(public.active_role()='super_admin');
create policy settings_read on public.app_settings for select to authenticated using(public.active_role() is not null);

create function public.list_requests() returns setof jsonb language sql stable security definer set search_path='' as $$
 select to_jsonb(r)||jsonb_build_object('brief',case when r.requester_id=auth.uid() then r.brief else r.submitted_brief end) from public.requests r where public.can_read_request(r.id) order by r.updated_at desc,r.id$$;
create function public.team_directory() returns table(id uuid,full_name text,role public.account_role,is_active boolean) language sql stable security definer set search_path='' as $$select p.id,p.full_name,p.role,p.is_active from public.profiles p where public.active_role() is not null and p.role in ('dcm_admin','super_admin')$$;

create function public.assert_https(v text) returns void language plpgsql immutable set search_path='' as $$begin if v is null or v !~ '^https://[A-Za-z0-9][A-Za-z0-9.-]+(:[0-9]+)?([/?#][^[:space:]]*)?$' or v ~ '[<>"\\]' then raise exception 'Tautan HTTPS tidak valid';end if;end$$;
create function public.assert_rich(doc jsonb,depth integer default 0) returns void language plpgsql immutable set search_path='' as $$
declare n jsonb;m jsonb;k text;typ text:=doc->>'type';begin
 if depth>12 or jsonb_typeof(doc)<>'object' or typ is null or typ not in ('doc','paragraph','text','hardBreak','bulletList','orderedList','listItem') or length(doc::text)>200000 then raise exception 'Format teks tidak aman';end if;
 for k in select jsonb_object_keys(doc) loop if k not in ('type','text','content','marks','attrs') then raise exception 'Atribut teks tidak aman';end if;end loop;
 if doc ? 'attrs' and not(typ='orderedList' and ((doc->'attrs')-'start')='{}'::jsonb and (doc->'attrs'->>'start')~'^[1-9][0-9]{0,3}$') then raise exception 'Atribut teks tidak aman';end if;
 if doc ? 'marks' then for m in select * from jsonb_array_elements(doc->'marks') loop
 if m->>'type' not in ('bold','italic','link') or m->>'type' is null then raise exception 'Format teks tidak aman';end if;
 if m->>'type'='link' then perform public.assert_https(m->'attrs'->>'href');elsif m ? 'attrs' then raise exception 'Format teks tidak aman';end if;end loop;end if;
 if doc ? 'content' then for n in select * from jsonb_array_elements(doc->'content') loop perform public.assert_rich(n,depth+1);end loop;end if;
end$$;
create function public.rich_text(doc jsonb) returns text language sql immutable set search_path='' as $$select coalesce(string_agg(x.value->>'text',''),'') from jsonb_path_query(doc,'$.** ? (@.type == "text")') x(value)$$;

create function public.validate_brief(b jsonb,conf jsonb,old jsonb,submitting boolean) returns void language plpgsql set search_path='' as $$
declare k text;u jsonb;ref jsonb;d text;ids uuid[]:='{}';physical boolean;begin
 if jsonb_typeof(b)<>'object' or length(b::text)>2000000 then raise exception 'Brief tidak valid';end if;
 for k in select jsonb_object_keys(b) loop if k not in ('title','request_type_code','channel_code','content_kind_code','orientation_code','size_text','other_request_text','is_ads','upload_at','requested_due_at','global_guidelines_doc','caption_doc','units','references') then raise exception 'Field tidak dikenal';end if;end loop;
 foreach k in array array['title','request_type_code','channel_code','content_kind_code','orientation_code','size_text','other_request_text'] loop if jsonb_typeof(b->k)<>'string' then raise exception 'Field teks tidak valid';end if;end loop;
 if length(b->>'title')>200 or length(b->>'size_text')>200 or length(b->>'other_request_text')>2000 then raise exception 'Field terlalu panjang';end if;
 if b->'is_ads'<>'null'::jsonb and jsonb_typeof(b->'is_ads')<>'boolean' then raise exception 'Ads harus boolean';end if;
 foreach k in array array['request_type_code','channel_code','content_kind_code','orientation_code'] loop
 if coalesce(b->>k,'')<>'' and not exists(select 1 from jsonb_array_elements(conf->'options'->k) o where o->>'value'=b->>k) then raise exception 'Pilihan template tidak valid: %',k;end if;end loop;
 perform public.assert_rich(b->'global_guidelines_doc');perform public.assert_rich(b->'caption_doc');
 if jsonb_typeof(b->'units')<>'array' or jsonb_array_length(b->'units')>least(coalesce((conf->>'max_units')::integer,50),50) then raise exception 'Jumlah unit tidak valid';end if;
 for u in select * from jsonb_array_elements(b->'units') loop
 if (u->>'id')::uuid=any(ids) then raise exception 'ID unit duplikat';end if;ids:=array_append(ids,(u->>'id')::uuid);
 if length(u->>'title')>160 or jsonb_typeof(u->'no_copywriting')<>'boolean' then raise exception 'Unit tidak valid';end if;
 perform public.assert_rich(u->'copy_doc');perform public.assert_rich(u->'notes_doc');
 if submitting and ((not (u->>'no_copywriting')::boolean and trim(public.rich_text(u->'copy_doc'))='') or ((u->>'no_copywriting')::boolean and trim(public.rich_text(u->'notes_doc'))='' and jsonb_array_length(u->'references')=0)) then raise exception 'Lengkapi copywriting atau notes/referensi';end if;
 end loop;
 for ref in select value from jsonb_array_elements(b->'references') union all select rr.value from jsonb_array_elements(b->'units') uu cross join lateral jsonb_array_elements(uu->'references') rr loop
 if length(trim(ref->>'label')) not between 1 and 150 or ((ref->>'external_url') is null)=((ref->>'asset_id') is null) then raise exception 'Referensi tidak valid';end if;
 if ref->>'external_url' is not null then perform public.assert_https(ref->>'external_url');end if;end loop;
 if not submitting then return;end if;
 if trim(b->>'title')='' or b->>'request_type_code'='' or b->>'channel_code'='' or b->>'content_kind_code'='' or b->'is_ads'='null'::jsonb or jsonb_array_length(b->'units')<1 then raise exception 'Lengkapi semua field wajib';end if;
 physical:=(b->>'request_type_code'='physical' or b->>'channel_code'='physical');
 if physical and (trim(b->>'size_text') in ('','-') or b->>'orientation_code'='') then raise exception 'Physical memerlukan Size dan Orientation';end if;
 if b->>'request_type_code'='others' and trim(b->>'other_request_text')='' then raise exception 'Jelaskan request Others';end if;
 if coalesce((conf->>'digital_upload_required')::boolean,true) and not physical and b->>'content_kind_code'='content' and b->>'upload_at' is null then raise exception 'Jadwal upload wajib diisi';end if;
 if b->>'requested_due_at' is null then raise exception 'Deadline wajib diisi';end if;
 foreach d in array array['requested_due_at','upload_at'] loop if b->>d is not null and (b->>d)::timestamptz<=now() and (old->>d is null or (b->>d)::timestamptz<>(old->>d)::timestamptz) then raise exception 'Tanggal baru harus di masa depan';end if;end loop;
 if (b->>'requested_due_at')::timestamptz>(b->>'upload_at')::timestamptz then raise exception 'Deadline harus sebelum upload';end if;
end$$;

create function public.emit_event(rid uuid,kind text,summary text,from_state public.request_status,to_state public.request_status) returns void language plpgsql set search_path='' as $$declare eid uuid;begin
 insert into public.request_events(request_id,actor_id,event_type,summary,from_status,to_status) values(rid,auth.uid(),kind,summary,from_state,to_state) returning id into eid;
 insert into public.notifications(recipient_id,request_id,event_id,message)
 select distinct p.id,rid,eid,summary from public.profiles p where p.is_active and p.id<>auth.uid() and (p.id=(select requester_id from public.requests where id=rid) or (kind='submit' and p.role in ('dcm_admin','super_admin')) or exists(select 1 from public.request_assignments a where a.request_id=rid and a.member_id=p.id and a.ended_at is null));
end$$;
