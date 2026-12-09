alter function public.admin_command(text,jsonb) rename to admin_command_before_controls;
create function public.admin_command(action text,payload jsonb) returns void language plpgsql security definer set search_path='' as $$declare conf jsonb:=payload->'config';target uuid;field text;source_enabled boolean;begin
 if public.active_role() is distinct from 'super_admin' then raise exception 'Hanya super admin' using errcode='42501';end if;
 if action='user' and ((payload->>'role')='requester' or not coalesce((payload->>'is_active')::boolean,true)) and exists(select 1 from public.operational_assignments a join public.requests r on r.id=a.request_id where a.member_id=(payload->>'id')::uuid and a.ended_at is null and r.status<>'CANCELLED' and (a.responsibility='social_publisher' and exists(select 1 from public.request_publication p where p.request_id=r.id and p.state in ('scheduled','unscheduled')) or r.status<>'COMPLETED')) then raise exception 'Alihkan tanggung jawab Content/Sosmed sebelum mengubah akses';end if;
 if action='template_save' then
 if conf ? 'sectionOrder' and (jsonb_typeof(conf->'sectionOrder')<>'array' or jsonb_array_length(conf->'sectionOrder')<>4 or not(conf->'sectionOrder' @> '["informasi","detail","content","caption"]'::jsonb)) then raise exception 'Urutan harus memuat empat bagian brief tepat satu kali';end if;
 if conf ? 'extraRequired' then if jsonb_typeof(conf->'extraRequired')<>'array' or jsonb_array_length(conf->'extraRequired')>7 then raise exception 'Aturan field tidak valid';end if;for field in select jsonb_array_elements_text(conf->'extraRequired') loop if field not in ('caption_doc','global_guidelines_doc','size_text','orientation_code','external_brief_url','work_program_id','format_code') then raise exception 'Field persyaratan tidak didukung';end if;end loop;end if;
 select format_enabled into source_enabled from public.template_versions where id=(payload->>'id')::uuid;
 perform public.admin_command_before_controls(action,jsonb_set(payload,'{config}',conf-array['sectionOrder','extraRequired']));
 select id into target from public.template_versions where published_at is null and template_id=(select template_id from public.template_versions where id=(payload->>'id')::uuid) order by version_no desc limit 1;
 update public.template_versions set config=conf,format_enabled=coalesce(source_enabled,false) where id=target;
 else perform public.admin_command_before_controls(action,payload);end if;
end$$;
alter function public.validate_brief(jsonb,jsonb,jsonb,boolean) rename to validate_brief_before_controls;
create function public.validate_brief(b jsonb,conf jsonb,old jsonb,submitting boolean) returns void language plpgsql set search_path='' as $$declare field text;begin
 perform public.validate_brief_before_controls(b,conf,old,submitting);
 if submitting then for field in select jsonb_array_elements_text(coalesce(conf->'extraRequired','[]')) loop
 if field='caption_doc' and b->>'content_kind_code'='non_content' and coalesce((conf->>'hide_non_content_caption')::boolean,true) then continue;end if;
 if field in ('caption_doc','global_guidelines_doc') then if trim(public.rich_text(b->field))='' then raise exception 'Lengkapi field %',field;end if;
 elsif coalesce(trim(b->>field),'')='' then raise exception 'Lengkapi field %',field;end if;
 end loop;end if;
end$$;
revoke all on function public.admin_command_before_controls(text,jsonb),public.validate_brief(jsonb,jsonb,jsonb,boolean) from public,anon,authenticated;
revoke all on function public.admin_command(text,jsonb) from public,anon;
grant execute on function public.admin_command(text,jsonb) to authenticated;
