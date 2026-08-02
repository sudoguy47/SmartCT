-- ==============================================================================
-- ENGLISH EXAMINATION SYSTEM - SUPABASE DATABASE SCHEMA & REALTIME SETUP
-- ==============================================================================
-- Instructions:
-- 1. Log in to your Supabase Dashboard: https://supabase.com
-- 2. Select your project and navigate to "SQL Editor" in the left sidebar.
-- 3. Click "New Query", paste this entire script, and click "Run".
-- ==============================================================================

-- 1. STUDENTS TABLE
CREATE TABLE IF NOT EXISTS public.students (
    id TEXT PRIMARY KEY,
    student_id TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    roll TEXT NOT NULL,
    course TEXT NOT NULL,
    has_taken_exam BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Index for fast lookup by student_id
CREATE INDEX IF NOT EXISTS idx_students_student_id ON public.students (student_id);

-- 2. QUESTIONS TABLE
CREATE TABLE IF NOT EXISTS public.questions (
    id TEXT PRIMARY KEY,
    type TEXT NOT NULL CHECK (type IN ('mcq', 'fill_in_blank')),
    question TEXT NOT NULL,
    option_a TEXT,
    option_b TEXT,
    option_c TEXT,
    option_d TEXT,
    correct_answer TEXT,
    accepted_answers JSONB,
    marks NUMERIC NOT NULL DEFAULT 0.5,
    topic TEXT NOT NULL DEFAULT 'General English',
    explanation TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Migration query if questions table was created previously with integer marks:
ALTER TABLE public.questions ALTER COLUMN marks TYPE NUMERIC USING marks::numeric;

-- 3. EXAM RESULTS TABLE
CREATE TABLE IF NOT EXISTS public.exam_results (
    id TEXT PRIMARY KEY,
    student_id TEXT NOT NULL,
    student_name TEXT NOT NULL,
    roll TEXT NOT NULL,
    course TEXT NOT NULL,
    score NUMERIC NOT NULL,
    total_possible_score NUMERIC NOT NULL,
    total_questions INTEGER NOT NULL,
    correct_count INTEGER NOT NULL,
    wrong_count INTEGER NOT NULL,
    submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    answers JSONB NOT NULL DEFAULT '[]'::jsonb,
    questions JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Index for fast result lookups by student_id
CREATE INDEX IF NOT EXISTS idx_results_student_id ON public.exam_results (student_id);

-- 4. ACTIVE EXAM SESSIONS TABLE (For Realtime Anti-Cheating Monitoring & Individual Timers)
CREATE TABLE IF NOT EXISTS public.active_exam_sessions (
    student_id TEXT PRIMARY KEY,
    student_name TEXT NOT NULL,
    roll TEXT NOT NULL,
    course TEXT NOT NULL,
    started_at TIMESTAMPTZ NOT NULL,
    last_active TIMESTAMPTZ NOT NULL,
    violations_count INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'warning', 'terminated', 'completed')),
    logs JSONB NOT NULL DEFAULT '[]'::jsonb,
    terminated_by_admin BOOLEAN DEFAULT FALSE,
    duration_minutes INTEGER NOT NULL DEFAULT 15,
    extra_minutes INTEGER NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Ensure columns & constraints are updated if table was created previously
ALTER TABLE public.active_exam_sessions ADD COLUMN IF NOT EXISTS duration_minutes INTEGER NOT NULL DEFAULT 15;
ALTER TABLE public.active_exam_sessions ADD COLUMN IF NOT EXISTS extra_minutes INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.active_exam_sessions DROP CONSTRAINT IF EXISTS active_exam_sessions_status_check;

-- 5. SYSTEM SETTINGS TABLE (Global Exam Permission & Settings)
CREATE TABLE IF NOT EXISTS public.system_settings (
    key TEXT PRIMARY KEY,
    value JSONB NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Seed Default Settings
INSERT INTO public.system_settings (key, value)
VALUES 
    ('exam_status', '"open"'::jsonb),
    ('exam_duration', '15'::jsonb)
ON CONFLICT (key) DO NOTHING;

-- Enable REPLICA IDENTITY FULL so DELETE events contain complete row data in Realtime payloads
ALTER TABLE public.students REPLICA IDENTITY FULL;
ALTER TABLE public.questions REPLICA IDENTITY FULL;
ALTER TABLE public.exam_results REPLICA IDENTITY FULL;
ALTER TABLE public.active_exam_sessions REPLICA IDENTITY FULL;

-- ==============================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- Enabling public anonymous access for seamless client-side database testing
-- ==============================================================================

ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.active_exam_sessions ENABLE ROW LEVEL SECURITY;

-- Create permissive policies for anonymous access during testing
CREATE POLICY "Allow anon select students" ON public.students FOR SELECT USING (true);
CREATE POLICY "Allow anon insert students" ON public.students FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow anon update students" ON public.students FOR UPDATE USING (true);
CREATE POLICY "Allow anon delete students" ON public.students FOR DELETE USING (true);

CREATE POLICY "Allow anon select questions" ON public.questions FOR SELECT USING (true);
CREATE POLICY "Allow anon insert questions" ON public.questions FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow anon update questions" ON public.questions FOR UPDATE USING (true);
CREATE POLICY "Allow anon delete questions" ON public.questions FOR DELETE USING (true);

CREATE POLICY "Allow anon select exam_results" ON public.exam_results FOR SELECT USING (true);
CREATE POLICY "Allow anon insert exam_results" ON public.exam_results FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow anon update exam_results" ON public.exam_results FOR UPDATE USING (true);
CREATE POLICY "Allow anon delete exam_results" ON public.exam_results FOR DELETE USING (true);

CREATE POLICY "Allow anon select active_exam_sessions" ON public.active_exam_sessions FOR SELECT USING (true);
CREATE POLICY "Allow anon insert active_exam_sessions" ON public.active_exam_sessions FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow anon update active_exam_sessions" ON public.active_exam_sessions FOR UPDATE USING (true);
CREATE POLICY "Allow anon delete active_exam_sessions" ON public.active_exam_sessions FOR DELETE USING (true);

ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow anon select system_settings" ON public.system_settings FOR SELECT USING (true);
CREATE POLICY "Allow anon insert system_settings" ON public.system_settings FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow anon update system_settings" ON public.system_settings FOR UPDATE USING (true);
CREATE POLICY "Allow anon delete system_settings" ON public.system_settings FOR DELETE USING (true);

-- ==============================================================================
-- ENABLE SUPABASE REALTIME REPLICATION
-- This allows real-time anti-cheat alerts & score sync across admin and student dashboards
-- ==============================================================================

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables 
        WHERE pubname = 'supabase_realtime' AND tablename = 'active_exam_sessions'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.active_exam_sessions;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables 
        WHERE pubname = 'supabase_realtime' AND tablename = 'exam_results'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.exam_results;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables 
        WHERE pubname = 'supabase_realtime' AND tablename = 'students'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.students;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables 
        WHERE pubname = 'supabase_realtime' AND tablename = 'questions'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.questions;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables 
        WHERE pubname = 'supabase_realtime' AND tablename = 'system_settings'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.system_settings;
    END IF;
END $$;
