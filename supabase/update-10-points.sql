-- =====================================================================
--  Englo — تحديث 10: نقاط يومية/أسبوعية + آخر دخول + المستوى المتقدم (نقاط التحدي المعزولة)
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
