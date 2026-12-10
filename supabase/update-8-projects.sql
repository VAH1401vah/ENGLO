-- =====================================================================
--  Englo — تحديث 8: المشاريع (صورة / PDF / فيديو / رابط) + تعليقات الطالبات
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

-- للتأكد
select (select count(*) from public.project_comments) as comments,
       (select file_size_limit from storage.buckets where id = 'media') as max_bytes,
       (select count(*) from public.schools where comments_on) as schools_with_comments_on;
