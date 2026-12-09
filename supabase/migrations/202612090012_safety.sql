alter table public.requests add column deleted_at timestamptz;
alter table public.assets add column page_count integer check(page_count between 1 and 1000);
create table public.asset_cleanup_jobs(id uuid primary key default gen_random_uuid(),request_id uuid not null references public.requests,asset_id uuid unique not null references public.assets,object_path text not null,status text not null default 'pending' check(status in ('pending','failed','done')),attempts integer not null default 0,last_error text,created_at timestamptz not null default now());
alter table public.asset_cleanup_jobs enable row level security;
revoke all on public.asset_cleanup_jobs from anon,authenticated;grant select on public.asset_cleanup_jobs to authenticated;
create policy cleanup_read on public.asset_cleanup_jobs for select to authenticated using(public.active_role()='super_admin');
create or replace function public.can_read_request(rid uuid) returns boolean language sql stable security definer set search_path='' as $$select public.active_role() is not null and exists(select 1 from public.requests r where r.id=rid and r.deleted_at is null and (r.requester_id=auth.uid() or (public.is_staff() and r.status<>'DRAFT')))$$;
create or replace function public.is_owner_request(rid uuid) returns boolean language sql stable security definer set search_path='' as $$select public.active_role() is not null and exists(select 1 from public.requests where id=rid and requester_id=auth.uid() and deleted_at is null)$$;
drop function public.finalize_asset_checked(uuid,uuid);
create function public.finalize_asset_checked(asset_id uuid,actor_id uuid,pdf_pages integer default null) returns void language plpgsql security definer set search_path='' as $$declare a public.assets;begin
 if not exists(select 1 from public.profiles p join auth.users u on u.id=p.id where p.id=actor_id and p.is_active and u.email_confirmed_at is not null) then raise exception 'Akun tidak aktif';end if;
 select x.* into a from public.assets x join storage.objects o on o.name=x.private_object_path and o.bucket_id='grafis-private' where x.id=asset_id and x.uploaded_by=actor_id and not x.ready and (o.metadata->>'size')::bigint=x.byte_size and o.metadata->>'mimetype'=x.mime_type;
 if a.id is null or exists(select 1 from public.requests where id=a.request_id and deleted_at is not null) then raise exception 'File belum terverifikasi';end if;
 if a.mime_type='application/pdf' and (pdf_pages is null or pdf_pages not between 1 and 1000) then raise exception 'Jumlah halaman PDF belum diverifikasi';end if;
 update public.assets set ready=true,page_count=case when mime_type='application/pdf' then pdf_pages end where id=asset_id;
end$$;
alter function public.grafis_command(text,jsonb) rename to grafis_command_v03;
create function public.grafis_command(action text,payload jsonb) returns jsonb language plpgsql security definer set search_path='' as $$declare r public.requests;m jsonb;a public.assets;issues jsonb;issue jsonb;begin
 if public.active_role() is null then raise exception 'Akun tidak diizinkan' using errcode='42501';end if;
 if action='delete_draft' then
 select * into r from public.requests where id=(payload->>'request_id')::uuid for update;
 if r.requester_id is distinct from auth.uid() or r.status<>'DRAFT' or r.submitted_at is not null or r.deleted_at is not null or r.request_code is not null then raise exception 'Hanya draft pribadi yang belum diajukan dapat dihapus' using errcode='42501';end if;
 if r.row_version is distinct from (payload->>'expected_version')::integer then raise exception 'Data berubah. Muat ulang.' using errcode='40001';end if;
 insert into public.asset_cleanup_jobs(request_id,asset_id,object_path) select r.id,x.id,x.private_object_path from public.assets x where x.request_id=r.id and x.private_object_path is not null and not exists(select 1 from public.brief_revision_assets b where b.asset_id=x.id) and not exists(select 1 from public.version_assets v where v.asset_id=x.id) on conflict(asset_id) do nothing;
 update public.requests set deleted_at=now(),row_version=row_version+1 where id=r.id;
 insert into public.audit_logs(actor_id,action,entity_id,safe_payload) values(auth.uid(),'delete_own_draft',r.id,'{}');return jsonb_build_object('id',r.id,'deleted',true);
 end if;
 if action='publish' then
 if not public.can_read_request((payload->>'request_id')::uuid) then raise exception 'Akses ditolak' using errcode='42501';end if;
 for m in select * from jsonb_array_elements(payload->'mappings') loop select * into a from public.assets where id=(m->>'asset_id')::uuid and request_id=(payload->>'request_id')::uuid;if a.mime_type='application/pdf' and (a.page_count is null or (m->>'page_number') is null or (m->>'page_number')::integer not between 1 and a.page_count) then raise exception 'Nomor halaman PDF tidak sesuai file terverifikasi';end if;end loop;
 end if;
 return public.grafis_command_v03(action,payload);
end$$;
create or replace function public.list_requests() returns setof jsonb language sql stable security definer set search_path='' as $$select (to_jsonb(r)-'first_review_pic_id'-'accepted_pic_id'-'brief_json')||jsonb_build_object('brief',case when r.requester_id=auth.uid() then r.brief else r.submitted_brief end,'title',case when r.requester_id=auth.uid() then coalesce(r.brief->>'title',r.title) else r.submitted_brief->>'title' end,'publication_state',p.state,'publication_planned_at',p.planned_at,'actual_publication_at',p.actual_published_at) from public.requests r left join public.request_publication p on p.request_id=r.id where public.can_read_request(r.id) order by r.updated_at desc,r.id$$;
revoke all on function public.grafis_command_v03(text,jsonb),public.finalize_asset_checked(uuid,uuid,integer) from public,anon,authenticated;
revoke all on function public.grafis_command(text,jsonb) from public,anon;
grant execute on function public.grafis_command(text,jsonb) to authenticated;
grant execute on function public.finalize_asset_checked(uuid,uuid,integer) to service_role;
