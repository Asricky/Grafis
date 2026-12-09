create or replace function public.active_role() returns public.account_role language sql stable security definer set search_path='' as $$select p.role from public.profiles p join auth.users u on u.id=p.id where p.id=auth.uid() and p.is_active and u.email_confirmed_at is not null$$;
-- Historical rows have no mutable grants. These triggers also prevent accidental privileged edits.
create function public.immutable_record() returns trigger language plpgsql set search_path='' as $$begin raise exception 'Catatan historis tidak dapat diubah';end$$;
do $$declare t text;begin foreach t in array array['request_brief_revisions','brief_revision_assets','review_versions','version_assets','review_decisions','acceptance_members','request_events','audit_logs'] loop execute format('create trigger immutable_history before update or delete on public.%I for each row execute function public.immutable_record()',t);end loop;end$$;
create function public.template_immutable() returns trigger language plpgsql set search_path='' as $$begin if old.published_at is not null then raise exception 'Template terbit tidak dapat diubah';end if;return new;end$$;
create trigger template_history before update or delete on public.template_versions for each row execute function public.template_immutable();
revoke all on function public.immutable_record(),public.template_immutable() from public,anon,authenticated;
