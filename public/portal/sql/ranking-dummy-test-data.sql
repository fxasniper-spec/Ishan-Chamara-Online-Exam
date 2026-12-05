-- ============================================================================
-- OPTIONAL DUMMY TEST DATA FOR RANKING SYSTEM (3 Institutes, 30 Students)
-- Run ONLY in a test/staging Supabase project (or delete the TEST-* rows after).
-- Creates:
--   - 30 students (TEST-STU-01 .. TEST-STU-30) across 3 institutes & 3 districts
--   - 2 MCQ papers (TEST-MCQ-1, TEST-MCQ-2) with 30+ results (including ties & retakes)
--   - 1 Published Ranking Group ("2028 A/L – Unit 1 Combined Ranking (Test)")
-- ============================================================================

DO $$
DECLARE
  v_year_id uuid;
  v_group_id uuid;
  v_i integer;
  v_sid text;
  v_inst text;
  v_dist text;
  v_name text;
  v_score1 integer;
  v_score2 integer;
  v_names text[] := ARRAY[
    'කවිඳු පෙරේරා', 'නෙත්මි සිල්වා', 'තාරුක ජයසිංහ', 'සඳුනි රත්නායක', 'දිල්ෂාන් ප්‍රනාන්දු',
    'මලිති විජේසිංහ', 'අශාන් බණ්ඩාර', 'හිරුණි ගුණවර්ධන', 'චමෝද් සේනානායක', 'ඉසුරි දිසානායක',
    'Kavindu Jayawardena', 'Nethmi Wickramasinghe', 'Tharindu Rajapaksa', 'Sithumi Fernando', 'Ravindu Perera',
    'Dinithi Karunaratne', 'Pasindu Bandara', 'Oshadi Herath', 'Shehan Gamage', 'Amaya Samarasinghe',
    'ලහිරු කුමාර', 'පූජනී හේරත්', 'දිනේෂ් මධුෂංක', 'ශෂිකලා රාජපක්ෂ', 'නිපුන් වික්‍රම',
    'Kasun Wijeratne', 'Malsha De Silva', 'Janith Liyanage', 'Harini Abeysekera', 'Chamath Ranasinghe'
  ];
  v_insts text[] := ARRAY['Susipwan Institute - Nugegoda', 'Rotary Hall - Kandy', 'Sipwin Academy - Kurunegala'];
  v_dists text[] := ARRAY['Colombo', 'Kandy', 'Kurunegala'];
BEGIN
  SELECT id INTO v_year_id FROM public.exam_years WHERE year = 2028 LIMIT 1;

  -- Insert 2 test MCQ papers
  INSERT INTO public.papers (id, title, subject, duration, pass_mark, status, target_batches)
  VALUES
    ('TEST-MCQ-1', 'Unit 01 – Business Environment (Sitting A)', 'Business Studies', 45, 50, 'Published', ARRAY['2028 A/L']),
    ('TEST-MCQ-2', 'Unit 01 – Business Environment (Sitting B)', 'Business Studies', 45, 50, 'Published', ARRAY['2028 A/L'])
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.questions (id, paper_id, position, text, options, marks)
  VALUES
    ('TEST-Q-1', 'TEST-MCQ-1', 0, 'Sample Q1', '["A","B","C","D"]'::jsonb, 100),
    ('TEST-Q-2', 'TEST-MCQ-2', 0, 'Sample Q2', '["A","B","C","D"]'::jsonb, 100)
  ON CONFLICT (id) DO NOTHING;

  -- Insert 30 dummy students across 3 institutes
  FOR v_i IN 1..30 LOOP
    v_sid := 'TEST-STU-' || lpad(v_i::text, 2, '0');
    v_inst := v_insts[((v_i - 1) % 3) + 1];
    v_dist := v_dists[((v_i - 1) % 3) + 1];
    v_name := v_names[v_i];

    INSERT INTO public.students (id, name, batch, exam_year_id, institute, district, status)
    VALUES (v_sid, v_name, '2028 A/L', v_year_id, v_inst, v_dist, 'Active')
    ON CONFLICT (id) DO UPDATE
      SET name = EXCLUDED.name, institute = EXCLUDED.institute, district = EXCLUDED.district;

    -- Intentionally create a tie at 96% and 88% to test ranking rules (1, 2, 2, 4)
    v_score1 := CASE
      WHEN v_i = 1 THEN 98
      WHEN v_i IN (2, 3) THEN 95
      WHEN v_i IN (4, 5) THEN 91
      ELSE GREATEST(42, 96 - (v_i * 2) + ((v_i % 4) * 3))
    END;

    INSERT INTO public.results (id, student_id, student_name, paper_id, paper_title, subject, score, total_marks, percentage, passed, time_taken_sec, submitted_at)
    VALUES (
      'TEST-RES-' || v_i || '-A',
      v_sid,
      v_name,
      'TEST-MCQ-1',
      'Unit 01 – Business Environment (Sitting A)',
      'Business Studies',
      v_score1,
      100,
      v_score1,
      v_score1 >= 50,
      900 + (v_i * 35),
      now() - ((30 - v_i) || ' hours')::interval
    )
    ON CONFLICT (id) DO NOTHING;

    -- Give first 6 students a second sitting / retake to test Best/First/Latest deduplication
    IF v_i <= 6 THEN
      v_score2 := GREATEST(50, v_score1 - 6);
      INSERT INTO public.results (id, student_id, student_name, paper_id, paper_title, subject, score, total_marks, percentage, passed, time_taken_sec, submitted_at)
      VALUES (
        'TEST-RES-' || v_i || '-B',
        v_sid,
        v_name,
        'TEST-MCQ-2',
        'Unit 01 – Business Environment (Sitting B)',
        'Business Studies',
        v_score2,
        100,
        v_score2,
        true,
        1100 + (v_i * 25),
        now() - ((15 - v_i) || ' hours')::interval
      )
      ON CONFLICT (id) DO NOTHING;
    END IF;
  END LOOP;

  -- Create a sample Ranking Group combining both sittings
  SELECT id INTO v_group_id FROM public.ranking_groups WHERE title = '2028 A/L – Unit 1 Combined Ranking (Test)' LIMIT 1;
  IF v_group_id IS NULL THEN
    INSERT INTO public.ranking_groups (
      title, description, exam_year_id, attempt_strategy, combine_mode,
      tie_breaker_time, is_open, is_published, top_n, show_marks, show_institute, display_date
    )
    VALUES (
      '2028 A/L – Unit 1 Combined Ranking (Test)',
      'Combined ranking across 3 institutes (Colombo, Kandy, Kurunegala)',
      v_year_id, 'best', 'best_sitting', true, true, true, NULL, true, true, to_char(now(), 'YYYY-MM-DD')
    )
    RETURNING id INTO v_group_id;

    INSERT INTO public.ranking_group_exams (group_id, exam_type, exam_id, exam_title, weight, position)
    VALUES
      (v_group_id, 'MCQ', 'TEST-MCQ-1', 'Unit 01 – Business Environment (Sitting A)', 50, 0),
      (v_group_id, 'MCQ', 'TEST-MCQ-2', 'Unit 01 – Business Environment (Sitting B)', 50, 1)
    ON CONFLICT (group_id, exam_type, exam_id) DO NOTHING;
  END IF;
END $$;

-- To clean up dummy test data later, run:
-- DELETE FROM public.ranking_groups WHERE title = '2028 A/L – Unit 1 Combined Ranking (Test)';
-- DELETE FROM public.results WHERE id LIKE 'TEST-RES-%';
-- DELETE FROM public.papers WHERE id LIKE 'TEST-MCQ-%';
-- DELETE FROM public.students WHERE id LIKE 'TEST-STU-%';
