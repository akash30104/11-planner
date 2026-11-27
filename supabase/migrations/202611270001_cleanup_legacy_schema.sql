-- Cleanup legacy Content Flow schema in public prior to initializing 11 Planner.
-- Preserves Supabase internal schemas and public.rls_auto_enable().

drop table if exists
  public.approvals,
  public.video_submissions,
  public.task_updates,
  public.tasks,
  public.posts,
  public.client_channels,
  public.brand_members,
  public.invites,
  public.notifications,
  public.platforms,
  public.brands,
  public.profiles
cascade;

drop function if exists public.apply_approval() cascade;
drop function if exists public.contentflow_approved_videos(uuid) cascade;
drop function if exists public.contentflow_daily_summary(date) cascade;
drop function if exists public.contentflow_posts_trend(date, date) cascade;
drop function if exists public.current_role() cascade;
drop function if exists public.guard_approval() cascade;
drop function if exists public.guard_post() cascade;
drop function if exists public.guard_task_update() cascade;
drop function if exists public.guard_video_submission() cascade;
drop function if exists public.is_brand_member(uuid) cascade;
drop function if exists public.is_staff() cascade;
drop function if exists public.mark_task_ready_for_review() cascade;
drop function if exists public.notify_task_assignee() cascade;
drop function if exists public.set_updated_at() cascade;
drop function if exists public.update_task_progress(uuid, public.task_status, smallint, text) cascade;

drop type if exists
  public.app_role,
  public.approval_decision,
  public.approval_step,
  public.brand_type,
  public.embed_type,
  public.task_priority,
  public.task_status,
  public.video_status
cascade;
