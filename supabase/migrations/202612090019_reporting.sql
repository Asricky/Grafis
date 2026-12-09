create function public.request_summary(scope text,filters jsonb,dimension text default 'format') returns setof jsonb language plpgsql stable security definer set search_path='' as $$begin
 if dimension not in ('kind','format','department','program','month') then raise exception 'Kelompok laporan tidak valid';end if;
 return query with authorized as(select v from public.filtered_requests(scope,filters) x(v) where v->>'status'<>'DRAFT'), grouped as(
 select case dimension when 'kind' then case v->'brief'->>'content_kind_code' when 'content' then 'Content' when 'non_content' then 'Non-Content' else 'Belum diketahui' end
 when 'format' then coalesce(nullif(v->'brief'->>'format_label',''),nullif(v->>'format_code',''),'Format lama / belum dipilih')
 when 'department' then coalesce(v->>'department_name_snapshot','Belum diketahui')
 when 'program' then coalesce(v->>'program_name_snapshot','Ad hoc / tanpa proker')
 when 'month' then coalesce(to_char((v->>'submitted_at')::timestamptz at time zone 'Asia/Jakarta','YYYY-MM'),'Belum diketahui') end label,v from authorized)
 select jsonb_build_object('label',label,'requests',count(*),'design_completed',count(*) filter(where v->>'status'='COMPLETED'),'published_manual',count(*) filter(where v->>'publication_state'='published')) from grouped group by label order by count(*) desc,label;
end$$;
revoke all on function public.request_summary(text,jsonb,text) from public,anon;
grant execute on function public.request_summary(text,jsonb,text) to authenticated;
