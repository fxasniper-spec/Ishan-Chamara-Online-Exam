-- AcademiaExam schema, generated 2026-12-04 06:21 UTC
-- Run once in a NEW, EMPTY Supabase project (SQL Editor). Contains no data.
set check_function_bodies = off;
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.admins (
  user_id uuid not null
);
create table if not exists public.exam_years (
  id uuid not null default gen_random_uuid(),
  year integer not null,
  label text,
  is_active boolean not null default true,
  created_at timestamp with time zone not null default now()
);
create table if not exists public.papers (
  id text not null,
  title text not null,
  subject text,
  instructions text,
  duration integer not null default 15,
  pass_mark integer not null default 50,
  status text not null default 'Draft'::text,
  target_batches text[] not null default '{}'::text[],
  created_at timestamp with time zone default now()
);
create table if not exists public.pdf_attempts (
  id uuid not null default gen_random_uuid(),
  exam_id uuid not null,
  student_id uuid not null,
  started_at timestamp with time zone not null default now(),
  submitted_at timestamp with time zone,
  answers jsonb not null default '{}'::jsonb,
  flagged jsonb not null default '{}'::jsonb,
  tab_switches integer not null default 0,
  score numeric(8,2),
  correct_count integer,
  wrong_count integer,
  skipped_count integer,
  percentage numeric(5,2),
  time_taken_sec integer,
  auto_submitted boolean not null default false
);
create table if not exists public.pdf_exam_keys (
  exam_id uuid not null,
  q_no integer not null,
  correct integer not null
);
create table if not exists public.pdf_exams (
  id uuid not null default gen_random_uuid(),
  owner_id uuid not null default auth.uid(),
  title text not null,
  subject text,
  grade text,
  duration_min integer not null,
  question_count integer not null,
  marks_per_question numeric(6,2) not null default 1,
  negative_marks numeric(6,2) not null default 0,
  option_count integer not null default 4,
  exam_year_id uuid,
  pdf_path text,
  pdf_size integer,
  exam_code text not null,
  is_published boolean not null default false,
  starts_at timestamp with time zone,
  ends_at timestamp with time zone,
  review_mode text not null default 'after_close'::text,
  created_at timestamp with time zone not null default now()
);
create table if not exists public.published_exam_history (
  id text not null,
  exam_id text not null,
  exam_type text not null,
  exam_name text not null,
  published_at timestamp with time zone not null default now(),
  status text not null default 'Published'::text,
  created_by uuid default auth.uid(),
  exam_year text
);
create table if not exists public.question_answers (
  question_id text not null,
  correct_index integer not null default 0,
  explanation text
);
create table if not exists public.questions (
  id text not null,
  paper_id text not null,
  "position" integer not null default 0,
  text text not null,
  options jsonb not null,
  marks integer not null default 1
);
create table if not exists public.results (
  id text not null,
  student_id text not null,
  student_name text,
  paper_id text not null,
  paper_title text,
  subject text,
  score integer not null,
  total_marks integer not null,
  percentage integer not null,
  passed boolean not null,
  time_taken_sec integer,
  answers jsonb,
  submitted_at timestamp with time zone default now()
);
create table if not exists public.settings (
  id integer not null default 1,
  data jsonb not null default '{}'::jsonb
);
create table if not exists public.students (
  id text not null,
  auth_id uuid,
  name text not null,
  email text,
  phone text,
  batch text not null default '2026 A/L'::text,
  status text not null default 'Active'::text,
  created_at timestamp with time zone default now(),
  exam_year_id uuid,
  nic text,
  whatsapp text,
  address text
);

alter table public.admins add constraint admins_pkey PRIMARY KEY (user_id);
alter table public.exam_years add constraint exam_years_pkey PRIMARY KEY (id);
alter table public.papers add constraint papers_pkey PRIMARY KEY (id);
alter table public.pdf_attempts add constraint pdf_attempts_pkey PRIMARY KEY (id);
alter table public.pdf_exam_keys add constraint pdf_exam_keys_pkey PRIMARY KEY (exam_id, q_no);
alter table public.pdf_exams add constraint pdf_exams_pkey PRIMARY KEY (id);
alter table public.published_exam_history add constraint published_exam_history_pkey PRIMARY KEY (id);
alter table public.question_answers add constraint question_answers_pkey PRIMARY KEY (question_id);
alter table public.questions add constraint questions_pkey PRIMARY KEY (id);
alter table public.results add constraint results_pkey PRIMARY KEY (id);
alter table public.settings add constraint settings_pkey PRIMARY KEY (id);
alter table public.students add constraint students_pkey PRIMARY KEY (id);
alter table public.exam_years add constraint exam_years_year_key UNIQUE (year);
alter table public.pdf_attempts add constraint pdf_attempts_exam_id_student_id_key UNIQUE (exam_id, student_id);
alter table public.pdf_exams add constraint pdf_exams_exam_code_key UNIQUE (exam_code);
alter table public.students add constraint students_auth_id_key UNIQUE (auth_id);
alter table public.exam_years add constraint exam_years_year_check CHECK (((year >= 2000) AND (year <= 2100)));
alter table public.pdf_exam_keys add constraint pdf_exam_keys_correct_check CHECK (((correct >= 1) AND (correct <= 6)));
alter table public.pdf_exam_keys add constraint pdf_exam_keys_q_no_check CHECK ((q_no >= 1));
alter table public.pdf_exams add constraint pdf_exams_check CHECK (((starts_at IS NULL) OR (ends_at IS NULL) OR (ends_at > starts_at)));
alter table public.pdf_exams add constraint pdf_exams_duration_min_check CHECK (((duration_min >= 1) AND (duration_min <= 600)));
alter table public.pdf_exams add constraint pdf_exams_marks_per_question_check CHECK ((marks_per_question > (0)::numeric));
alter table public.pdf_exams add constraint pdf_exams_negative_marks_check CHECK ((negative_marks >= (0)::numeric));
alter table public.pdf_exams add constraint pdf_exams_option_count_check CHECK ((option_count = ANY (ARRAY[4, 5, 6])));
alter table public.pdf_exams add constraint pdf_exams_question_count_check CHECK (((question_count >= 1) AND (question_count <= 200)));
alter table public.pdf_exams add constraint pdf_exams_review_mode_check CHECK ((review_mode = ANY (ARRAY['immediately'::text, 'after_close'::text, 'never'::text])));
alter table public.pdf_exams add constraint pdf_exams_title_check CHECK (((char_length(title) >= 1) AND (char_length(title) <= 200)));
alter table public.published_exam_history add constraint published_exam_history_exam_type_check CHECK ((exam_type = ANY (ARRAY['PDF'::text, 'MCQ'::text])));
alter table public.settings add constraint settings_id_check CHECK ((id = 1));
alter table public.admins add constraint admins_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.pdf_attempts add constraint pdf_attempts_exam_id_fkey FOREIGN KEY (exam_id) REFERENCES pdf_exams(id) ON DELETE CASCADE;
alter table public.pdf_attempts add constraint pdf_attempts_student_id_fkey FOREIGN KEY (student_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.pdf_exam_keys add constraint pdf_exam_keys_exam_id_fkey FOREIGN KEY (exam_id) REFERENCES pdf_exams(id) ON DELETE CASCADE;
alter table public.pdf_exams add constraint pdf_exams_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.question_answers add constraint question_answers_question_id_fkey FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE CASCADE;
alter table public.questions add constraint questions_paper_id_fkey FOREIGN KEY (paper_id) REFERENCES papers(id) ON DELETE CASCADE;
alter table public.students add constraint students_auth_id_fkey FOREIGN KEY (auth_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.students add constraint students_exam_year_id_fkey FOREIGN KEY (exam_year_id) REFERENCES exam_years(id) ON DELETE RESTRICT;

CREATE INDEX idx_published_exam_history_type_date ON public.published_exam_history USING btree (exam_type, published_at DESC);
CREATE INDEX pdf_attempts_exam_idx ON public.pdf_attempts USING btree (exam_id);
CREATE INDEX students_exam_year_idx ON public.students USING btree (exam_year_id);

create or replace view public.pdf_exam_overview with (security_invoker=true) as
 SELECT id AS exam_id,
    ( SELECT count(*) AS count
           FROM pdf_exam_keys k
          WHERE k.exam_id = e.id) AS keys_set,
    ( SELECT count(*) AS count
           FROM pdf_attempts a
          WHERE a.exam_id = e.id AND a.submitted_at IS NOT NULL) AS submitted,
    ( SELECT count(*) AS count
           FROM pdf_attempts a
          WHERE a.exam_id = e.id AND a.submitted_at IS NULL) AS in_progress
   FROM pdf_exams e;

CREATE OR REPLACE FUNCTION public.admin_backup_auth()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
declare u jsonb; i jsonb;
begin
  if not public.is_admin() then raise exception 'Admin access required.' using errcode = '42501'; end if;
  select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) into u from auth.users x;
  select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) into i from auth.identities x;
  return jsonb_build_object('users', u, 'identities', i);
end $function$
;

CREATE OR REPLACE FUNCTION public.admin_backup_rows(p_table text, p_offset integer, p_limit integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare r jsonb;
begin
  if not public.is_admin() then raise exception 'Admin access required.' using errcode = '42501'; end if;
  if not exists (select 1 from pg_class c
                 where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and c.relname = p_table) then
    raise exception 'Unknown table: %', p_table;
  end if;
  execute format(
    'select coalesce(jsonb_agg(to_jsonb(x)), ''[]''::jsonb) from (select * from public.%I order by ctid offset %s limit %s) x',
    p_table, greatest(coalesce(p_offset, 0), 0), greatest(least(coalesce(p_limit, 1000), 2000), 1))
  into r;
  return r;
end $function$
;

CREATE OR REPLACE FUNCTION public.admin_backup_tables()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  rest text[]; ordered text[] := '{}'; t text; progress boolean;
begin
  if not public.is_admin() then raise exception 'Admin access required.' using errcode = '42501'; end if;

  select array_agg(c.relname order by c.relname) into rest
  from pg_class c
  where c.relnamespace = 'public'::regnamespace and c.relkind = 'r';

  while coalesce(array_length(rest, 1), 0) > 0 loop
    progress := false;
    foreach t in array rest loop
      if not exists (
        select 1
        from pg_constraint k
        join pg_class r on r.oid = k.confrelid
        where k.contype = 'f'
          and k.conrelid = ('public.' || quote_ident(t))::regclass
          and r.relnamespace = 'public'::regnamespace
          and r.relname <> t
          and r.relname = any (rest)
      ) then
        ordered := ordered || t;
        rest := array_remove(rest, t);
        progress := true;
      end if;
    end loop;
    if not progress then ordered := ordered || rest; exit; end if;  -- circular fallback
  end loop;

  return to_jsonb(ordered);
end $function$
;

CREATE OR REPLACE FUNCTION public.admin_create_student(p_id text, p_name text, p_email text, p_phone text, p_batch text, p_status text, p_password text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions', 'auth'
AS $function$
declare
  v_uid uuid := gen_random_uuid();
  v_id text := upper(p_id);
  v_login text := lower(p_id) || '@students.classpro.app';
begin
  if not public.is_admin() then raise exception 'Admin only'; end if;
  if v_id !~ '^[A-Z0-9_-]{3,32}$' then raise exception 'Invalid Student ID'; end if;
  if length(coalesce(p_password, '')) < 6 then raise exception 'Password must be at least 6 characters'; end if;
  if exists (select 1 from public.students where id = v_id) then raise exception 'Student ID already exists'; end if;

  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, email_change, email_change_token_new, recovery_token)
  values (
    '00000000-0000-0000-0000-000000000000', v_uid, 'authenticated', 'authenticated', v_login,
    crypt(p_password, gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now(),
    '', '', '', '');

  insert into auth.identities (id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), v_uid,
    jsonb_build_object('sub', v_uid::text, 'email', v_login, 'email_verified', true),
    'email', v_uid::text, now(), now(), now());

  insert into public.students (id, auth_id, name, email, phone, batch, status)
  values (v_id, v_uid, p_name, nullif(p_email, ''), nullif(p_phone, ''), p_batch,
          coalesce(nullif(p_status, ''), 'Active'));
end $function$
;

CREATE OR REPLACE FUNCTION public.admin_delete_student(p_student text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
begin
  if not public.is_admin() then raise exception 'Admin only'; end if;
  delete from auth.users where id = (select auth_id from public.students where id = p_student);
  delete from public.students where id = p_student;
end $function$
;

CREATE OR REPLACE FUNCTION public.admin_restore_auth(p_users jsonb, p_identities jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
declare
  cols text; sets text; n_u integer := 0; n_i integer := 0;
  ok_users jsonb; ok_ids jsonb; skipped jsonb;
begin
  if not public.is_admin() then raise exception 'Admin access required.' using errcode = '42501'; end if;

  -- an account whose e-mail already belongs to a DIFFERENT account is skipped (reported)
  select coalesce(jsonb_agg(u), '[]'::jsonb) into ok_users
  from jsonb_array_elements(coalesce(p_users, '[]'::jsonb)) u
  where not exists (select 1 from auth.users x
                    where lower(x.email) = lower(u ->> 'email') and x.id <> (u ->> 'id')::uuid);
  select coalesce(jsonb_agg(u ->> 'email'), '[]'::jsonb) into skipped
  from jsonb_array_elements(coalesce(p_users, '[]'::jsonb)) u
  where exists (select 1 from auth.users x
                where lower(x.email) = lower(u ->> 'email') and x.id <> (u ->> 'id')::uuid);

  select string_agg(quote_ident(a.attname), ', ' order by a.attnum),
         string_agg(quote_ident(a.attname) || ' = excluded.' || quote_ident(a.attname), ', ' order by a.attnum)
           filter (where a.attname <> 'id')
    into cols, sets
  from pg_attribute a
  where a.attrelid = 'auth.users'::regclass and a.attnum > 0 and not a.attisdropped and a.attgenerated = '';

  execute format(
    'insert into auth.users (%s) select %s from jsonb_populate_recordset(null::auth.users, $1) on conflict (id) do update set %s',
    cols, cols, sets) using ok_users;
  get diagnostics n_u = row_count;

  select coalesce(jsonb_agg(i), '[]'::jsonb) into ok_ids
  from jsonb_array_elements(coalesce(p_identities, '[]'::jsonb)) i
  where exists (select 1 from auth.users x where x.id = (i ->> 'user_id')::uuid)
    and not exists (select 1 from auth.identities y
                    where y.provider_id = i ->> 'provider_id' and y.provider = i ->> 'provider'
                      and y.id <> (i ->> 'id')::uuid);

  select string_agg(quote_ident(a.attname), ', ' order by a.attnum),
         string_agg(quote_ident(a.attname) || ' = excluded.' || quote_ident(a.attname), ', ' order by a.attnum)
           filter (where a.attname <> 'id')
    into cols, sets
  from pg_attribute a
  where a.attrelid = 'auth.identities'::regclass and a.attnum > 0 and not a.attisdropped and a.attgenerated = '';

  execute format(
    'insert into auth.identities (%s) select %s from jsonb_populate_recordset(null::auth.identities, $1) on conflict (id) do update set %s',
    cols, cols, sets) using ok_ids;
  get diagnostics n_i = row_count;

  return jsonb_build_object('users', n_u, 'identities', n_i, 'skipped_emails', skipped);
end $function$
;

CREATE OR REPLACE FUNCTION public.admin_restore_prepare(p_tables jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare ts text[]; t text; missing text[] := '{}';
begin
  if not public.is_admin() then raise exception 'Admin access required.' using errcode = '42501'; end if;

  select array_agg(x) into ts from jsonb_array_elements_text(p_tables) x;
  if ts is null then raise exception 'The backup has no tables.'; end if;

  foreach t in array ts loop
    if not exists (select 1 from pg_class c
                   where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and c.relname = t) then
      missing := missing || t;
    end if;
  end loop;
  if array_length(missing, 1) > 0 then
    raise exception 'This database is missing tables: %. Run the schema first.', array_to_string(missing, ', ');
  end if;

  -- the current admin row is kept so you are never locked out
  ts := array_remove(ts, 'admins');
  if coalesce(array_length(ts, 1), 0) > 0 then
    execute 'truncate table '
      || (select string_agg('public.' || quote_ident(x), ', ') from unnest(ts) x)
      || ' cascade';
  end if;
  return jsonb_build_object('ok', true);
end $function$
;

CREATE OR REPLACE FUNCTION public.admin_restore_rows(p_table text, p_rows jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare n integer := 0; cols text;
begin
  if not public.is_admin() then raise exception 'Admin access required.' using errcode = '42501'; end if;
  if not exists (select 1 from pg_class c
                 where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and c.relname = p_table) then
    raise exception 'Unknown table: %', p_table;
  end if;

  select string_agg(quote_ident(a.attname), ', ' order by a.attnum) into cols
  from pg_attribute a
  where a.attrelid = ('public.' || quote_ident(p_table))::regclass
    and a.attnum > 0 and not a.attisdropped and a.attgenerated = '';

  execute format('alter table public.%I disable trigger user', p_table);
  execute format(
    'insert into public.%I (%s) select %s from jsonb_populate_recordset(null::public.%I, $1) on conflict do nothing',
    p_table, cols, cols, p_table) using coalesce(p_rows, '[]'::jsonb);
  get diagnostics n = row_count;
  execute format('alter table public.%I enable trigger user', p_table);
  return n;
end $function$
;

CREATE OR REPLACE FUNCTION public.admin_schema_sql()
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  o text := ''; r record; g record; cols text;
begin
  if not public.is_admin() then raise exception 'Admin access required.' using errcode = '42501'; end if;

  o := '-- AcademiaExam schema, generated ' || to_char(now() at time zone 'utc', 'YYYY-MM-DD HH24:MI') || E' UTC\n'
    || E'-- Run once in a NEW, EMPTY Supabase project (SQL Editor). Contains no data.\n'
    || E'set check_function_bodies = off;\ncreate extension if not exists pgcrypto with schema extensions;\n\n';

  -- tables
  for r in select c.oid, c.relname from pg_class c
           where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' order by c.relname loop
    select string_agg(
             '  ' || quote_ident(a.attname) || ' ' || format_type(a.atttypid, a.atttypmod)
             || case when a.attnotnull then ' not null' else '' end
             || coalesce(' default ' || pg_get_expr(d.adbin, d.adrelid), ''),
             E',\n' order by a.attnum)
      into cols
    from pg_attribute a
    left join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
    where a.attrelid = r.oid and a.attnum > 0 and not a.attisdropped;
    o := o || 'create table if not exists public.' || quote_ident(r.relname) || E' (\n' || cols || E'\n);\n';
  end loop;

  -- constraints: primary/unique first, then checks, then foreign keys
  o := o || E'\n';
  for r in select 'public.' || quote_ident(cl.relname) as tbl, k.conname, pg_get_constraintdef(k.oid) as def
           from pg_constraint k join pg_class cl on cl.oid = k.conrelid
           where k.connamespace = 'public'::regnamespace and k.contype in ('p', 'u', 'c', 'f')
           order by case k.contype when 'p' then 1 when 'u' then 2 when 'c' then 3 else 4 end, cl.relname, k.conname loop
    o := o || 'alter table ' || r.tbl || ' add constraint ' || quote_ident(r.conname) || ' ' || r.def || E';\n';
  end loop;

  -- indexes that are not already created by a constraint
  o := o || E'\n';
  for r in select pg_get_indexdef(i.indexrelid) as def
           from pg_index i join pg_class c on c.oid = i.indrelid
           where c.relnamespace = 'public'::regnamespace
             and not exists (select 1 from pg_constraint k where k.conindid = i.indexrelid)
           order by 1 loop
    o := o || r.def || E';\n';
  end loop;

  -- views
  o := o || E'\n';
  for r in select c.relname, pg_get_viewdef(c.oid, true) as def, c.reloptions
           from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'v' order by c.relname loop
    o := o || 'create or replace view public.' || quote_ident(r.relname)
      || coalesce(' with (' || array_to_string(r.reloptions, ', ') || ')', '')
      || E' as\n' || rtrim(r.def, ';') || E';\n';
  end loop;

  -- functions
  o := o || E'\n';
  for r in select pg_get_functiondef(p.oid) as def
           from pg_proc p
           where p.pronamespace = 'public'::regnamespace and p.prokind in ('f', 'p')
             and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
           order by p.proname, p.oid loop
    o := o || rtrim(r.def) || E';\n\n';
  end loop;

  -- triggers
  for r in select pg_get_triggerdef(t.oid) as def
           from pg_trigger t join pg_class c on c.oid = t.tgrelid
           where c.relnamespace = 'public'::regnamespace and not t.tgisinternal
           order by c.relname, t.tgname loop
    o := o || r.def || E';\n';
  end loop;

  -- row level security
  o := o || E'\n';
  for r in select c.relname, c.relforcerowsecurity from pg_class c
           where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and c.relrowsecurity order by c.relname loop
    o := o || 'alter table public.' || quote_ident(r.relname) || E' enable row level security;\n';
    if r.relforcerowsecurity then
      o := o || 'alter table public.' || quote_ident(r.relname) || E' force row level security;\n';
    end if;
  end loop;

  -- policies (public tables + storage objects)
  o := o || E'\n';
  for r in select * from pg_policies
           where schemaname = 'public' or (schemaname = 'storage' and tablename in ('objects', 'buckets'))
           order by schemaname, tablename, policyname loop
    o := o || 'create policy ' || quote_ident(r.policyname) || ' on '
      || quote_ident(r.schemaname) || '.' || quote_ident(r.tablename)
      || ' as ' || r.permissive || ' for ' || r.cmd || ' to ' || array_to_string(r.roles, ', ')
      || coalesce(E'\n  using (' || r.qual || ')', '')
      || coalesce(E'\n  with check (' || r.with_check || ')', '') || E';\n';
  end loop;

  -- storage buckets
  o := o || E'\n';
  for r in select id, name, public from storage.buckets order by id loop
    o := o || format('insert into storage.buckets (id, name, public) values (%L, %L, %s) on conflict (id) do nothing;',
                     r.id, r.name, r.public::text) || E'\n';
  end loop;

  -- table permissions for the API roles
  o := o || E'\n';
  for r in select c.oid, c.relname, c.relacl from pg_class c
           where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'v') order by c.relname loop
    if r.relacl is not null then
      o := o || 'revoke all on public.' || quote_ident(r.relname) || E' from anon, authenticated;\n';
      for g in select pg_get_userbyid(ae.grantee) as grantee,
                      string_agg(ae.privilege_type, ', ' order by ae.privilege_type) as privs
               from aclexplode(r.relacl) ae
               where pg_get_userbyid(ae.grantee) in ('anon', 'authenticated')
                 and ae.privilege_type <> 'MAINTAIN'
               group by 1 loop
        o := o || 'grant ' || g.privs || ' on public.' || quote_ident(r.relname) || ' to ' || g.grantee || E';\n';
      end loop;
    end if;
  end loop;

  return o;
end $function$
;

CREATE OR REPLACE FUNCTION public.admin_set_student_password(p_student text, p_password text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions', 'auth'
AS $function$
begin
  if not public.is_admin() then raise exception 'Admin only'; end if;
  if length(coalesce(p_password, '')) < 6 then raise exception 'Password must be at least 6 characters'; end if;
  update auth.users
     set encrypted_password = crypt(p_password, gen_salt('bf')), updated_at = now()
   where id = (select auth_id from public.students where id = p_student);
  if not found then raise exception 'Student not found'; end if;
end $function$
;

CREATE OR REPLACE FUNCTION public.admin_table_counts()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare t text; n bigint; res jsonb := '{}'::jsonb;
begin
  if not public.is_admin() then raise exception 'Admin access required.' using errcode = '42501'; end if;
  for t in select c.relname from pg_class c
           where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' order by 1 loop
    execute format('select count(*) from public.%I', t) into n;
    res := res || jsonb_build_object(t, n);
  end loop;
  return res;
end $function$
;

CREATE OR REPLACE FUNCTION public.is_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (select 1 from public.admins where user_id = auth.uid());
$function$
;

CREATE OR REPLACE FUNCTION public.my_batch()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select batch from public.students where auth_id = auth.uid() and status = 'Active';
$function$
;

CREATE OR REPLACE FUNCTION public.my_student_id()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select id from public.students where auth_id = auth.uid() and status = 'Active';
$function$
;

CREATE OR REPLACE FUNCTION public.pdf_exam_stats(p_exam uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not exists (select 1 from public.pdf_exams
                 where id = p_exam and owner_id = auth.uid() and public.pdfx_is_admin()) then
    raise exception 'Not allowed.';
  end if;

  return jsonb_build_object(
    'attempts', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.rank) from (
        select a.id, s.id as student_code, s.name, a.score, a.percentage, a.correct_count,
               a.wrong_count, a.skipped_count, a.time_taken_sec, a.tab_switches,
               a.submitted_at, a.auto_submitted,
               rank() over (order by a.score desc, a.time_taken_sec asc) as rank
        from public.pdf_attempts a
        left join public.students s on s.auth_id = a.student_id
        where a.exam_id = p_exam and a.submitted_at is not null) x), '[]'::jsonb),
    'questions', coalesce((
      select jsonb_agg(jsonb_build_object('q', k.q_no, 'correct_pct',
        round(100.0 * (select count(*) from public.pdf_attempts a
                       where a.exam_id = p_exam and a.submitted_at is not null
                         and (a.answers ->> k.q_no::text)::int = k.correct)
          / nullif((select count(*) from public.pdf_attempts a
                    where a.exam_id = p_exam and a.submitted_at is not null), 0), 1))
        order by k.q_no)
      from public.pdf_exam_keys k where k.exam_id = p_exam), '[]'::jsonb),
    'in_progress', (select count(*) from public.pdf_attempts
                    where exam_id = p_exam and submitted_at is null)
  );
end $function$
;

CREATE OR REPLACE FUNCTION public.pdfx_exam_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if tg_op = 'UPDATE' then
    if (new.question_count <> old.question_count or new.option_count <> old.option_count
        or new.marks_per_question <> old.marks_per_question or new.negative_marks <> old.negative_marks
        or new.pdf_path is distinct from old.pdf_path)
       and exists (select 1 from public.pdf_attempts where exam_id = old.id) then
      raise exception 'Students have already started this exam. Questions, options, marks and the PDF can no longer be changed.';
    end if;
    -- keep the key consistent if the counts shrink
    delete from public.pdf_exam_keys
      where exam_id = new.id and (q_no > new.question_count or correct > new.option_count);
  end if;

  if new.is_published then
    if new.pdf_path is null then
      raise exception 'Upload the question paper PDF before publishing.';
    end if;
    if (select count(*) from public.pdf_exam_keys where exam_id = new.id) < new.question_count then
      raise exception 'The answer key is incomplete. Set the correct answer for every question before publishing.';
    end if;
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.pdfx_get_review(p_attempt uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_attempt public.pdf_attempts%rowtype; v_exam public.pdf_exams%rowtype; v_key jsonb;
begin
  select * into v_attempt from public.pdf_attempts
  where id = p_attempt and student_id = auth.uid();
  if not found or v_attempt.submitted_at is null then raise exception 'No submitted attempt found.'; end if;
  select * into v_exam from public.pdf_exams where id = v_attempt.exam_id;

  if v_exam.review_mode = 'never' then raise exception 'Answer review is disabled for this exam.'; end if;
  if v_exam.review_mode = 'after_close'
     and v_exam.ends_at is not null and now() < v_exam.ends_at then
    raise exception 'Answer review will be available after the exam closes.';
  end if;

  select coalesce(jsonb_object_agg(q_no::text, correct), '{}'::jsonb)
  into v_key from public.pdf_exam_keys where exam_id = v_exam.id;

  return jsonb_build_object('answers', v_attempt.answers, 'correct_answers', v_key);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.pdfx_is_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (select 1 from public.admins where user_id = auth.uid());
$function$
;

CREATE OR REPLACE FUNCTION public.pdfx_is_student()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (select 1 from public.students where auth_id = auth.uid());
$function$
;

CREATE OR REPLACE FUNCTION public.pdfx_key_validate()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare e record;
begin
  select question_count, option_count into e from public.pdf_exams where id = new.exam_id;
  if not found then raise exception 'Exam not found.'; end if;
  if new.q_no > e.question_count then
    raise exception 'Question % is out of range (this exam has % questions).', new.q_no, e.question_count;
  end if;
  if new.correct > e.option_count then
    raise exception 'Answer % is out of range (this exam has % options per question).', new.correct, e.option_count;
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.pdfx_record_tab_switch(p_attempt uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_count integer;
begin
  update public.pdf_attempts
  set tab_switches = tab_switches + 1
  where id = p_attempt and student_id = auth.uid() and submitted_at is null
  returning tab_switches into v_count;
  if v_count is null then raise exception 'Attempt is not active.'; end if;
  return v_count;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.pdfx_save_answer(p_attempt uuid, p_q_no integer, p_choice integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_attempt public.pdf_attempts%rowtype;
  v_exam public.pdf_exams%rowtype;
begin
  select * into v_attempt from public.pdf_attempts
  where id = p_attempt and student_id = auth.uid()
  for update;
  if not found then raise exception 'Attempt not found.'; end if;
  if v_attempt.submitted_at is not null then raise exception 'This exam has already been submitted.'; end if;

  select * into v_exam from public.pdf_exams where id = v_attempt.exam_id;
  if p_q_no < 1 or p_q_no > v_exam.question_count then raise exception 'Invalid question number.'; end if;
  if p_choice < 1 or p_choice > v_exam.option_count then raise exception 'Invalid answer option.'; end if;
  if now() > v_attempt.started_at + make_interval(mins => v_exam.duration_min) then
    raise exception 'Time is over. Your exam will be submitted automatically.';
  end if;

  update public.pdf_attempts
  set answers = jsonb_set(coalesce(answers, '{}'::jsonb), array[p_q_no::text], to_jsonb(p_choice), true)
  where id = p_attempt;

  return jsonb_build_object('saved', true, 'saved_at', now());
end;
$function$
;

CREATE OR REPLACE FUNCTION public.pdfx_start_exam(p_exam uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_student public.students%rowtype;
  v_exam public.pdf_exams%rowtype;
  v_attempt public.pdf_attempts%rowtype;
begin
  if auth.uid() is null then raise exception 'Please sign in.'; end if;

  select * into v_student from public.students
  where auth_id = auth.uid() and status = 'Active';
  if not found then raise exception 'Active student account not found.'; end if;

  select * into v_exam from public.pdf_exams
  where id = p_exam and is_published = true;
  if not found then raise exception 'This exam is not available.'; end if;

  if v_exam.exam_year_id is not null
     and v_exam.exam_year_id is distinct from v_student.exam_year_id then
    raise exception 'You are not assigned to this exam year.';
  end if;

  if v_exam.starts_at is not null and now() < v_exam.starts_at then
    raise exception 'This exam has not started yet.';
  end if;
  if v_exam.ends_at is not null and now() > v_exam.ends_at then
    raise exception 'This exam has already closed.';
  end if;

  select * into v_attempt from public.pdf_attempts
  where exam_id = p_exam and student_id = auth.uid();

  if not found then
    insert into public.pdf_attempts(exam_id, student_id)
    values (p_exam, auth.uid())
    returning * into v_attempt;
  end if;

  return jsonb_build_object(
    'attempt_id', v_attempt.id,
    'started_at', v_attempt.started_at,
    'submitted_at', v_attempt.submitted_at,
    'answers', v_attempt.answers,
    'flagged', v_attempt.flagged,
    'tab_switches', v_attempt.tab_switches,
    'score', v_attempt.score,
    'correct_count', v_attempt.correct_count,
    'wrong_count', v_attempt.wrong_count,
    'skipped_count', v_attempt.skipped_count,
    'percentage', v_attempt.percentage,
    'auto_submitted', v_attempt.auto_submitted,
    'exam', jsonb_build_object(
      'id', v_exam.id,
      'title', v_exam.title,
      'subject', v_exam.subject,
      'grade', v_exam.grade,
      'duration_min', v_exam.duration_min,
      'question_count', v_exam.question_count,
      'marks_per_question', v_exam.marks_per_question,
      'negative_marks', v_exam.negative_marks,
      'option_count', v_exam.option_count,
      'pdf_path', v_exam.pdf_path,
      'ends_at', v_exam.ends_at,
      'review_mode', v_exam.review_mode
    )
  );
end;
$function$
;

CREATE OR REPLACE FUNCTION public.pdfx_submit_exam(p_attempt uuid, p_auto boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_attempt public.pdf_attempts%rowtype;
  v_exam public.pdf_exams%rowtype;
  v_correct integer := 0;
  v_wrong integer := 0;
  v_skipped integer := 0;
  v_score numeric(8,2) := 0;
  v_total integer := 0;
  v_q integer;
  v_choice integer;
  v_key integer;
  v_elapsed integer;
  v_auto boolean;
begin
  select * into v_attempt from public.pdf_attempts
  where id = p_attempt and student_id = auth.uid()
  for update;
  if not found then raise exception 'Attempt not found.'; end if;

  if v_attempt.submitted_at is not null then
    return jsonb_build_object(
      'already_submitted', true, 'score', v_attempt.score,
      'correct_count', v_attempt.correct_count, 'wrong_count', v_attempt.wrong_count,
      'skipped_count', v_attempt.skipped_count, 'percentage', v_attempt.percentage,
      'auto_submitted', v_attempt.auto_submitted
    );
  end if;

  select * into v_exam from public.pdf_exams where id = v_attempt.exam_id;
  v_elapsed := greatest(0, floor(extract(epoch from (now() - v_attempt.started_at)))::integer);
  -- The server clock alone decides whether this is an automatic submission.
  -- p_auto is retained for API compatibility but is never trusted.
  v_auto := now() >= v_attempt.started_at + make_interval(mins => v_exam.duration_min);

  if not v_auto and (select count(*) from jsonb_object_keys(coalesce(v_attempt.answers, '{}'::jsonb))) < v_exam.question_count then
    raise exception 'Please answer every question before submitting.';
  end if;

  for v_q in 1..v_exam.question_count loop
    v_choice := nullif(v_attempt.answers ->> v_q::text, '')::integer;
    select correct into v_key from public.pdf_exam_keys where exam_id = v_exam.id and q_no = v_q;
    if v_choice is null then
      v_skipped := v_skipped + 1;
    elsif v_choice = v_key then
      v_correct := v_correct + 1;
      v_score := v_score + v_exam.marks_per_question;
    else
      v_wrong := v_wrong + 1;
      v_score := v_score - v_exam.negative_marks;
    end if;
  end loop;

  v_total := v_exam.question_count;
  v_score := greatest(0, v_score);
  update public.pdf_attempts set
    submitted_at = now(),
    score = v_score,
    correct_count = v_correct,
    wrong_count = v_wrong,
    skipped_count = v_skipped,
    percentage = round((v_correct::numeric / nullif(v_total, 0)) * 100, 2),
    time_taken_sec = least(v_elapsed, v_exam.duration_min * 60),
    auto_submitted = v_auto
  where id = p_attempt;

  return jsonb_build_object(
    'already_submitted', false, 'score', v_score,
    'correct_count', v_correct, 'wrong_count', v_wrong,
    'skipped_count', v_skipped,
    'percentage', round((v_correct::numeric / nullif(v_total, 0)) * 100, 2),
    'time_taken_sec', least(v_elapsed, v_exam.duration_min * 60),
    'auto_submitted', v_auto
  );
end;
$function$
;

CREATE OR REPLACE FUNCTION public.pdfx_toggle_flag(p_attempt uuid, p_q_no integer, p_flag boolean)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_attempt public.pdf_attempts%rowtype; v_count integer;
begin
  select * into v_attempt from public.pdf_attempts
  where id = p_attempt and student_id = auth.uid() for update;
  if not found or v_attempt.submitted_at is not null then raise exception 'Attempt is not active.'; end if;
  select question_count into v_count from public.pdf_exams where id = v_attempt.exam_id;
  if p_q_no < 1 or p_q_no > v_count then raise exception 'Invalid question number.'; end if;

  if p_flag then
    update public.pdf_attempts set flagged = coalesce(flagged, '{}'::jsonb) || jsonb_build_object(p_q_no::text, true)
    where id = p_attempt;
  else
    update public.pdf_attempts set flagged = coalesce(flagged, '{}'::jsonb) - p_q_no::text
    where id = p_attempt;
  end if;
  return true;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.public_stats()
 RETURNS json
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select json_build_object(
    'papers', (select count(*) from public.papers where status = 'Published'),
    'students', (select count(*) from public.students),
    'results', (select count(*) from public.results));
$function$
;

CREATE OR REPLACE FUNCTION public.result_review(p_result text)
 RETURNS TABLE(question_id text, correct_index integer, explanation text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select a.question_id, a.correct_index, a.explanation
  from public.results r
  join public.questions q on q.paper_id = r.paper_id
  join public.question_answers a on a.question_id = q.id
  where r.id = p_result and (r.student_id = public.my_student_id() or public.is_admin());
$function$
;

CREATE OR REPLACE FUNCTION public.student_update_profile(p_nic text, p_whatsapp text, p_address text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  n text := upper(trim(coalesce(p_nic, '')));
  w text := trim(coalesce(p_whatsapp, ''));
  a text := trim(coalesce(p_address, ''));
begin
  if auth.uid() is null then raise exception 'Please log in again.'; end if;
  if n <> '' and n !~ '^([0-9]{9}[VX]|[0-9]{12})$' then
    raise exception 'NIC number is not valid (use 9 digits + V, or 12 digits).';
  end if;
  if w <> '' and w !~ '^\+?[0-9 ]{9,15}$' then
    raise exception 'WhatsApp number is not valid.';
  end if;
  if length(a) > 300 then raise exception 'Address is too long.'; end if;

  update public.students
     set nic = nullif(n, ''), whatsapp = nullif(w, ''), address = nullif(a, '')
   where auth_id = auth.uid();
  if not found then raise exception 'Student account not found.'; end if;
end $function$
;

CREATE OR REPLACE FUNCTION public.students_sync_exam_year()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare y integer; ey uuid;
begin
  -- batch text changed by older code -> re-read the year from it
  if tg_op = 'UPDATE' and new.batch is distinct from old.batch
     and new.exam_year_id is not distinct from old.exam_year_id then
    new.exam_year_id := null;
  end if;

  if new.exam_year_id is not null then
    select year into y from public.exam_years where id = new.exam_year_id;
    if y is not null then new.batch := y::text || ' A/L'; end if;
  elsif new.batch ~ '\d{4}' then
    y := ((regexp_match(new.batch, '(\d{4})'))[1])::integer;
    select id into ey from public.exam_years where year = y;
    new.exam_year_id := ey;
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.submit_exam(p_paper text, p_answers jsonb, p_time_taken integer DEFAULT NULL::integer)
 RETURNS results
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  st public.students%rowtype;
  pp public.papers%rowtype;
  v_total int;
  v_got int;
  v_pct int;
  r public.results;
begin
  select * into st from public.students where auth_id = auth.uid() and status = 'Active';
  if not found then raise exception 'Not an active student'; end if;

  select * into pp from public.papers
    where id = p_paper and status = 'Published' and st.batch = any(target_batches);
  if not found then raise exception 'This exam is not available for your batch'; end if;

  select coalesce(sum(q.marks), 0)::int,
         coalesce(sum(case when (p_answers ->> q.id) ~ '^[0-9]+$'
                           then (case when (p_answers ->> q.id)::int = a.correct_index then q.marks else 0 end)
                           else 0 end), 0)::int
    into v_total, v_got
  from public.questions q
  join public.question_answers a on a.question_id = q.id
  where q.paper_id = p_paper;

  v_pct := case when v_total > 0 then round(v_got * 100.0 / v_total)::int else 0 end;

  insert into public.results (id, student_id, student_name, paper_id, paper_title, subject,
                              score, total_marks, percentage, passed, time_taken_sec, answers)
  values ('RES-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10),
          st.id, st.name, pp.id, pp.title, pp.subject,
          v_got, v_total, v_pct, v_pct >= pp.pass_mark, p_time_taken, p_answers)
  returning * into r;
  return r;
end $function$
;

CREATE TRIGGER pdfx_key_validate_trg BEFORE INSERT OR UPDATE ON public.pdf_exam_keys FOR EACH ROW EXECUTE FUNCTION pdfx_key_validate();
CREATE TRIGGER pdfx_exam_guard_trg BEFORE INSERT OR UPDATE ON public.pdf_exams FOR EACH ROW EXECUTE FUNCTION pdfx_exam_guard();
CREATE TRIGGER students_sync_exam_year BEFORE INSERT OR UPDATE OF batch, exam_year_id ON public.students FOR EACH ROW EXECUTE FUNCTION students_sync_exam_year();

alter table public.admins enable row level security;
alter table public.exam_years enable row level security;
alter table public.papers enable row level security;
alter table public.pdf_attempts enable row level security;
alter table public.pdf_exam_keys enable row level security;
alter table public.pdf_exams enable row level security;
alter table public.published_exam_history enable row level security;
alter table public.question_answers enable row level security;
alter table public.questions enable row level security;
alter table public.results enable row level security;
alter table public.settings enable row level security;
alter table public.students enable row level security;

create policy "admin own row" on public.admins as PERMISSIVE for SELECT to public
  using ((user_id = auth.uid()));
create policy exam_years_admin_all on public.exam_years as PERMISSIVE for ALL to authenticated
  using ((EXISTS ( SELECT 1
   FROM admins a
  WHERE (a.user_id = auth.uid()))))
  with check ((EXISTS ( SELECT 1
   FROM admins a
  WHERE (a.user_id = auth.uid()))));
create policy exam_years_student_read_own on public.exam_years as PERMISSIVE for SELECT to authenticated
  using ((id IN ( SELECT students.exam_year_id
   FROM students
  WHERE (students.auth_id = auth.uid()))));
create policy "admin all papers" on public.papers as PERMISSIVE for ALL to authenticated
  using (is_admin())
  with check (is_admin());
create policy "student sees own papers" on public.papers as PERMISSIVE for SELECT to authenticated
  using (((status = 'Published'::text) AND (my_batch() = ANY (target_batches))));
create policy pdfx_attempts_admin on public.pdf_attempts as PERMISSIVE for SELECT to authenticated
  using ((pdfx_is_admin() AND (EXISTS ( SELECT 1
   FROM pdf_exams e
  WHERE ((e.id = pdf_attempts.exam_id) AND (e.owner_id = auth.uid()))))));
create policy pdfx_attempts_student on public.pdf_attempts as PERMISSIVE for SELECT to authenticated
  using ((student_id = auth.uid()));
create policy pdfx_keys_owner on public.pdf_exam_keys as PERMISSIVE for ALL to authenticated
  using ((EXISTS ( SELECT 1
   FROM pdf_exams e
  WHERE ((e.id = pdf_exam_keys.exam_id) AND (e.owner_id = auth.uid()) AND pdfx_is_admin()))))
  with check ((EXISTS ( SELECT 1
   FROM pdf_exams e
  WHERE ((e.id = pdf_exam_keys.exam_id) AND (e.owner_id = auth.uid()) AND pdfx_is_admin()))));
create policy pdfx_exams_owner on public.pdf_exams as PERMISSIVE for ALL to authenticated
  using (((owner_id = auth.uid()) AND pdfx_is_admin()))
  with check (((owner_id = auth.uid()) AND pdfx_is_admin()));
create policy pdfx_exams_student_read on public.pdf_exams as PERMISSIVE for SELECT to authenticated
  using ((is_published AND pdfx_is_student() AND ((exam_year_id IS NULL) OR (exam_year_id IN ( SELECT s.exam_year_id
   FROM students s
  WHERE (s.auth_id = auth.uid()))))));
create policy "Admins can insert published exam history" on public.published_exam_history as PERMISSIVE for INSERT to authenticated
  with check ((EXISTS ( SELECT 1
   FROM admins
  WHERE (admins.user_id = auth.uid()))));
create policy "Admins can update published exam history" on public.published_exam_history as PERMISSIVE for UPDATE to authenticated
  using ((EXISTS ( SELECT 1
   FROM admins
  WHERE (admins.user_id = auth.uid()))))
  with check ((EXISTS ( SELECT 1
   FROM admins
  WHERE (admins.user_id = auth.uid()))));
create policy "Admins can view published exam history" on public.published_exam_history as PERMISSIVE for SELECT to authenticated
  using ((EXISTS ( SELECT 1
   FROM admins
  WHERE (admins.user_id = auth.uid()))));
create policy "admin only answers" on public.question_answers as PERMISSIVE for ALL to authenticated
  using (is_admin())
  with check (is_admin());
create policy "admin all questions" on public.questions as PERMISSIVE for ALL to authenticated
  using (is_admin())
  with check (is_admin());
create policy "student sees questions" on public.questions as PERMISSIVE for SELECT to authenticated
  using ((EXISTS ( SELECT 1
   FROM papers p
  WHERE ((p.id = questions.paper_id) AND (p.status = 'Published'::text) AND (my_batch() = ANY (p.target_batches))))));
create policy "admin all results" on public.results as PERMISSIVE for ALL to authenticated
  using (is_admin())
  with check (is_admin());
create policy "student sees own results" on public.results as PERMISSIVE for SELECT to authenticated
  using ((student_id = my_student_id()));
create policy "admin writes settings" on public.settings as PERMISSIVE for ALL to authenticated
  using (is_admin())
  with check (is_admin());
create policy "anyone reads settings" on public.settings as PERMISSIVE for SELECT to anon, authenticated
  using (true);
create policy "admin all students" on public.students as PERMISSIVE for ALL to authenticated
  using (is_admin())
  with check (is_admin());
create policy "student sees self" on public.students as PERMISSIVE for SELECT to authenticated
  using ((auth_id = auth.uid()));
create policy pdfx_storage_admin on storage.objects as PERMISSIVE for ALL to authenticated
  using (((bucket_id = 'exam-pdfs'::text) AND pdfx_is_admin() AND ((storage.foldername(name))[1] = (auth.uid())::text)))
  with check (((bucket_id = 'exam-pdfs'::text) AND pdfx_is_admin() AND ((storage.foldername(name))[1] = (auth.uid())::text)));
create policy pdfx_storage_student_read on storage.objects as PERMISSIVE for SELECT to authenticated
  using (((bucket_id = 'exam-pdfs'::text) AND (EXISTS ( SELECT 1
   FROM (pdf_attempts a
     JOIN pdf_exams e ON ((e.id = a.exam_id)))
  WHERE ((a.student_id = auth.uid()) AND (a.submitted_at IS NULL) AND (e.pdf_path = objects.name))))));

insert into storage.buckets (id, name, public) values ('exam-pdfs', 'exam-pdfs', false) on conflict (id) do nothing;

revoke all on public.admins from anon, authenticated;
grant REFERENCES, TRIGGER, TRUNCATE on public.admins to anon;
grant REFERENCES, SELECT, TRIGGER, TRUNCATE on public.admins to authenticated;
revoke all on public.exam_years from anon, authenticated;
grant REFERENCES, TRIGGER, TRUNCATE on public.exam_years to anon;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public.exam_years to authenticated;
revoke all on public.papers from anon, authenticated;
grant REFERENCES, TRIGGER, TRUNCATE on public.papers to anon;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public.papers to authenticated;
revoke all on public.pdf_attempts from anon, authenticated;
grant REFERENCES, SELECT, TRIGGER, TRUNCATE on public.pdf_attempts to authenticated;
revoke all on public.pdf_exam_keys from anon, authenticated;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public.pdf_exam_keys to authenticated;
revoke all on public.pdf_exam_overview from anon, authenticated;
grant REFERENCES, TRIGGER, TRUNCATE on public.pdf_exam_overview to anon;
grant REFERENCES, SELECT, TRIGGER, TRUNCATE on public.pdf_exam_overview to authenticated;
revoke all on public.pdf_exams from anon, authenticated;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public.pdf_exams to authenticated;
revoke all on public.published_exam_history from anon, authenticated;
grant INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public.published_exam_history to authenticated;
revoke all on public.question_answers from anon, authenticated;
grant REFERENCES, TRIGGER, TRUNCATE on public.question_answers to anon;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public.question_answers to authenticated;
revoke all on public.questions from anon, authenticated;
grant REFERENCES, TRIGGER, TRUNCATE on public.questions to anon;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public.questions to authenticated;
revoke all on public.results from anon, authenticated;
grant REFERENCES, TRIGGER, TRUNCATE on public.results to anon;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public.results to authenticated;
revoke all on public.settings from anon, authenticated;
grant REFERENCES, SELECT, TRIGGER, TRUNCATE on public.settings to anon;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public.settings to authenticated;
revoke all on public.students from anon, authenticated;
grant REFERENCES, TRIGGER, TRUNCATE on public.students to anon;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public.students to authenticated;
