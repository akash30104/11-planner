-- 11 Planner (Weekly Planner) schema with strict RLS, FK indexes, and updated_at triggers.

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create table if not exists public.planner_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 80),
  strict_mode boolean not null default false,
  week_starts_on smallint not null default 1 check (week_starts_on between 0 and 6),
  theme text not null default 'light' check (theme in ('light', 'dark')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.habits (
  id text primary key default concat(
    to_char(now() at time zone 'utc', 'YYYYMMDDHH24MISSMS'),
    '-',
    gen_random_uuid()::text
  ),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 80),
  target_per_week smallint not null default 7 check (target_per_week between 1 and 7),
  category text not null default '' check (char_length(category) <= 32),
  sort_order integer not null default 0,
  created_on date not null default current_date,
  archived_at timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists habits_user_order_idx
  on public.habits (user_id, sort_order, created_at);

create table if not exists public.habit_logs (
  id text primary key default concat(
    to_char(now() at time zone 'utc', 'YYYYMMDDHH24MISSMS'),
    '-',
    gen_random_uuid()::text
  ),
  user_id uuid not null references auth.users(id) on delete cascade,
  habit_id text not null references public.habits(id) on delete cascade,
  log_date date not null,
  completed boolean not null default true,
  completed_at timestamptz not null default now(),
  unique (habit_id, log_date)
);

create index if not exists habit_logs_user_date_idx
  on public.habit_logs (user_id, log_date);

create index if not exists habit_logs_habit_id_idx
  on public.habit_logs (habit_id);

create table if not exists public.weeks (
  id text primary key default concat(
    to_char(now() at time zone 'utc', 'YYYYMMDDHH24MISSMS'),
    '-',
    gen_random_uuid()::text
  ),
  user_id uuid not null references auth.users(id) on delete cascade,
  week_start date not null,
  focus text not null default '' check (char_length(focus) <= 120),
  reward text not null default '' check (char_length(reward) <= 120),
  affirmation text not null default '' check (char_length(affirmation) <= 120),
  reflection text not null default '' check (char_length(reflection) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, week_start)
);

create table if not exists public.recurring_task_templates (
  id text primary key default concat(
    to_char(now() at time zone 'utc', 'YYYYMMDDHH24MISSMS'),
    '-',
    gen_random_uuid()::text
  ),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 120),
  priority text not null default 'normal' check (priority in ('low', 'normal', 'high')),
  days_of_week smallint[] not null default '{1,2,3,4,5}',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists recurring_templates_user_active_idx
  on public.recurring_task_templates (user_id, is_active);

create table if not exists public.tasks (
  id text primary key default concat(
    to_char(now() at time zone 'utc', 'YYYYMMDDHH24MISSMS'),
    '-',
    gen_random_uuid()::text
  ),
  user_id uuid not null references auth.users(id) on delete cascade,
  task_date date not null,
  title text not null check (char_length(trim(title)) between 1 and 120),
  completed boolean not null default false,
  completed_at timestamptz null,
  priority text not null default 'normal' check (priority in ('low', 'normal', 'high')),
  sort_order integer not null default 0,
  carried_from_date date null,
  recurring_template_id text null references public.recurring_task_templates(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tasks_recurring_day_unique unique (user_id, recurring_template_id, task_date)
);

create index if not exists tasks_user_date_order_idx
  on public.tasks (user_id, task_date, sort_order, created_at);

create index if not exists tasks_recurring_template_idx
  on public.tasks (recurring_template_id);

drop trigger if exists planner_settings_touch_updated_at on public.planner_settings;
create trigger planner_settings_touch_updated_at
  before update on public.planner_settings
  for each row execute function public.touch_updated_at();

drop trigger if exists habits_touch_updated_at on public.habits;
create trigger habits_touch_updated_at
  before update on public.habits
  for each row execute function public.touch_updated_at();

drop trigger if exists weeks_touch_updated_at on public.weeks;
create trigger weeks_touch_updated_at
  before update on public.weeks
  for each row execute function public.touch_updated_at();

drop trigger if exists recurring_templates_touch_updated_at on public.recurring_task_templates;
create trigger recurring_templates_touch_updated_at
  before update on public.recurring_task_templates
  for each row execute function public.touch_updated_at();

drop trigger if exists tasks_touch_updated_at on public.tasks;
create trigger tasks_touch_updated_at
  before update on public.tasks
  for each row execute function public.touch_updated_at();

grant usage on schema public to authenticated;
revoke all on public.planner_settings, public.habits, public.habit_logs, public.weeks, public.recurring_task_templates, public.tasks from public, anon;
grant select, insert, update, delete on public.planner_settings, public.habits, public.habit_logs, public.weeks, public.recurring_task_templates, public.tasks to authenticated;

alter table public.planner_settings enable row level security;
alter table public.habits enable row level security;
alter table public.habit_logs enable row level security;
alter table public.weeks enable row level security;
alter table public.recurring_task_templates enable row level security;
alter table public.tasks enable row level security;

drop policy if exists planner_settings_select_own on public.planner_settings;
create policy planner_settings_select_own on public.planner_settings
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists planner_settings_insert_own on public.planner_settings;
create policy planner_settings_insert_own on public.planner_settings
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists planner_settings_update_own on public.planner_settings;
create policy planner_settings_update_own on public.planner_settings
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists planner_settings_delete_own on public.planner_settings;
create policy planner_settings_delete_own on public.planner_settings
  for delete to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists habits_select_own on public.habits;
create policy habits_select_own on public.habits
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists habits_insert_own on public.habits;
create policy habits_insert_own on public.habits
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists habits_update_own on public.habits;
create policy habits_update_own on public.habits
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists habits_delete_own on public.habits;
create policy habits_delete_own on public.habits
  for delete to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists habit_logs_select_own on public.habit_logs;
create policy habit_logs_select_own on public.habit_logs
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists habit_logs_insert_own on public.habit_logs;
create policy habit_logs_insert_own on public.habit_logs
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.habits h
      where h.id = habit_id and h.user_id = (select auth.uid())
    )
  );

drop policy if exists habit_logs_update_own on public.habit_logs;
create policy habit_logs_update_own on public.habit_logs
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.habits h
      where h.id = habit_id and h.user_id = (select auth.uid())
    )
  );

drop policy if exists habit_logs_delete_own on public.habit_logs;
create policy habit_logs_delete_own on public.habit_logs
  for delete to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists weeks_select_own on public.weeks;
create policy weeks_select_own on public.weeks
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists weeks_insert_own on public.weeks;
create policy weeks_insert_own on public.weeks
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists weeks_update_own on public.weeks;
create policy weeks_update_own on public.weeks
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists weeks_delete_own on public.weeks;
create policy weeks_delete_own on public.weeks
  for delete to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists recurring_templates_select_own on public.recurring_task_templates;
create policy recurring_templates_select_own on public.recurring_task_templates
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists recurring_templates_insert_own on public.recurring_task_templates;
create policy recurring_templates_insert_own on public.recurring_task_templates
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists recurring_templates_update_own on public.recurring_task_templates;
create policy recurring_templates_update_own on public.recurring_task_templates
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists recurring_templates_delete_own on public.recurring_task_templates;
create policy recurring_templates_delete_own on public.recurring_task_templates
  for delete to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists tasks_select_own on public.tasks;
create policy tasks_select_own on public.tasks
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists tasks_insert_own on public.tasks;
create policy tasks_insert_own on public.tasks
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and (
      recurring_template_id is null
      or exists (
        select 1 from public.recurring_task_templates rt
        where rt.id = recurring_template_id and rt.user_id = (select auth.uid())
      )
    )
  );

drop policy if exists tasks_update_own on public.tasks;
create policy tasks_update_own on public.tasks
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and (
      recurring_template_id is null
      or exists (
        select 1 from public.recurring_task_templates rt
        where rt.id = recurring_template_id and rt.user_id = (select auth.uid())
      )
    )
  );

drop policy if exists tasks_delete_own on public.tasks;
create policy tasks_delete_own on public.tasks
  for delete to authenticated
  using ((select auth.uid()) = user_id);
