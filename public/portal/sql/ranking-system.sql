-- ============================================================================
-- Dasun Kumara / CLASSPRO — COMPLETE RANKING SYSTEM (MCQ + PDF EXAMS)
-- Safe & Non-Destructive: Additive only (IF NOT EXISTS / CREATE OR REPLACE).
-- Supports:
--   1. Single MCQ exam & single PDF exam live rankings
--   2. Ranking Groups combining multiple MCQ & PDF sittings
--   3. Deduplication per student (best / first / latest attempt)
--   4. Combine modes: best_sitting, sum, average, weighted (e.g. 40% + 60%)
--   5. Filters: institute, batch, district, date range
--   6. Tie-breaker option (less time taken ranks higher), Top N, visibility flags
--   7. Strict RLS: students only see published rankings & permitted columns
-- Run in Supabase Dashboard -> SQL Editor.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. ADDITIVE COLUMNS ON STUDENTS (Institute & District)
-- ----------------------------------------------------------------------------
ALTER TABLE IF EXISTS public.students
  ADD COLUMN IF NOT EXISTS institute text,
  ADD COLUMN IF NOT EXISTS district text;

CREATE INDEX IF NOT EXISTS idx_students_institute
  ON public.students (institute);

CREATE INDEX IF NOT EXISTS idx_students_district
  ON public.students (district);

CREATE INDEX IF NOT EXISTS idx_students_batch
  ON public.students (batch);

-- ----------------------------------------------------------------------------
-- 2. RANKING GROUPS & ATTACHED EXAMS TABLES
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ranking_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 200),
  description text,
  exam_year_id uuid REFERENCES public.exam_years(id) ON DELETE SET NULL,
  attempt_strategy text NOT NULL DEFAULT 'best'
    CHECK (attempt_strategy IN ('best', 'first', 'latest')),
  combine_mode text NOT NULL DEFAULT 'best_sitting'
    CHECK (combine_mode IN ('best_sitting', 'sum', 'average', 'weighted')),
  tie_breaker_time boolean NOT NULL DEFAULT true,
  is_open boolean NOT NULL DEFAULT true,
  is_published boolean NOT NULL DEFAULT false,
  top_n integer NULL CHECK (top_n IS NULL OR top_n > 0),
  show_marks boolean NOT NULL DEFAULT true,
  show_institute boolean NOT NULL DEFAULT true,
  display_date text,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.ranking_group_exams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES public.ranking_groups(id) ON DELETE CASCADE,
  exam_type text NOT NULL CHECK (exam_type IN ('MCQ', 'PDF')),
  exam_id text NOT NULL,
  exam_title text,
  weight numeric(6,2) NOT NULL DEFAULT 100 CHECK (weight > 0),
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (group_id, exam_type, exam_id)
);

CREATE INDEX IF NOT EXISTS idx_ranking_groups_published
  ON public.ranking_groups (is_published, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_ranking_group_exams_group
  ON public.ranking_group_exams (group_id, position, created_at);

-- ----------------------------------------------------------------------------
-- 3. ROW LEVEL SECURITY (RLS)
-- ----------------------------------------------------------------------------
ALTER TABLE public.ranking_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ranking_group_exams ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'ranking_groups' AND policyname = 'ranking_groups_admin_all'
  ) THEN
    CREATE POLICY ranking_groups_admin_all
      ON public.ranking_groups FOR ALL
      TO authenticated
      USING (public.is_admin())
      WITH CHECK (public.is_admin());
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'ranking_groups' AND policyname = 'ranking_groups_student_select_published'
  ) THEN
    CREATE POLICY ranking_groups_student_select_published
      ON public.ranking_groups FOR SELECT
      TO authenticated
      USING (is_published = true AND public.pdfx_is_student());
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'ranking_group_exams' AND policyname = 'ranking_group_exams_admin_all'
  ) THEN
    CREATE POLICY ranking_group_exams_admin_all
      ON public.ranking_group_exams FOR ALL
      TO authenticated
      USING (public.is_admin())
      WITH CHECK (public.is_admin());
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'ranking_group_exams' AND policyname = 'ranking_group_exams_student_select_published'
  ) THEN
    CREATE POLICY ranking_group_exams_student_select_published
      ON public.ranking_group_exams FOR SELECT
      TO authenticated
      USING (
        public.pdfx_is_student()
        AND EXISTS (
          SELECT 1 FROM public.ranking_groups g
          WHERE g.id = ranking_group_exams.group_id
            AND g.is_published = true
        )
      );
  END IF;
END $$;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.ranking_groups TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ranking_group_exams TO authenticated;

-- ----------------------------------------------------------------------------
-- 4. ADMIN HELPER RPCs FOR STUDENT INSTITUTE & DISTRICT
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_list_student_institutes()
RETURNS TABLE(id text, name text, batch text, exam_year_id uuid, institute text, district text, status text)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin access required.' USING errcode = '42501';
  END IF;

  RETURN QUERY
  SELECT s.id, s.name, s.batch, s.exam_year_id, s.institute, s.district, s.status
  FROM public.students s
  ORDER BY s.id ASC;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_list_student_institutes() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_list_student_institutes() TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_update_student_meta(p_updates jsonb)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_item jsonb;
  v_count integer := 0;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin access required.' USING errcode = '42501';
  END IF;

  IF p_updates IS NULL OR jsonb_typeof(p_updates) <> 'array' THEN
    RAISE EXCEPTION 'Expected a JSON array of updates.';
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_updates)
  LOOP
    UPDATE public.students
    SET
      institute = CASE
        WHEN v_item ? 'institute' THEN NULLIF(trim(COALESCE(v_item ->> 'institute', '')), '')
        ELSE institute
      END,
      district = CASE
        WHEN v_item ? 'district' THEN NULLIF(trim(COALESCE(v_item ->> 'district', '')), '')
        ELSE district
      END
    WHERE id = (v_item ->> 'id');

    IF FOUND THEN
      v_count := v_count + 1;
    END IF;
  END LOOP;

  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_update_student_meta(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_update_student_meta(jsonb) TO authenticated;

-- ----------------------------------------------------------------------------
-- 5. RANKING GROUP BOARD CALCULATION RPC (Supports MCQ + PDF, Admin + Student)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_ranking_group_board(
  p_group_id uuid,
  p_institute text DEFAULT NULL,
  p_batch text DEFAULT NULL,
  p_district text DEFAULT NULL,
  p_date_from timestamptz DEFAULT NULL,
  p_date_to timestamptz DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_is_admin boolean := public.is_admin();
  v_my_student_id text := NULL;
  v_group public.ranking_groups%rowtype;
  v_exam_count integer := 0;
  v_total_weight numeric := 0;
  v_total_possible numeric := 0;
  v_rows jsonb := '[]'::jsonb;
  v_my_entry jsonb := NULL;
  v_total_participants integer := 0;
  v_institutes jsonb := '[]'::jsonb;
  v_batches jsonb := '[]'::jsonb;
  v_districts jsonb := '[]'::jsonb;
  v_inst_filter text := NULLIF(trim(COALESCE(p_institute, '')), '');
  v_batch_filter text := NULLIF(trim(COALESCE(p_batch, '')), '');
  v_dist_filter text := NULLIF(trim(COALESCE(p_district, '')), '');
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF NOT v_is_admin THEN
    SELECT s.id INTO v_my_student_id
    FROM public.students s
    WHERE s.auth_id = v_uid AND s.status = 'Active'
    LIMIT 1;

    IF v_my_student_id IS NULL THEN
      RAISE EXCEPTION 'Student account not found or inactive.';
    END IF;
  END IF;

  SELECT * INTO v_group
  FROM public.ranking_groups
  WHERE id = p_group_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ranking group not found.';
  END IF;

  IF NOT v_is_admin AND NOT v_group.is_published THEN
    RAISE EXCEPTION 'This ranking is not published yet.';
  END IF;

  SELECT
    count(*),
    COALESCE(sum(ge.weight), 0)
  INTO v_exam_count, v_total_weight
  FROM public.ranking_group_exams ge
  WHERE ge.group_id = p_group_id;

  IF v_exam_count = 0 THEN
    RETURN jsonb_build_object(
      'group', to_jsonb(v_group),
      'total_participants', 0,
      'rows', '[]'::jsonb,
      'my_entry', NULL,
      'filters', jsonb_build_object('institutes', '[]'::jsonb, 'batches', '[]'::jsonb, 'districts', '[]'::jsonb)
    );
  END IF;

  WITH group_exams AS (
    SELECT
      ge.id AS link_id,
      ge.exam_type,
      ge.exam_id,
      ge.weight,
      ge.position,
      CASE
        WHEN ge.exam_type = 'MCQ' THEN COALESCE(
          NULLIF((SELECT sum(q.marks)::numeric FROM public.questions q WHERE q.paper_id = ge.exam_id), 0),
          NULLIF((SELECT max(r.total_marks)::numeric FROM public.results r WHERE r.paper_id = ge.exam_id), 0),
          100
        )
        ELSE COALESCE(
          (SELECT (pe.question_count::numeric * pe.marks_per_question::numeric) FROM public.pdf_exams pe WHERE pe.id::text = ge.exam_id),
          100
        )
      END AS max_marks
    FROM public.ranking_group_exams ge
    WHERE ge.group_id = p_group_id
  ),
  raw_attempts AS (
    -- Standard MCQ exam results
    SELECT
      s.id AS student_id,
      s.name AS student_name,
      s.institute,
      s.batch,
      s.district,
      ge.link_id,
      ge.exam_type,
      ge.exam_id,
      ge.weight,
      COALESCE(r.score, 0)::numeric AS score,
      GREATEST(COALESCE(NULLIF(r.total_marks, 0)::numeric, ge.max_marks), 1) AS max_marks,
      ROUND(
        (COALESCE(r.score, 0)::numeric / GREATEST(COALESCE(NULLIF(r.total_marks, 0)::numeric, ge.max_marks), 1)) * 100,
        2
      ) AS pct,
      COALESCE(r.time_taken_sec, 0) AS time_taken_sec,
      r.submitted_at
    FROM group_exams ge
    JOIN public.results r ON ge.exam_type = 'MCQ' AND r.paper_id = ge.exam_id
    JOIN public.students s ON s.id = r.student_id
    WHERE (p_date_from IS NULL OR r.submitted_at >= p_date_from)
      AND (p_date_to IS NULL OR r.submitted_at <= p_date_to)

    UNION ALL

    -- PDF MCQ exam attempts
    SELECT
      s.id AS student_id,
      s.name AS student_name,
      s.institute,
      s.batch,
      s.district,
      ge.link_id,
      ge.exam_type,
      ge.exam_id,
      ge.weight,
      COALESCE(a.score, 0)::numeric AS score,
      GREATEST(ge.max_marks, 1) AS max_marks,
      ROUND(
        CASE
          WHEN ge.max_marks > 0 THEN (COALESCE(a.score, 0)::numeric / ge.max_marks) * 100
          ELSE COALESCE(a.percentage, 0)::numeric
        END,
        2
      ) AS pct,
      COALESCE(a.time_taken_sec, 0) AS time_taken_sec,
      a.submitted_at
    FROM group_exams ge
    JOIN public.pdf_attempts a ON ge.exam_type = 'PDF' AND a.exam_id::text = ge.exam_id AND a.submitted_at IS NOT NULL
    JOIN public.students s ON s.auth_id = a.student_id
    WHERE (p_date_from IS NULL OR a.submitted_at >= p_date_from)
      AND (p_date_to IS NULL OR a.submitted_at <= p_date_to)
  ),
  per_exam_picked AS (
    SELECT * FROM (
      SELECT
        ra.*,
        row_number() OVER (
          PARTITION BY ra.student_id, ra.link_id
          ORDER BY
            CASE WHEN v_group.attempt_strategy = 'best' THEN -ra.pct ELSE 0 END ASC,
            CASE WHEN v_group.attempt_strategy = 'best' THEN -ra.score ELSE 0 END ASC,
            CASE WHEN v_group.attempt_strategy = 'best' THEN ra.time_taken_sec ELSE 0 END ASC,
            CASE WHEN v_group.attempt_strategy = 'latest' THEN -extract(epoch FROM ra.submitted_at) ELSE extract(epoch FROM ra.submitted_at) END ASC
        ) AS rn_exam
      FROM raw_attempts ra
    ) sub
    WHERE sub.rn_exam = 1
  ),
  group_totals AS (
    SELECT
      COALESCE(sum(ge.max_marks), 0) AS sum_max_marks,
      COALESCE(sum(ge.weight), 0) AS sum_weights
    FROM group_exams ge
  ),
  student_filtered_pool AS (
    SELECT *
    FROM per_exam_picked pep
    WHERE (v_inst_filter IS NULL OR lower(COALESCE(pep.institute, '')) = lower(v_inst_filter))
      AND (v_batch_filter IS NULL OR lower(COALESCE(pep.batch, '')) = lower(v_batch_filter))
      AND (v_dist_filter IS NULL OR lower(COALESCE(pep.district, '')) = lower(v_dist_filter))
  ),
  best_sitting_picked AS (
    SELECT * FROM (
      SELECT
        sfp.*,
        count(*) OVER (PARTITION BY sfp.student_id) AS attempts_count,
        row_number() OVER (
          PARTITION BY sfp.student_id
          ORDER BY
            CASE WHEN v_group.attempt_strategy = 'best' THEN -sfp.pct ELSE 0 END ASC,
            CASE WHEN v_group.attempt_strategy = 'best' THEN -sfp.score ELSE 0 END ASC,
            CASE WHEN v_group.attempt_strategy = 'best' THEN sfp.time_taken_sec ELSE 0 END ASC,
            CASE WHEN v_group.attempt_strategy = 'latest' THEN -extract(epoch FROM sfp.submitted_at) ELSE extract(epoch FROM sfp.submitted_at) END ASC
        ) AS rn_group
      FROM student_filtered_pool sfp
    ) s
    WHERE s.rn_group = 1
  ),
  combined_students AS (
    SELECT
      bsp.student_id,
      bsp.student_name,
      bsp.institute,
      bsp.batch,
      bsp.district,
      bsp.score,
      bsp.max_marks AS total_marks,
      bsp.pct AS percentage,
      bsp.time_taken_sec,
      bsp.attempts_count::integer AS attempts_count,
      bsp.submitted_at
    FROM best_sitting_picked bsp
    WHERE v_group.combine_mode = 'best_sitting'

    UNION ALL

    SELECT
      sfp.student_id,
      max(sfp.student_name) AS student_name,
      max(sfp.institute) AS institute,
      max(sfp.batch) AS batch,
      max(sfp.district) AS district,
      CASE
        WHEN v_group.combine_mode = 'sum' THEN ROUND(sum(sfp.score), 2)
        WHEN v_group.combine_mode = 'average' THEN ROUND(sum(sfp.score) / GREATEST(v_exam_count, 1), 2)
        WHEN v_group.combine_mode = 'weighted' THEN ROUND(sum(sfp.pct * sfp.weight) / NULLIF(max(gt.sum_weights), 0), 2)
        ELSE ROUND(sum(sfp.score), 2)
      END AS score,
      CASE
        WHEN v_group.combine_mode = 'sum' THEN ROUND(max(gt.sum_max_marks), 2)
        WHEN v_group.combine_mode = 'average' THEN ROUND(max(gt.sum_max_marks) / GREATEST(v_exam_count, 1), 2)
        WHEN v_group.combine_mode = 'weighted' THEN 100.00
        ELSE ROUND(max(gt.sum_max_marks), 2)
      END AS total_marks,
      CASE
        WHEN v_group.combine_mode = 'sum' THEN ROUND((sum(sfp.score) / NULLIF(max(gt.sum_max_marks), 0)) * 100, 2)
        WHEN v_group.combine_mode = 'average' THEN ROUND(sum(sfp.pct) / GREATEST(v_exam_count, 1), 2)
        WHEN v_group.combine_mode = 'weighted' THEN ROUND(sum(sfp.pct * sfp.weight) / NULLIF(max(gt.sum_weights), 0), 2)
        ELSE 0
      END AS percentage,
      sum(sfp.time_taken_sec)::integer AS time_taken_sec,
      count(*)::integer AS attempts_count,
      max(sfp.submitted_at) AS submitted_at
    FROM student_filtered_pool sfp
    CROSS JOIN group_totals gt
    WHERE v_group.combine_mode IN ('sum', 'average', 'weighted')
    GROUP BY sfp.student_id
  ),
  ranked AS (
    SELECT
      cs.*,
      CASE
        WHEN v_group.tie_breaker_time THEN
          rank() OVER (ORDER BY cs.percentage DESC, cs.score DESC, cs.time_taken_sec ASC)
        ELSE
          rank() OVER (ORDER BY cs.percentage DESC, cs.score DESC)
      END AS rank
    FROM combined_students cs
  ),
  distinct_filters AS (
    SELECT
      COALESCE((SELECT jsonb_agg(DISTINCT x.institute ORDER BY x.institute) FROM per_exam_picked x WHERE NULLIF(trim(x.institute), '') IS NOT NULL), '[]'::jsonb) AS institutes,
      COALESCE((SELECT jsonb_agg(DISTINCT x.batch ORDER BY x.batch) FROM per_exam_picked x WHERE NULLIF(trim(x.batch), '') IS NOT NULL), '[]'::jsonb) AS batches,
      COALESCE((SELECT jsonb_agg(DISTINCT x.district ORDER BY x.district) FROM per_exam_picked x WHERE NULLIF(trim(x.district), '') IS NOT NULL), '[]'::jsonb) AS districts
  )
  SELECT
    (SELECT count(*) FROM ranked),
    df.institutes,
    df.batches,
    df.districts,
    COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'rank', r.rank,
          'student_id', CASE WHEN v_is_admin OR r.student_id = v_my_student_id THEN r.student_id ELSE NULL END,
          'name', r.student_name,
          'institute', CASE WHEN v_is_admin OR v_group.show_institute THEN r.institute ELSE NULL END,
          'batch', r.batch,
          'district', CASE WHEN v_is_admin OR v_group.show_institute THEN r.district ELSE NULL END,
          'score', CASE WHEN v_is_admin OR v_group.show_marks OR r.student_id = v_my_student_id THEN r.score ELSE NULL END,
          'total_marks', CASE WHEN v_is_admin OR v_group.show_marks OR r.student_id = v_my_student_id THEN r.total_marks ELSE NULL END,
          'percentage', CASE WHEN v_is_admin OR v_group.show_marks OR r.student_id = v_my_student_id THEN r.percentage ELSE NULL END,
          'time_taken_sec', r.time_taken_sec,
          'attempts_count', r.attempts_count,
          'submitted_at', r.submitted_at,
          'is_me', (v_my_student_id IS NOT NULL AND r.student_id = v_my_student_id)
        )
        ORDER BY r.rank ASC, r.time_taken_sec ASC, r.student_name ASC
      )
      FROM (
        SELECT * FROM ranked
        ORDER BY rank ASC, time_taken_sec ASC, student_name ASC
        LIMIT CASE WHEN NOT v_is_admin AND v_group.top_n IS NOT NULL THEN v_group.top_n ELSE 5000 END
      ) r
    ), '[]'::jsonb),
    (
      SELECT jsonb_build_object(
        'rank', r.rank,
        'student_id', r.student_id,
        'name', r.student_name,
        'institute', r.institute,
        'batch', r.batch,
        'district', r.district,
        'score', r.score,
        'total_marks', r.total_marks,
        'percentage', r.percentage,
        'time_taken_sec', r.time_taken_sec,
        'attempts_count', r.attempts_count,
        'submitted_at', r.submitted_at,
        'is_me', true
      )
      FROM ranked r
      WHERE v_my_student_id IS NOT NULL AND r.student_id = v_my_student_id
      LIMIT 1
    )
  INTO v_total_participants, v_institutes, v_batches, v_districts, v_rows, v_my_entry
  FROM distinct_filters df;

  RETURN jsonb_build_object(
    'group', to_jsonb(v_group),
    'total_participants', COALESCE(v_total_participants, 0),
    'rows', COALESCE(v_rows, '[]'::jsonb),
    'my_entry', v_my_entry,
    'filters', jsonb_build_object(
      'institutes', COALESCE(v_institutes, '[]'::jsonb),
      'batches', COALESCE(v_batches, '[]'::jsonb),
      'districts', COALESCE(v_districts, '[]'::jsonb)
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_ranking_group_board(uuid, text, text, text, timestamptz, timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_ranking_group_board(uuid, text, text, text, timestamptz, timestamptz) TO authenticated;

-- ----------------------------------------------------------------------------
-- 6. SINGLE EXAM LIVE RANKING RPC (Admin — works for any MCQ or PDF exam)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_single_exam_ranking(
  p_exam_type text,
  p_exam_id text,
  p_attempt_strategy text DEFAULT 'best',
  p_tie_breaker_time boolean DEFAULT true,
  p_institute text DEFAULT NULL,
  p_batch text DEFAULT NULL,
  p_district text DEFAULT NULL,
  p_date_from timestamptz DEFAULT NULL,
  p_date_to timestamptz DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_strategy text := CASE WHEN p_attempt_strategy IN ('best', 'first', 'latest') THEN p_attempt_strategy ELSE 'best' END;
  v_inst_filter text := NULLIF(trim(COALESCE(p_institute, '')), '');
  v_batch_filter text := NULLIF(trim(COALESCE(p_batch, '')), '');
  v_dist_filter text := NULLIF(trim(COALESCE(p_district, '')), '');
  v_title text := '';
  v_max_marks numeric := 100;
  v_rows jsonb := '[]'::jsonb;
  v_institutes jsonb := '[]'::jsonb;
  v_batches jsonb := '[]'::jsonb;
  v_districts jsonb := '[]'::jsonb;
  v_total integer := 0;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin access required.' USING errcode = '42501';
  END IF;

  IF p_exam_type = 'MCQ' THEN
    SELECT p.title,
      COALESCE(NULLIF((SELECT sum(q.marks)::numeric FROM public.questions q WHERE q.paper_id = p.id), 0), 100)
    INTO v_title, v_max_marks
    FROM public.papers p WHERE p.id = p_exam_id;
  ELSIF p_exam_type = 'PDF' THEN
    SELECT pe.title, (pe.question_count::numeric * pe.marks_per_question::numeric)
    INTO v_title, v_max_marks
    FROM public.pdf_exams pe WHERE pe.id::text = p_exam_id;
  ELSE
    RAISE EXCEPTION 'Invalid exam type.';
  END IF;

  WITH raw_attempts AS (
    SELECT
      s.id AS student_id,
      s.name AS student_name,
      s.institute,
      s.batch,
      s.district,
      COALESCE(r.score, 0)::numeric AS score,
      GREATEST(COALESCE(NULLIF(r.total_marks, 0)::numeric, v_max_marks), 1) AS total_marks,
      ROUND((COALESCE(r.score, 0)::numeric / GREATEST(COALESCE(NULLIF(r.total_marks, 0)::numeric, v_max_marks), 1)) * 100, 2) AS percentage,
      COALESCE(r.time_taken_sec, 0) AS time_taken_sec,
      r.submitted_at
    FROM public.results r
    JOIN public.students s ON s.id = r.student_id
    WHERE p_exam_type = 'MCQ'
      AND r.paper_id = p_exam_id
      AND (p_date_from IS NULL OR r.submitted_at >= p_date_from)
      AND (p_date_to IS NULL OR r.submitted_at <= p_date_to)

    UNION ALL

    SELECT
      s.id AS student_id,
      s.name AS student_name,
      s.institute,
      s.batch,
      s.district,
      COALESCE(a.score, 0)::numeric AS score,
      GREATEST(v_max_marks, 1) AS total_marks,
      ROUND(CASE WHEN v_max_marks > 0 THEN (COALESCE(a.score, 0)::numeric / v_max_marks) * 100 ELSE COALESCE(a.percentage, 0)::numeric END, 2) AS percentage,
      COALESCE(a.time_taken_sec, 0) AS time_taken_sec,
      a.submitted_at
    FROM public.pdf_attempts a
    JOIN public.students s ON s.auth_id = a.student_id
    WHERE p_exam_type = 'PDF'
      AND a.exam_id::text = p_exam_id
      AND a.submitted_at IS NOT NULL
      AND (p_date_from IS NULL OR a.submitted_at >= p_date_from)
      AND (p_date_to IS NULL OR a.submitted_at <= p_date_to)
  ),
  deduped AS (
    SELECT * FROM (
      SELECT
        ra.*,
        count(*) OVER (PARTITION BY ra.student_id) AS attempts_count,
        row_number() OVER (
          PARTITION BY ra.student_id
          ORDER BY
            CASE WHEN v_strategy = 'best' THEN -ra.percentage ELSE 0 END ASC,
            CASE WHEN v_strategy = 'best' THEN -ra.score ELSE 0 END ASC,
            CASE WHEN v_strategy = 'best' THEN ra.time_taken_sec ELSE 0 END ASC,
            CASE WHEN v_strategy = 'latest' THEN -extract(epoch FROM ra.submitted_at) ELSE extract(epoch FROM ra.submitted_at) END ASC
        ) AS rn
      FROM raw_attempts ra
    ) t WHERE t.rn = 1
  ),
  filtered AS (
    SELECT * FROM deduped d
    WHERE (v_inst_filter IS NULL OR lower(COALESCE(d.institute, '')) = lower(v_inst_filter))
      AND (v_batch_filter IS NULL OR lower(COALESCE(d.batch, '')) = lower(v_batch_filter))
      AND (v_dist_filter IS NULL OR lower(COALESCE(d.district, '')) = lower(v_dist_filter))
  ),
  ranked AS (
    SELECT
      f.*,
      CASE
        WHEN p_tie_breaker_time THEN
          rank() OVER (ORDER BY f.percentage DESC, f.score DESC, f.time_taken_sec ASC)
        ELSE
          rank() OVER (ORDER BY f.percentage DESC, f.score DESC)
      END AS rank
    FROM filtered f
  )
  SELECT
    (SELECT count(*) FROM ranked),
    COALESCE((SELECT jsonb_agg(DISTINCT d.institute ORDER BY d.institute) FROM deduped d WHERE NULLIF(trim(d.institute), '') IS NOT NULL), '[]'::jsonb),
    COALESCE((SELECT jsonb_agg(DISTINCT d.batch ORDER BY d.batch) FROM deduped d WHERE NULLIF(trim(d.batch), '') IS NOT NULL), '[]'::jsonb),
    COALESCE((SELECT jsonb_agg(DISTINCT d.district ORDER BY d.district) FROM deduped d WHERE NULLIF(trim(d.district), '') IS NOT NULL), '[]'::jsonb),
    COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'rank', r.rank,
          'student_id', r.student_id,
          'name', r.student_name,
          'institute', r.institute,
          'batch', r.batch,
          'district', r.district,
          'score', r.score,
          'total_marks', r.total_marks,
          'percentage', r.percentage,
          'time_taken_sec', r.time_taken_sec,
          'attempts_count', r.attempts_count::integer,
          'submitted_at', r.submitted_at,
          'is_me', false
        )
        ORDER BY r.rank ASC, r.time_taken_sec ASC, r.student_name ASC
      )
      FROM ranked r
    ), '[]'::jsonb)
  INTO v_total, v_institutes, v_batches, v_districts, v_rows;

  RETURN jsonb_build_object(
    'title', COALESCE(v_title, p_exam_id),
    'exam_type', p_exam_type,
    'exam_id', p_exam_id,
    'total_participants', COALESCE(v_total, 0),
    'rows', v_rows,
    'filters', jsonb_build_object(
      'institutes', v_institutes,
      'batches', v_batches,
      'districts', v_districts
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_single_exam_ranking(text, text, text, boolean, text, text, text, timestamptz, timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_single_exam_ranking(text, text, text, boolean, text, text, text, timestamptz, timestamptz) TO authenticated;

-- ----------------------------------------------------------------------------
-- 7. STUDENT PUBLISHED RANKING GROUPS LIST RPC
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_student_published_rankings()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_student public.students%rowtype;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  SELECT * INTO v_student
  FROM public.students
  WHERE auth_id = v_uid AND status = 'Active'
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Student account not found or inactive.';
  END IF;

  RETURN COALESCE((
    SELECT jsonb_agg(
      jsonb_build_object(
        'id', g.id,
        'title', g.title,
        'description', g.description,
        'exam_year_id', g.exam_year_id,
        'attempt_strategy', g.attempt_strategy,
        'combine_mode', g.combine_mode,
        'tie_breaker_time', g.tie_breaker_time,
        'is_open', g.is_open,
        'is_published', g.is_published,
        'top_n', g.top_n,
        'show_marks', g.show_marks,
        'show_institute', g.show_institute,
        'display_date', g.display_date,
        'created_at', g.created_at,
        'exam_count', (SELECT count(*) FROM public.ranking_group_exams ge WHERE ge.group_id = g.id)
      )
      ORDER BY g.created_at DESC
    )
    FROM public.ranking_groups g
    WHERE g.is_published = true
      AND (g.exam_year_id IS NULL OR v_student.exam_year_id IS NULL OR g.exam_year_id = v_student.exam_year_id)
  ), '[]'::jsonb);
END;
$$;

REVOKE ALL ON FUNCTION public.get_student_published_rankings() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_student_published_rankings() TO authenticated;

ANALYZE;
