-- =====================================================================
--  Englo — قاعدة البيانات (Supabase / PostgreSQL)
--  انسخي هذا الملف كاملاً في: Supabase → SQL Editor → New query → Run
--  آمن لإعادة التشغيل (يستخدم if not exists / or replace)
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- الجداول ----------
create table if not exists public.schools (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);
alter table public.schools add column if not exists region text;
alter table public.schools add column if not exists coordinator text;   -- المنسّقة
alter table public.schools add column if not exists principal text;     -- مديرة المدرسة
alter table public.schools add column if not exists teachers text;      -- معلمات اللغة (نص يظهر في صفحة الترحيب)
alter table public.schools add column if not exists icon text default '🏫';

create table if not exists public.classes (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools on delete cascade,
  name text not null,
  grade text,
  created_at timestamptz not null default now()
);

create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  role text not null default 'pending' check (role in ('admin','teacher','student','pending')),
  full_name text not null default '',
  school_id uuid references public.schools on delete set null,
  class_id uuid references public.classes on delete set null,
  login_no text unique,
  points int not null default 0,
  created_at timestamptz not null default now()
);

-- الرموز السرية للطالبات (تراها المعلمات فقط لطباعة البطاقات)
create table if not exists public.student_codes (
  student_id uuid primary key references public.profiles on delete cascade,
  code text not null
);

create table if not exists public.word_lists (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools on delete cascade,
  class_id uuid references public.classes on delete cascade,   -- فارغ = لكل فصول المدرسة
  title text not null,
  unit text,
  words jsonb not null default '[]',                           -- [{en, ar, sentence, category}]
  extras jsonb not null default '{}',                          -- {riddles:[{clue,answer,hint}], questions:[{q,options,answer}]}
  created_by uuid references public.profiles on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);

alter table public.word_lists add column if not exists extras jsonb not null default '{}';
alter table public.word_lists add column if not exists grade text;      -- المرحلة (الأول المتوسط ...)
alter table public.word_lists add column if not exists unit_no int;     -- رقم الوحدة في الكتاب

-- أسماء الوحدات لكل مدرسة ومرحلة
create table if not exists public.units (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools on delete cascade,
  grade text not null,
  no int not null,
  title text,
  icon text,
  unique (school_id, grade, no)
);

create table if not exists public.activities (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools on delete cascade,
  class_id uuid references public.classes on delete cascade,
  list_id uuid references public.word_lists on delete cascade,
  kind text not null default 'practice' check (kind in ('test','practice')),
  title text not null,
  types text[] not null default '{meaning}',
  question_count int not null default 10,
  due_date date,
  created_by uuid references public.profiles on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);

create table if not exists public.attempts (
  id uuid primary key default gen_random_uuid(),
  student_id uuid references public.profiles on delete cascade,
  school_id uuid,
  class_id uuid,
  list_id uuid references public.word_lists on delete set null,
  activity_id uuid references public.activities on delete set null,
  mode text not null,
  title text,
  score int not null default 0,
  total int not null default 0,
  points int not null default 0,
  details jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.points_log (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles on delete cascade,
  school_id uuid,
  points int not null,
  reason text,
  source text default 'bonus',
  given_by uuid,
  created_at timestamptz not null default now()
);

create table if not exists public.recordings (
  id uuid primary key default gen_random_uuid(),
  student_id uuid references public.profiles on delete cascade,
  school_id uuid,
  class_id uuid,
  list_id uuid references public.word_lists on delete set null,
  word text not null,
  audio_path text not null,
  stars int check (stars between 1 and 3),
  feedback text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  school_id uuid,
  from_id uuid references public.profiles on delete cascade,
  to_id uuid references public.profiles on delete cascade,     -- فارغ = إعلان لفصل
  class_id uuid references public.classes on delete cascade,
  body text,
  audio_path text,
  created_at timestamptz not null default now()
);

alter table public.messages add column if not exists as_parent boolean not null default false;  -- رسالة من ولي الأمر

-- لوحة الإعلانات
create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools on delete cascade,
  class_id uuid references public.classes on delete cascade,     -- فارغ = لكل المدرسة
  title text not null,
  body text,
  icon text default '📢',
  created_by uuid references public.profiles on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  student_id uuid references public.profiles on delete cascade,
  school_id uuid,
  class_id uuid,
  title text not null,
  description text,
  image_path text not null,
  teacher_comment text,
  created_at timestamptz not null default now()
);

create table if not exists public.project_likes (
  project_id uuid references public.projects on delete cascade,
  user_id uuid references public.profiles on delete cascade default auth.uid(),
  primary key (project_id, user_id)
);

create table if not exists public.saved_words (
  student_id uuid references public.profiles on delete cascade default auth.uid(),
  en text not null,
  ar text,
  created_at timestamptz not null default now(),
  primary key (student_id, en)
);

create index if not exists attempts_student_idx on public.attempts(student_id, created_at);
create index if not exists attempts_school_idx on public.attempts(school_id);
create index if not exists points_log_student_idx on public.points_log(student_id, created_at);
create index if not exists recordings_school_idx on public.recordings(school_id, created_at);
create index if not exists messages_school_idx on public.messages(school_id, created_at);
create index if not exists projects_school_idx on public.projects(school_id, created_at);

-- ---------- التفاعل بين المدارس ----------
alter table public.word_lists add column if not exists shared boolean not null default false;  -- مشاركة في مكتبة المدارس

create table if not exists public.competitions (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  icon text default '⚔️',
  grade text,                                   -- فارغ = كل المراحل
  content jsonb not null default '{}',          -- {words, extras} نسخة من القائمة
  types text[] not null default '{meaning}',
  question_count int not null default 15,
  starts_at timestamptz not null default now(),
  ends_at timestamptz not null,
  finalized boolean not null default false,
  created_by uuid references public.profiles on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);

create table if not exists public.competition_entries (
  id uuid primary key default gen_random_uuid(),
  competition_id uuid not null references public.competitions on delete cascade,
  student_id uuid references public.profiles on delete cascade,
  school_id uuid,
  grade text,
  score int not null default 0,
  total int not null default 0,
  duration_ms int,
  created_at timestamptz not null default now(),
  unique (competition_id, student_id)
);

create table if not exists public.honors (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles on delete cascade,
  school_id uuid,
  kind text not null default 'manual',          -- week_star | englo_star | competition | manual
  title text not null,
  reason text,
  icon text default '🎖️',
  competition_id uuid references public.competitions on delete set null,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);

-- ---------- دوال مساعدة ----------
create or replace function public.my_role() returns text language sql stable security definer set search_path = public as
$$ select role from public.profiles where id = auth.uid() $$;
create or replace function public.my_school() returns uuid language sql stable security definer set search_path = public as
$$ select school_id from public.profiles where id = auth.uid() $$;
create or replace function public.my_class() returns uuid language sql stable security definer set search_path = public as
$$ select class_id from public.profiles where id = auth.uid() $$;
create or replace function public.is_admin() returns boolean language sql stable security definer set search_path = public as
$$ select coalesce((select role = 'admin' from public.profiles where id = auth.uid()), false) $$;
create or replace function public.is_staff() returns boolean language sql stable security definer set search_path = public as
$$ select coalesce((select role in ('admin','teacher') from public.profiles where id = auth.uid()), false) $$;

-- ---------- إنشاء الملف الشخصي تلقائياً عند التسجيل ----------
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  insert into public.profiles (id, role, full_name, school_id, class_id, login_no)
  values (
    new.id,
    case when m->>'role' = 'student' then 'student'
         when not exists (select 1 from public.profiles where role = 'admin') then 'admin'  -- أول حساب = المديرة العامة
         else 'pending' end,
    coalesce(m->>'full_name', ''),
    nullif(m->>'school_id', '')::uuid,
    case when m->>'role' = 'student' then nullif(m->>'class_id', '')::uuid end,
    case when m->>'role' = 'student' then m->>'login_no' end
  );
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- منع تعديل الدور/النقاط من المتصفح (إلا للمديرة العامة)
create or replace function public.guard_profile() returns trigger language plpgsql as $$
begin
  if current_user = 'authenticated' and not public.is_admin() then
    if new.role is distinct from old.role or new.points is distinct from old.points
       or new.login_no is distinct from old.login_no then
      raise exception 'غير مسموح بتعديل الدور أو النقاط';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists profiles_guard on public.profiles;
create trigger profiles_guard before update on public.profiles
  for each row execute function public.guard_profile();

-- ---------- النقاط ----------
create or replace function public.points_log_before() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  select school_id into new.school_id from public.profiles where id = new.student_id;
  if new.given_by is null then new.given_by := auth.uid(); end if;
  return new;
end $$;
create or replace function public.points_log_after() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.profiles set points = points + new.points where id = new.student_id;
  return new;
end $$;
drop trigger if exists points_log_b on public.points_log;
create trigger points_log_b before insert on public.points_log for each row execute function public.points_log_before();
drop trigger if exists points_log_a on public.points_log;
create trigger points_log_a after insert on public.points_log for each row execute function public.points_log_after();

-- محاولات الأنشطة: ٥ نقاط لكل إجابة صحيحة + ٢٠ عند ٧٠٪ — مرة واحدة يومياً لكل نشاط
create or replace function public.attempts_before() returns trigger
language plpgsql security definer set search_path = public as $$
declare already int;
begin
  new.student_id := auth.uid();
  select school_id, class_id into new.school_id, new.class_id from public.profiles where id = auth.uid();
  new.total := greatest(0, least(coalesce(new.total, 0), 50));
  new.score := greatest(0, least(coalesce(new.score, 0), new.total));
  select count(*) into already from public.attempts a
   where a.student_id = new.student_id and a.mode = new.mode
     and a.list_id is not distinct from new.list_id
     and a.activity_id is not distinct from new.activity_id
     and a.title is not distinct from new.title
     and a.created_at >= date_trunc('day', now());
  if already > 0 then new.points := 0;
  else new.points := new.score * 5 + case when new.total > 0 and new.score >= 0.7 * new.total then 20 else 0 end;
  end if;
  return new;
end $$;
create or replace function public.attempts_after() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.points > 0 then
    insert into public.points_log (student_id, points, reason, source, given_by)
    values (new.student_id, new.points, coalesce(new.title, new.mode), 'attempt', new.student_id);
  end if;
  return new;
end $$;
drop trigger if exists attempts_b on public.attempts;
create trigger attempts_b before insert on public.attempts for each row execute function public.attempts_before();
drop trigger if exists attempts_a on public.attempts;
create trigger attempts_a after insert on public.attempts for each row execute function public.attempts_after();

-- التسجيلات الصوتية: نجوم المعلمة × ٥ نقاط
create or replace function public.recordings_before() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.student_id := auth.uid();
  select school_id, class_id into new.school_id, new.class_id from public.profiles where id = auth.uid();
  return new;
end $$;
create or replace function public.recordings_review() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.stars is not null and old.stars is null then
    insert into public.points_log (student_id, points, reason, source)
    values (new.student_id, new.stars * 5, 'تسجيل صوتي: ' || new.word, 'recording');
  end if;
  return new;
end $$;
drop trigger if exists recordings_b on public.recordings;
create trigger recordings_b before insert on public.recordings for each row execute function public.recordings_before();
drop trigger if exists recordings_r on public.recordings;
create trigger recordings_r after update on public.recordings for each row execute function public.recordings_review();

-- المشاريع: ٢٠ نقطة عند النشر
create or replace function public.projects_before() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.student_id := auth.uid();
  select school_id, class_id into new.school_id, new.class_id from public.profiles where id = auth.uid();
  return new;
end $$;
create or replace function public.projects_after() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select role from public.profiles where id = new.student_id) = 'student' then
    insert into public.points_log (student_id, points, reason, source)
    values (new.student_id, 20, 'مشروع: ' || new.title, 'project');
  end if;
  return new;
end $$;
drop trigger if exists projects_b on public.projects;
create trigger projects_b before insert on public.projects for each row execute function public.projects_before();
drop trigger if exists projects_a on public.projects;
create trigger projects_a after insert on public.projects for each row execute function public.projects_after();

create or replace function public.messages_before() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.from_id := auth.uid();
  select school_id into new.school_id from public.profiles where id = auth.uid();
  return new;
end $$;
drop trigger if exists messages_b on public.messages;
create trigger messages_b before insert on public.messages for each row execute function public.messages_before();

-- لوحة الشرف (أسبوعية أو كلية)
create or replace function public.leaderboard(p_school uuid, p_class uuid default null, p_since timestamptz default null)
returns table (student_id uuid, full_name text, class_id uuid, points bigint)
language sql stable security definer set search_path = public as $$
  select p.id, p.full_name, p.class_id,
    case when p_since is null then p.points::bigint
         else coalesce((select sum(l.points) from public.points_log l
                        where l.student_id = p.id and l.created_at >= p_since), 0) end as pts
  from public.profiles p
  where p.role = 'student' and p.school_id = p_school
    and (p_class is null or p.class_id = p_class)
    and (p_school = public.my_school() or public.is_admin())
  order by 4 desc, 2
  limit 100
$$;

-- المسابقات: تعبئة بيانات الطالبة والتحقق من موعد المسابقة + نقاط
create or replace function public.entries_before() returns trigger
language plpgsql security definer set search_path = public as $$
declare c record;
begin
  select * into c from public.competitions where id = new.competition_id;
  if c.id is null or now() < c.starts_at or now() > c.ends_at then raise exception 'المسابقة غير متاحة الآن'; end if;
  new.student_id := auth.uid();
  select p.school_id, cl.grade into new.school_id, new.grade
    from public.profiles p left join public.classes cl on cl.id = p.class_id where p.id = auth.uid();
  new.total := greatest(0, least(coalesce(new.total, 0), 50));
  new.score := greatest(0, least(coalesce(new.score, 0), new.total));
  return new;
end $$;
create or replace function public.entries_after() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.score > 0 then
    insert into public.points_log (student_id, points, reason, source)
    values (new.student_id, new.score * 5, 'مسابقة: ' || (select title from public.competitions where id = new.competition_id), 'competition');
  end if;
  return new;
end $$;
drop trigger if exists entries_b on public.competition_entries;
create trigger entries_b before insert on public.competition_entries for each row execute function public.entries_before();
drop trigger if exists entries_a on public.competition_entries;
create trigger entries_a after insert on public.competition_entries for each row execute function public.entries_after();

create or replace function public.honors_before() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  select school_id into new.school_id from public.profiles where id = new.student_id;
  return new;
end $$;
drop trigger if exists honors_b on public.honors;
create trigger honors_b before insert on public.honors for each row execute function public.honors_before();

-- كأس المدارس: متوسط نقاط الطالبة في كل مدرسة
create or replace function public.schools_cup(p_since timestamptz default null)
returns table (school_id uuid, name text, icon text, students bigint, points bigint, avg_points numeric)
language sql stable security definer set search_path = public as $$
  select s.id, s.name, s.icon, count(distinct p.id),
         coalesce(sum(l.points), 0)::bigint,
         round(coalesce(sum(l.points), 0)::numeric / nullif(count(distinct p.id), 0), 1)
  from public.schools s
  left join public.profiles p on p.school_id = s.id and p.role = 'student'
  left join public.points_log l on l.student_id = p.id and (p_since is null or l.created_at >= p_since)
  where auth.uid() is not null
  group by s.id, s.name, s.icon
  order by 6 desc nulls last, 2
$$;

-- نجمات Englo: أعلى الطالبات في كل المدارس
create or replace function public.global_leaderboard(p_since timestamptz default null, p_grade text default null)
returns table (student_id uuid, full_name text, school_name text, school_icon text, grade text, class_name text, points bigint)
language sql stable security definer set search_path = public as $$
  select * from (
    select p.id as sid, p.full_name as fname, s.name as sname, s.icon as sicon, c.grade as g, c.name as cname,
      case when p_since is null then p.points::bigint
           else coalesce((select sum(l.points) from public.points_log l where l.student_id = p.id and l.created_at >= p_since), 0) end as pts
    from public.profiles p
    join public.schools s on s.id = p.school_id
    left join public.classes c on c.id = p.class_id
    where p.role = 'student' and auth.uid() is not null and (p_grade is null or c.grade = p_grade)
  ) x where x.pts > 0
  order by x.pts desc, x.fname
  limit 50
$$;

-- نتائج المسابقة (تظهر بعد مشاركة الطالبة أو بعد انتهاء المسابقة)
create or replace function public.competition_results(p_comp uuid)
returns table (student_id uuid, full_name text, school_name text, school_icon text, grade text, score int, total int, pct numeric, duration_ms int)
language sql stable security definer set search_path = public as $$
  select e.student_id, p.full_name, s.name, s.icon, e.grade, e.score, e.total,
         round(case when e.total > 0 then e.score::numeric / e.total * 100 else 0 end, 0), e.duration_ms
  from public.competition_entries e
  join public.profiles p on p.id = e.student_id
  left join public.schools s on s.id = e.school_id
  where e.competition_id = p_comp and auth.uid() is not null
    and (public.is_staff() or exists (select 1 from public.competition_entries x where x.competition_id = p_comp and x.student_id = auth.uid())
         or exists (select 1 from public.competitions c where c.id = p_comp and (c.ends_at < now() or c.finalized)))
  order by 8 desc, e.duration_ms nulls last
  limit 100
$$;

-- قاعة التكريم
create or replace function public.hall_of_fame(p_limit int default 60)
returns table (id uuid, student_id uuid, full_name text, school_name text, school_icon text, grade text, kind text, title text, reason text, icon text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select h.id, h.student_id, p.full_name, s.name, s.icon, c.grade, h.kind, h.title, h.reason, h.icon, h.created_at
  from public.honors h
  join public.profiles p on p.id = h.student_id
  left join public.schools s on s.id = h.school_id
  left join public.classes c on c.id = p.class_id
  where auth.uid() is not null
  order by h.created_at desc
  limit p_limit
$$;

-- ---------- الصلاحيات (Row Level Security) ----------
alter table public.schools enable row level security;
alter table public.classes enable row level security;
alter table public.profiles enable row level security;
alter table public.student_codes enable row level security;
alter table public.word_lists enable row level security;
alter table public.activities enable row level security;
alter table public.attempts enable row level security;
alter table public.points_log enable row level security;
alter table public.recordings enable row level security;
alter table public.messages enable row level security;
alter table public.projects enable row level security;
alter table public.project_likes enable row level security;
alter table public.saved_words enable row level security;
alter table public.units enable row level security;
alter table public.announcements enable row level security;
alter table public.competitions enable row level security;
alter table public.competition_entries enable row level security;
alter table public.honors enable row level security;

do $$ declare r record; begin
  for r in select policyname, tablename from pg_policies where schemaname = 'public' loop
    execute format('drop policy if exists %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

-- المدارس: الأسماء ظاهرة للجميع (لصفحة تسجيل المعلمات)، والتعديل للمديرة العامة
create policy schools_read on public.schools for select to anon, authenticated using (true);
create policy schools_admin on public.schools for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy classes_read on public.classes for select to authenticated using (public.is_admin() or school_id = public.my_school());
create policy classes_write on public.classes for all to authenticated
  using (public.is_admin() or (public.is_staff() and school_id = public.my_school()))
  with check (public.is_admin() or (public.is_staff() and school_id = public.my_school()));

create policy profiles_read on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin() or school_id = public.my_school());
create policy profiles_update on public.profiles for update to authenticated
  using (public.is_admin() or (public.is_staff() and school_id = public.my_school() and role = 'student'))
  with check (public.is_admin() or (school_id = public.my_school() and role = 'student'));
create policy profiles_delete on public.profiles for delete to authenticated
  using (public.is_admin() or (public.is_staff() and school_id = public.my_school() and role = 'student'));

create policy codes_staff on public.student_codes for all to authenticated
  using (public.is_admin() or (public.is_staff() and exists (select 1 from public.profiles p where p.id = student_id and p.school_id = public.my_school())))
  with check (public.is_admin() or (public.is_staff() and exists (select 1 from public.profiles p where p.id = student_id and p.school_id = public.my_school())));

create policy units_read on public.units for select to authenticated using (public.is_admin() or school_id = public.my_school());
-- وضع الزائرة: قراءة المحتوى التعليمي فقط (بدون بيانات الطالبات)
create policy units_visitor on public.units for select to anon using (true);
create policy lists_visitor on public.word_lists for select to anon using (true);
create policy classes_visitor on public.classes for select to anon using (true);

create policy ann_read on public.announcements for select to authenticated
  using (public.is_admin() or (school_id = public.my_school() and (class_id is null or class_id = public.my_class() or public.is_staff())));
create policy ann_write on public.announcements for all to authenticated
  using (public.is_admin() or (public.is_staff() and school_id = public.my_school()))
  with check (public.is_admin() or (public.is_staff() and school_id = public.my_school()));
create policy units_write on public.units for all to authenticated
  using (public.is_admin() or (public.is_staff() and school_id = public.my_school()))
  with check (public.is_admin() or (public.is_staff() and school_id = public.my_school()));

create policy lists_read on public.word_lists for select to authenticated using (public.is_admin() or school_id = public.my_school() or shared);

create policy comp_read on public.competitions for select to authenticated using (true);
create policy comp_admin on public.competitions for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy entries_read on public.competition_entries for select to authenticated
  using (student_id = auth.uid() or public.is_admin() or (public.is_staff() and school_id = public.my_school()));
create policy entries_insert on public.competition_entries for insert to authenticated with check (student_id = auth.uid());
create policy honors_read on public.honors for select to authenticated using (true);
create policy honors_write on public.honors for all to authenticated
  using (public.is_admin() or (public.is_staff() and school_id = public.my_school()))
  with check (public.is_admin() or (public.is_staff() and school_id = public.my_school()));
create policy lists_write on public.word_lists for all to authenticated
  using (public.is_admin() or (public.is_staff() and school_id = public.my_school()))
  with check (public.is_admin() or (public.is_staff() and school_id = public.my_school()));

create policy acts_read on public.activities for select to authenticated using (public.is_admin() or school_id = public.my_school());
create policy acts_write on public.activities for all to authenticated
  using (public.is_admin() or (public.is_staff() and school_id = public.my_school()))
  with check (public.is_admin() or (public.is_staff() and school_id = public.my_school()));

create policy attempts_read on public.attempts for select to authenticated
  using (student_id = auth.uid() or public.is_admin() or (public.is_staff() and school_id = public.my_school()));
create policy attempts_insert on public.attempts for insert to authenticated with check (student_id = auth.uid());

create policy points_read on public.points_log for select to authenticated
  using (student_id = auth.uid() or public.is_admin() or (public.is_staff() and school_id = public.my_school()));
create policy points_bonus on public.points_log for insert to authenticated
  with check (public.is_admin() or (public.is_staff() and school_id = public.my_school()));

create policy rec_read on public.recordings for select to authenticated
  using (student_id = auth.uid() or public.is_admin() or (public.is_staff() and school_id = public.my_school()));
create policy rec_insert on public.recordings for insert to authenticated with check (student_id = auth.uid());
create policy rec_review on public.recordings for update to authenticated
  using (public.is_admin() or (public.is_staff() and school_id = public.my_school()));
create policy rec_delete on public.recordings for delete to authenticated
  using (student_id = auth.uid() or public.is_admin() or (public.is_staff() and school_id = public.my_school()));

create policy msg_read on public.messages for select to authenticated
  using (from_id = auth.uid() or to_id = auth.uid() or public.is_admin()
         or (to_id is null and (class_id = public.my_class() or (public.is_staff() and school_id = public.my_school()))));
create policy msg_insert on public.messages for insert to authenticated
  with check (from_id = auth.uid() and (
    (to_id is null and public.is_staff())
    or exists (select 1 from public.profiles p where p.id = to_id
               and (p.school_id = public.my_school() or p.role = 'admin')
               and (public.is_staff() or p.role in ('teacher','admin')))));
create policy msg_delete on public.messages for delete to authenticated using (from_id = auth.uid() or public.is_admin());

create policy proj_read on public.projects for select to authenticated using (public.is_admin() or school_id = public.my_school());
create policy proj_insert on public.projects for insert to authenticated with check (student_id = auth.uid());
create policy proj_update on public.projects for update to authenticated
  using (public.is_admin() or (public.is_staff() and school_id = public.my_school()));
create policy proj_delete on public.projects for delete to authenticated
  using (student_id = auth.uid() or public.is_admin() or (public.is_staff() and school_id = public.my_school()));

create policy likes_read on public.project_likes for select to authenticated using (true);
create policy likes_own on public.project_likes for insert to authenticated with check (user_id = auth.uid());
create policy likes_del on public.project_likes for delete to authenticated using (user_id = auth.uid());

create policy saved_own on public.saved_words for all to authenticated
  using (student_id = auth.uid()) with check (student_id = auth.uid());

-- ---------- صلاحيات الوصول للجداول (الحماية الفعلية عبر RLS أعلاه) ----------
grant usage on schema public to anon, authenticated;
grant select on public.schools to anon;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant execute on all functions in schema public to authenticated;

-- منح صلاحيات الوصول لجداول Englo (الحماية الفعلية تبقى عبر RLS)
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant select on public.schools, public.classes, public.units, public.word_lists to anon;
grant execute on all functions in schema public to anon, authenticated;
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;

-- ---------- تخزين الملفات (صوت وصور) ----------
insert into storage.buckets (id, name, public, file_size_limit)
values ('media', 'media', false, 10485760)
on conflict (id) do nothing;

drop policy if exists "ew media read" on storage.objects;
drop policy if exists "ew media upload" on storage.objects;
drop policy if exists "ew media delete" on storage.objects;
create policy "ew media read" on storage.objects for select to authenticated
  using (bucket_id = 'media' and ((storage.foldername(name))[1] = public.my_school()::text or public.is_admin()));
create policy "ew media upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'media'
              and (storage.foldername(name))[1] = public.my_school()::text
              and (storage.foldername(name))[2] = auth.uid()::text);
create policy "ew media delete" on storage.objects for delete to authenticated
  using (bucket_id = 'media' and (storage.foldername(name))[2] = auth.uid()::text);

-- =====================================================================
--  بعد التشغيل: افتحي الموقع وسجّلي "حساب معلمة جديد" —
--  أول حساب يُسجَّل يصبح تلقائياً المديرة العامة ✨
-- =====================================================================

-- =====================================================================
--  (مدمج) تحديث 8: المشاريع (صورة / PDF / فيديو / رابط) + تعليقات الطالبات
--  آمن للتشغيل أكثر من مرة.
-- =====================================================================

-- 1) أنواع المشاريع
alter table public.projects add column if not exists kind text not null default 'image';
alter table public.projects add column if not exists link_url text;
alter table public.projects alter column image_path drop not null;
alter table public.projects drop constraint if exists projects_kind_chk;
alter table public.projects add constraint projects_kind_chk check (kind in ('image', 'pdf', 'video', 'link'));
alter table public.projects drop constraint if exists projects_media_chk;
alter table public.projects add constraint projects_media_chk check (
  (kind = 'link' and link_url ~* '^https://') or (kind <> 'link' and image_path is not null));

-- 2) التحكم في التعليقات: للمدرسة كاملة، ولكل طالبة
alter table public.schools add column if not exists comments_on boolean not null default true;
alter table public.profiles add column if not exists can_comment boolean not null default true;

-- 3) جدول التعليقات
create table if not exists public.project_comments (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  school_id uuid,
  body text not null check (char_length(btrim(body)) between 1 and 300),
  created_at timestamptz not null default now()
);
create index if not exists project_comments_idx on public.project_comments(project_id, created_at);

create or replace function public.project_comments_before() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_school uuid; v_role text; v_can boolean; v_on boolean;
begin
  new.user_id := auth.uid();
  select school_id into v_school from public.projects where id = new.project_id;
  if v_school is null then raise exception 'المشروع غير موجود'; end if;
  new.school_id := v_school;
  select role, can_comment into v_role, v_can from public.profiles where id = auth.uid();
  if v_role = 'student' then
    select comments_on into v_on from public.schools where id = v_school;
    if not coalesce(v_on, true) then raise exception 'التعليقات مقفلة حالياً'; end if;
    if not coalesce(v_can, true) then raise exception 'التعليق غير متاح لحسابك حالياً'; end if;
  end if;
  return new;
end $$;
drop trigger if exists project_comments_b on public.project_comments;
create trigger project_comments_b before insert on public.project_comments for each row execute function public.project_comments_before();

alter table public.project_comments enable row level security;
drop policy if exists pc_read on public.project_comments;
drop policy if exists pc_insert on public.project_comments;
drop policy if exists pc_delete on public.project_comments;
create policy pc_read on public.project_comments for select to authenticated
  using (public.is_admin() or school_id = public.my_school());
create policy pc_insert on public.project_comments for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.projects p where p.id = project_id and (p.school_id = public.my_school() or public.is_admin())));
create policy pc_delete on public.project_comments for delete to authenticated
  using (user_id = auth.uid() or public.is_admin() or (public.is_staff() and school_id = public.my_school()));
grant select, insert, delete on public.project_comments to authenticated;

-- 4) المعلمة تقفل/تفتح التعليقات لمدرستها (المشرفة لأي مدرسة)
create or replace function public.set_school_comments(p_school uuid, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (public.is_admin() or (public.is_staff() and p_school = public.my_school())) then
    raise exception 'غير مسموح';
  end if;
  update public.schools set comments_on = p_on where id = p_school;
end $$;
grant execute on function public.set_school_comments(uuid, boolean) to authenticated;

-- 5) الطالبة ما تقدر تغيّر صلاحية التعليق لنفسها
create or replace function public.guard_profile() returns trigger language plpgsql as $$
begin
  if current_user = 'authenticated' and not public.is_admin() then
    if new.role is distinct from old.role or new.points is distinct from old.points
       or new.login_no is distinct from old.login_no then
      raise exception 'غير مسموح بتعديل الدور أو النقاط';
    end if;
    if new.can_comment is distinct from old.can_comment and not public.is_staff() then
      raise exception 'غير مسموح';
    end if;
  end if;
  return new;
end $$;

-- 6) رفع ملفات حتى 50 ميجا (فيديو قصير / PDF)
update storage.buckets set file_size_limit = 52428800 where id = 'media';


-- =====================================================================
--  (مدمج) تحديث 10: نقاط يومية/أسبوعية + آخر دخول + المستوى المتقدم (نقاط التحدي المعزولة)
--  التوقيت: الرياض. الأسبوع: من الأحد إلى نهاية السبت. آمن للتشغيل أكثر من مرة.
-- =====================================================================

-- 1) أعمدة جديدة
alter table public.profiles add column if not exists last_seen_at timestamptz;
alter table public.profiles add column if not exists prev_seen_at timestamptz;
alter table public.profiles add column if not exists challenge_points int not null default 0;

-- 2) أدوات التاريخ بتوقيت الرياض
create or replace function public.ksa_today() returns date language sql stable as
$$ select (now() at time zone 'Asia/Riyadh')::date $$;
create or replace function public.ksa_week_start(d date default null) returns date language sql stable as
$$ select coalesce(d, public.ksa_today()) - extract(dow from coalesce(d, public.ksa_today()))::int $$;  -- الأحد
create or replace function public.ksa_ts(d date) returns timestamptz language sql immutable as
$$ select (d::timestamp at time zone 'Asia/Riyadh') $$;

-- 3) سجل نقاط التحدي (معزول عن النقاط العادية)
create table if not exists public.challenge_log (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles on delete cascade,
  school_id uuid,
  points int not null,
  reason text,
  created_at timestamptz not null default now()
);
create index if not exists challenge_log_idx on public.challenge_log(student_id, created_at);
create index if not exists points_log_idx on public.points_log(student_id, created_at);
alter table public.challenge_log enable row level security;
drop policy if exists cl_read on public.challenge_log;
create policy cl_read on public.challenge_log for select to authenticated
  using (student_id = auth.uid() or public.is_admin() or (public.is_staff() and school_id = public.my_school()));
grant select on public.challenge_log to authenticated;

create or replace function public.challenge_log_after() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.profiles set challenge_points = challenge_points + new.points where id = new.student_id;
  return new;
end $$;
drop trigger if exists challenge_log_a on public.challenge_log;
create trigger challenge_log_a after insert on public.challenge_log for each row execute function public.challenge_log_after();

-- 4) المحاولات: اليوم بتوقيت الرياض، والإجابة الخاطئة صفر، وأنشطة المستوى المتقدم (mode يبدأ بـ adv) تروح لنقاط التحدي
create or replace function public.attempts_before() returns trigger
language plpgsql security definer set search_path = public as $$
declare already int;
begin
  new.student_id := auth.uid();
  select school_id, class_id into new.school_id, new.class_id from public.profiles where id = auth.uid();
  new.total := greatest(0, least(coalesce(new.total, 0), 50));
  new.score := greatest(0, least(coalesce(new.score, 0), new.total));
  select count(*) into already from public.attempts a
   where a.student_id = new.student_id and a.mode = new.mode
     and a.list_id is not distinct from new.list_id
     and a.activity_id is not distinct from new.activity_id
     and a.title is not distinct from new.title
     and a.created_at >= public.ksa_ts(public.ksa_today());
  if already > 0 or new.score = 0 then new.points := 0;
  else new.points := new.score * 5 + case when new.total > 0 and new.score >= 0.7 * new.total then 20 else 0 end;
  end if;
  return new;
end $$;
create or replace function public.attempts_after() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.points > 0 then
    if new.mode like 'adv%' then
      insert into public.challenge_log (student_id, school_id, points, reason)
      values (new.student_id, new.school_id, new.points, coalesce(new.title, new.mode));
    else
      insert into public.points_log (student_id, points, reason, source, given_by)
      values (new.student_id, new.points, coalesce(new.title, new.mode), 'attempt', new.student_id);
    end if;
  end if;
  return new;
end $$;

-- 5) حماية الأعمدة الجديدة
create or replace function public.guard_profile() returns trigger language plpgsql as $$
begin
  if current_user = 'authenticated' and not public.is_admin() then
    if new.role is distinct from old.role or new.points is distinct from old.points
       or new.login_no is distinct from old.login_no or new.challenge_points is distinct from old.challenge_points
       or new.last_seen_at is distinct from old.last_seen_at or new.prev_seen_at is distinct from old.prev_seen_at then
      raise exception 'غير مسموح بتعديل الدور أو النقاط';
    end if;
    if new.can_comment is distinct from old.can_comment and not public.is_staff() then
      raise exception 'غير مسموح';
    end if;
  end if;
  return new;
end $$;

-- 6) تسجيل وقت الدخول (يرجّع وقت الدخول السابق)
create or replace function public.touch_seen() returns timestamptz
language plpgsql security definer set search_path = public as $$
declare prev timestamptz; last timestamptz;
begin
  select last_seen_at, prev_seen_at into last, prev from public.profiles where id = auth.uid();
  if last is null or now() - last > interval '30 minutes' then
    update public.profiles set prev_seen_at = last, last_seen_at = now() where id = auth.uid();
    return last;
  end if;
  update public.profiles set last_seen_at = now() where id = auth.uid();
  return prev;
end $$;
grant execute on function public.touch_seen() to authenticated;

-- 7) ملخص نقاط الطالبة: اليوم / الأسبوع / الترم / أيام الأسبوع / ترتيبها
create or replace function public.points_summary(p_student uuid default null) returns json
language plpgsql stable security definer set search_path = public as $$
declare sid uuid := coalesce(p_student, auth.uid()); me record; d0 date := public.ksa_today(); w0 date := public.ksa_week_start(); r json;
begin
  select id, school_id, class_id, points, challenge_points, prev_seen_at, last_seen_at into me from public.profiles where id = sid;
  if me.id is null then return null; end if;
  if sid <> auth.uid() and not (public.is_admin() or (public.is_staff() and me.school_id = public.my_school())) then raise exception 'غير مسموح'; end if;
  with wk as (
    select p.id, p.class_id, p.points as term,
      coalesce((select sum(l.points) from public.points_log l where l.student_id = p.id and l.created_at >= public.ksa_ts(w0)), 0) as week
    from public.profiles p where p.role = 'student' and p.school_id = me.school_id)
  select json_build_object(
    'today', coalesce((select sum(points) from public.points_log where student_id = sid and created_at >= public.ksa_ts(d0)), 0),
    'week', (select week from wk where id = sid),
    'term', me.points, 'challenge', me.challenge_points,
    'prev_week', coalesce((select sum(points) from public.points_log where student_id = sid and created_at >= public.ksa_ts(w0 - 7) and created_at < public.ksa_ts(w0)), 0),
    'days', (select json_agg(coalesce((select sum(l.points) from public.points_log l where l.student_id = sid
                and l.created_at >= public.ksa_ts(w0 + i) and l.created_at < public.ksa_ts(w0 + i + 1)), 0) order by i) from generate_series(0, 6) i),
    'week_start', w0,
    'rank_class_week', 1 + (select count(*) from wk where class_id = me.class_id and week > (select week from wk where id = sid)),
    'rank_school_week', 1 + (select count(*) from wk where week > (select week from wk where id = sid)),
    'rank_class_term', 1 + (select count(*) from wk where class_id = me.class_id and term > me.points),
    'rank_school_term', 1 + (select count(*) from wk where term > me.points),
    'class_count', (select count(*) from wk where class_id = me.class_id),
    'school_count', (select count(*) from wk),
    'last_seen', me.last_seen_at, 'prev_seen', me.prev_seen_at) into r;
  return r;
end $$;
grant execute on function public.points_summary(uuid) to authenticated;

-- 8) نجمات الأسبوع: الأولى في كل فصل (الأسبوع الماضي افتراضياً)
create or replace function public.weekly_stars(p_school uuid, p_week date default null)
returns table (class_id uuid, student_id uuid, full_name text, points bigint)
language sql stable security definer set search_path = public as $$
  with w as (select coalesce(p_week, public.ksa_week_start() - 7) as d),
  s as (
    select p.class_id, p.id, p.full_name, sum(l.points) as pts,
      row_number() over (partition by p.class_id order by sum(l.points) desc, min(l.created_at)) as rn
    from public.profiles p join public.points_log l on l.student_id = p.id, w
    where p.role = 'student' and p.school_id = p_school and p.class_id is not null
      and l.created_at >= public.ksa_ts(w.d) and l.created_at < public.ksa_ts(w.d + 7)
      and (p_school = public.my_school() or public.is_admin())
    group by p.class_id, p.id, p.full_name)
  select class_id, id, full_name, pts from s where rn = 1 and pts > 0 order by pts desc
$$;
grant execute on function public.weekly_stars(uuid, date) to authenticated;

-- 9) سلّم التحدي (المستوى المتقدم)
create or replace function public.challenge_leaderboard(p_school uuid, p_class uuid default null)
returns table (student_id uuid, full_name text, class_id uuid, points bigint)
language sql stable security definer set search_path = public as $$
  select p.id, p.full_name, p.class_id, p.challenge_points::bigint
  from public.profiles p
  where p.role = 'student' and p.school_id = p_school and p.challenge_points > 0
    and (p_class is null or p.class_id = p_class)
    and (p_school = public.my_school() or public.is_admin())
  order by 4 desc, 2 limit 100
$$;
grant execute on function public.challenge_leaderboard(uuid, uuid) to authenticated;

-- للتأكد
select public.ksa_today() as today_riyadh, public.ksa_week_start() as week_starts_sunday,
       (select count(*) from public.profiles where role = 'student') as students;
