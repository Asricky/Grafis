-- Clients can stage an object but cannot certify its bytes. Only the application
-- server, after magic-byte validation and successful non-overwriting upload, finalizes.
revoke execute on function public.finalize_asset(uuid) from authenticated;
create function public.finalize_asset_checked(asset_id uuid,actor_id uuid) returns void language plpgsql security definer set search_path='' as $$begin
 if not exists(select 1 from public.profiles p join auth.users u on u.id=p.id where p.id=actor_id and p.is_active and u.email_confirmed_at is not null) then raise exception 'Akun tidak aktif';end if;
 if not exists(select 1 from public.assets a join storage.objects o on o.name=a.private_object_path and o.bucket_id='grafis-private' where a.id=asset_id and a.uploaded_by=actor_id and not a.ready and (o.metadata->>'size')::bigint=a.byte_size and o.metadata->>'mimetype'=a.mime_type) then raise exception 'File belum terverifikasi';end if;
 update public.assets set ready=true where id=asset_id;
end$$;
revoke all on function public.finalize_asset_checked(uuid,uuid) from public,anon,authenticated;
grant execute on function public.finalize_asset_checked(uuid,uuid) to service_role;
