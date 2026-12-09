-- H+N is evaluated from first submission in WIB, never a message or approval bypass.
do $$declare definition text;begin
 select pg_get_functiondef('public.policy_issues(uuid,jsonb,text,text)'::regprocedure) into definition;
 definition:=replace(definition,'elsif phase=''queue'' and key=''productionTarget''',
 'elsif phase in (''queue'',''triage'') and key=''triageResponse'' and r.submitted_at is not null and (phase=''queue'' or r.status=''SUBMITTED'') then
 n:=case when rule->>''basis''=''working'' then public.working_days((r.submitted_at at time zone ''Asia/Jakarta'')::date,today,conf) else today-(r.submitted_at at time zone ''Asia/Jakarta'')::date end;
 if n>(rule->>''days'')::integer then detail:=''Respons triage melewati H+''||(rule->>''days'')||'' dari pengajuan awal (WIB).'';end if;
 elsif phase=''queue'' and key=''productionTarget''');
 execute definition;
end$$;
