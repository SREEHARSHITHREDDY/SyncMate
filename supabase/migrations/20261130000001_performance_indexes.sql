-- ============================================================
-- Performance Indexes Migration
-- Phase 3 — DB Indexing Audit
-- Created: 2026-11-30
-- ============================================================
-- Strategy:
--   • Composite indexes for the most common RLS / query patterns
--   • Partial indexes where rows are frequently filtered by status/bool
--   • CONCURRENTLY so live DB is not locked during creation
-- ============================================================

-- ── events ───────────────────────────────────────────────────────────────
-- Dashboard: load upcoming events for a user ordered by date
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_events_creator_date
  ON public.events (creator_id, event_date);

-- Calendar views filter by date range (the existing idx_events_date is single-col)
-- Adding a partial index for non-completed events (the most queried set)
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_events_active_date
  ON public.events (event_date)
  WHERE is_completed = false;

-- share_token lookups (public RSVP page)
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_events_share_token
  ON public.events (share_token)
  WHERE share_token IS NOT NULL;

-- ── event_responses ───────────────────────────────────────────────────────
-- RLS: "can user see this event?" checks response = 'accepted'
-- Very hot path — every event load triggers this
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_event_responses_user_response
  ON public.event_responses (user_id, response);

-- Find all pending invites for a user (notification badge)
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_event_responses_user_pending
  ON public.event_responses (user_id)
  WHERE response = 'pending';

-- ── friends ───────────────────────────────────────────────────────────────
-- is_friend_with() runs: (requester=A AND receiver=B) OR (requester=B AND receiver=A)
-- Composite index on both directions covers both sides of the OR
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_friends_pair_status
  ON public.friends (requester_id, receiver_id, status);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_friends_receiver_status
  ON public.friends (receiver_id, requester_id, status);

-- Pending requests shown in notifications (accepted-only friends list)
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_friends_accepted
  ON public.friends (requester_id, receiver_id)
  WHERE status = 'accepted';

-- ── notifications ─────────────────────────────────────────────────────────
-- The old idx_notifications_user is on user_id alone.
-- Most queries: WHERE user_id = ? AND is_read = false ORDER BY created_at DESC
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_notifications_user_unread
  ON public.notifications (user_id, created_at DESC)
  WHERE is_read = false;

-- Mark all as read: WHERE user_id = ? AND is_read = false
-- (covered by idx_notifications_user_unread above via index-only scan)

-- ── action_items ──────────────────────────────────────────────────────────
-- My tasks list: WHERE assignee_id = ? AND is_completed = false
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_action_items_assignee_active
  ON public.action_items (assignee_id, due_date)
  WHERE is_completed = false;

-- Event action items panel: WHERE event_id = ?
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_action_items_event_id
  ON public.action_items (event_id);

-- Reminder items: type = 'reminder' AND due_date = today
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_action_items_reminder_due
  ON public.action_items (due_date)
  WHERE item_type = 'reminder' AND is_completed = false;

-- ── meeting_minutes ───────────────────────────────────────────────────────
-- Minutes for an event (most common access pattern)
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_meeting_minutes_event_id
  ON public.meeting_minutes (event_id);

-- ── meeting_minute_attachments ────────────────────────────────────────────
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_minute_attachments_minute_id
  ON public.meeting_minute_attachments (minute_id);

-- ── availability_slots ────────────────────────────────────────────────────
-- Find slots for an event (find-time screen)
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_availability_slots_event_id
  ON public.availability_slots (event_id);

-- Find all slots a specific user submitted
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_availability_slots_user_id
  ON public.availability_slots (user_id);

-- ── plan_change_requests ──────────────────────────────────────────────────
-- View pending change requests for an event
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_plan_change_requests_event_status
  ON public.plan_change_requests (event_id, status);

-- ── change_request_votes ──────────────────────────────────────────────────
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_change_request_votes_request_id
  ON public.change_request_votes (change_request_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_change_request_votes_user
  ON public.change_request_votes (user_id);

-- ── ai_conversations ──────────────────────────────────────────────────────
-- Load conversation list for a user ordered by most recent
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_ai_conversations_user_updated
  ON public.ai_conversations (user_id, updated_at DESC);

-- ── ai_messages ───────────────────────────────────────────────────────────
-- Load messages for a conversation ordered chronologically
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_ai_messages_conv_created
  ON public.ai_messages (conversation_id, created_at ASC);

-- ── event_comments ────────────────────────────────────────────────────────
-- Comments for an event ordered by time (existing idx covers event_id only)
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_event_comments_event_created
  ON public.event_comments (event_id, created_at ASC);

-- ── event_reactions ───────────────────────────────────────────────────────
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_event_reactions_event_id
  ON public.event_reactions (event_id);

-- Prevent duplicate reactions: user + event + emoji (unique constraint check)
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_event_reactions_user_event
  ON public.event_reactions (user_id, event_id);

-- ── polls ─────────────────────────────────────────────────────────────────
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_polls_event_id
  ON public.polls (event_id);

-- ── poll_votes ────────────────────────────────────────────────────────────
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_poll_votes_poll_id
  ON public.poll_votes (poll_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_poll_votes_user_poll
  ON public.poll_votes (user_id, poll_id);

-- ── public_rsvps ──────────────────────────────────────────────────────────
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_public_rsvps_event_id
  ON public.public_rsvps (event_id);

-- ── subscriptions ─────────────────────────────────────────────────────────
-- Check if user has active subscription (gating premium features)
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_subscriptions_user_status
  ON public.subscriptions (user_id, status);

-- ── event_exceptions ─────────────────────────────────────────────────────
-- Recurring event exception lookups: WHERE event_id = ? AND exception_date = ?
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_event_exceptions_event_date
  ON public.event_exceptions (event_id, exception_date);

-- ── push_subscriptions ────────────────────────────────────────────────────
-- Send push to all subscriptions for a user
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_push_subscriptions_user_id
  ON public.push_subscriptions (user_id);

-- ── profiles ──────────────────────────────────────────────────────────────
-- Search profiles by name (friend search input)
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_profiles_name_trgm
  ON public.profiles USING gin (name gin_trgm_ops);

-- Email lookup (login / duplicate check)
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_profiles_email
  ON public.profiles (email);

-- ── rate_limits ───────────────────────────────────────────────────────────
-- Composite already hinted in migration; ensure it exists
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_rate_limits_user_action_window
  ON public.rate_limits (user_id, action, window_start);
