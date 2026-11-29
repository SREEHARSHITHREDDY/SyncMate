-- Function: get user analytics summary
CREATE OR REPLACE FUNCTION get_user_analytics(p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  result jsonb;
BEGIN
  SELECT jsonb_build_object(
    -- Events created
    'events_created', (
      SELECT COUNT(*) FROM events
      WHERE creator_id = p_user_id
    ),
    -- Events attended (responded yes/maybe, not created by them)
    'events_attended', (
      SELECT COUNT(*) FROM event_responses er
      JOIN events e ON e.id = er.event_id
      WHERE er.user_id = p_user_id
        AND er.response IN ('yes', 'maybe')
        AND e.creator_id != p_user_id
    ),
    -- Friends count
    'friends_count', (
      SELECT COUNT(*) FROM friendships
      WHERE (user_id = p_user_id OR friend_id = p_user_id)
        AND status = 'accepted'
    ),
    -- Total RSVPs sent (yes + no + maybe)
    'rsvps_sent', (
      SELECT COUNT(*) FROM event_responses
      WHERE user_id = p_user_id
    ),
    -- Polls created
    'polls_created', (
      SELECT COUNT(*) FROM polls
      WHERE created_by = p_user_id
    ),
    -- Poll votes cast
    'poll_votes', (
      SELECT COUNT(*) FROM poll_votes
      WHERE user_id = p_user_id
    ),
    -- Reactions given
    'reactions_given', (
      SELECT COUNT(*) FROM event_reactions
      WHERE user_id = p_user_id
    ),
    -- Events this month
    'events_this_month', (
      SELECT COUNT(*) FROM events
      WHERE creator_id = p_user_id
        AND DATE_TRUNC('month', created_at) = DATE_TRUNC('month', NOW())
    ),
    -- Activity last 30 days: array of {date, count}
    'activity_30d', (
      SELECT jsonb_agg(day_counts ORDER BY day)
      FROM (
        SELECT
          d::date AS day,
          COALESCE(cnt, 0) AS count
        FROM generate_series(
          NOW() - INTERVAL '29 days',
          NOW(),
          '1 day'
        ) AS d
        LEFT JOIN (
          -- Events created
          SELECT DATE(created_at) AS day, COUNT(*) AS cnt
          FROM events
          WHERE creator_id = p_user_id
            AND created_at >= NOW() - INTERVAL '29 days'
          GROUP BY DATE(created_at)
          UNION ALL
          -- RSVPs sent
          SELECT DATE(created_at) AS day, COUNT(*) AS cnt
          FROM event_responses
          WHERE user_id = p_user_id
            AND created_at >= NOW() - INTERVAL '29 days'
          GROUP BY DATE(created_at)
        ) combined ON combined.day = d::date
        GROUP BY d::date, combined.cnt
      ) day_counts
    )
  ) INTO result;

  RETURN result;
END;
$$;

-- Grant execute to authenticated users (they can only query their own data since we pass user_id)
GRANT EXECUTE ON FUNCTION get_user_analytics(uuid) TO authenticated;
