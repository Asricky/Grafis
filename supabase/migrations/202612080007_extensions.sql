alter function public.validate_brief(jsonb,jsonb,jsonb,boolean) rename to validate_brief_base;
create function public.validate_extensions_definition(fields jsonb) returns void language plpgsql set search_path='' as $$declare f jsonb;k text;begin
 if jsonb_typeof(fields)<>'array' or jsonb_array_length(fields)>12 then raise exception 'Maksimum 12 field tambahan';end if;
 if (select count(distinct v->>'key') from jsonb_array_elements(fields) v)<>jsonb_array_length(fields) then raise exception 'Kode field duplikat';end if;
 for f in select * from jsonb_array_elements(fields) loop
 for k in select jsonb_object_keys(f) loop if k not in ('key','label','type','required','choices') then raise exception 'Atribut field tidak valid';end if;end loop;
 if coalesce(f->>'key','') !~ '^[a-z][a-z0-9_]{0,39}$' or length(coalesce(f->>'label','')) not between 1 and 100 or coalesce(f->>'type','') not in ('text','textarea','number','date','select','url') or jsonb_typeof(f->'required') is distinct from 'boolean' then raise exception 'Field tambahan tidak valid';end if;
 if f->>'type'='select' then if jsonb_typeof(f->'choices') is distinct from 'array' or jsonb_array_length(f->'choices') not between 1 and 30 or exists(select 1 from jsonb_array_elements(f->'choices') x where jsonb_typeof(x)<>'string' or length(x#>>'{}') not between 1 and 100) then raise exception 'Pilihan field tidak valid';end if;end if;
 end loop;
end$$;
create function public.validate_brief(b jsonb,conf jsonb,old jsonb,submitting boolean) returns void language plpgsql set search_path='' as $$declare fields jsonb:=coalesce(conf->'extensionFields','[]');values_json jsonb:=coalesce(b->'extensions','{}');f jsonb;k text;v jsonb;begin
 perform public.validate_brief_base(b-'extensions',conf,old,submitting);
 perform public.validate_extensions_definition(fields);
 if jsonb_typeof(values_json)<>'object' or length(values_json::text)>30000 then raise exception 'Nilai field tambahan tidak valid';end if;
 for k in select jsonb_object_keys(values_json) loop if not exists(select 1 from jsonb_array_elements(fields) x where x->>'key'=k) then raise exception 'Field tambahan tidak dikenal';end if;end loop;
 for f in select * from jsonb_array_elements(fields) loop
 v:=values_json->(f->>'key');
 if v is null or v='null'::jsonb or v='""'::jsonb then if submitting and (f->>'required')::boolean then raise exception 'Lengkapi field %',f->>'label';end if;continue;end if;
 if f->>'type'='number' then if jsonb_typeof(v)<>'number' then raise exception 'Field harus angka';end if;
 else if jsonb_typeof(v)<>'string' or length(v#>>'{}')>2000 then raise exception 'Nilai teks field tidak valid';end if;
 if f->>'type'='url' then perform public.assert_https(v#>>'{}');end if;
 if f->>'type'='date' then if (v#>>'{}') !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'Tanggal tidak valid';end if;perform (v#>>'{}')::date;end if;
 if f->>'type'='select' and not(f->'choices' @> jsonb_build_array(v)) then raise exception 'Pilihan tidak valid';end if;
 end if;
 end loop;
end$$;
alter table public.requests add column brief_json jsonb not null default '{}';
create function public.sync_extensions() returns trigger language plpgsql set search_path='' as $$begin new.brief_json:=coalesce(new.brief->'extensions','{}');return new;end$$;
create trigger normalized_extensions before update of brief on public.requests for each row execute function public.sync_extensions();
alter function public.admin_command(text,jsonb) rename to admin_command_base;
create function public.admin_command(action text,payload jsonb) returns void language plpgsql security definer set search_path='' as $$begin
 if public.active_role() is distinct from 'super_admin' then raise exception 'Hanya super admin' using errcode='42501';end if;
 if action='template_save' then perform public.validate_extensions_definition(coalesce(payload->'config'->'extensionFields','[]'));end if;
 perform public.admin_command_base(action,payload);
end$$;
revoke all on function public.admin_command_base(text,jsonb),public.validate_brief(jsonb,jsonb,jsonb,boolean),public.validate_extensions_definition(jsonb),public.sync_extensions() from public,anon,authenticated;
revoke all on function public.admin_command(text,jsonb) from public,anon;
grant execute on function public.admin_command(text,jsonb) to authenticated;
