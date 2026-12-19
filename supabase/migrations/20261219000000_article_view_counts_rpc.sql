-- Count "Most Read" view events inside Postgres instead of downloading every
-- view row. View events are rows in public.comments with
-- author = '__paqtebi_view__'; article_id is GENERATED ALWAYS AS ("articleId").
-- Safe to run more than once.
CREATE INDEX IF NOT EXISTS comments_view_article_id_idx
  ON public.comments (article_id)
  WHERE author = '__paqtebi_view__';

CREATE OR REPLACE FUNCTION public.get_article_view_counts()
RETURNS TABLE (article_id text, views bigint)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT c.article_id::text, count(*)
  FROM public.comments AS c
  WHERE c.author = '__paqtebi_view__'
    AND c.article_id IS NOT NULL
  GROUP BY c.article_id;
$$;

-- Supabase default privileges would otherwise grant EXECUTE to anon/authenticated.
REVOKE ALL ON FUNCTION public.get_article_view_counts() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_article_view_counts() FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_article_view_counts() TO service_role;
