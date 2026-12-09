-- Every exposed day-basis selector affects evaluation; all civil dates remain WIB.
do $$declare definition text;begin
 select pg_get_functiondef('public.policy_issues(uuid,jsonb,text,text)'::regprocedure) into definition;
 definition:=replace(definition,
 'today>(r.upload_at at time zone ''Asia/Jakarta'')::date-(rule->>''days'')::integer',
 '(case when rule->>''basis''=''working'' then case when today>(r.upload_at at time zone ''Asia/Jakarta'')::date then -1 else public.working_days(today,(r.upload_at at time zone ''Asia/Jakarta'')::date,conf) end else (r.upload_at at time zone ''Asia/Jakarta'')::date-today end)<(rule->>''days'')::integer');
 definition:=replace(definition,
 'public.working_days(today,(r.agreed_due_at at time zone ''Asia/Jakarta'')::date,conf)<(rule->>''days'')::integer',
 '(case when rule->>''basis''=''calendar'' then (r.agreed_due_at at time zone ''Asia/Jakarta'')::date-today else public.working_days(today,(r.agreed_due_at at time zone ''Asia/Jakarta'')::date,conf) end)<(rule->>''days'')::integer');
 definition:=replace(definition,'hari kerja; hari kerja tidak termasuk Sabtu secara default.','hari (''||(rule->>''basis'')||'', WIB); mengikuti hari kerja/libur versi kebijakan.');
 execute definition;
end$$;
