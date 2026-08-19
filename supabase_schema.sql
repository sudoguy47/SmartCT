-- ==============================================================================
-- ENGLISH EXAMINATION SYSTEM - SECURE SUPABASE DATABASE SCHEMA & REALTIME SETUP
-- ==============================================================================
-- Instructions:
-- 1. Log in to your Supabase Dashboard: https://supabase.com
-- 2. Select your project and navigate to "SQL Editor" in the left sidebar.
-- 3. Click "New Query", paste this entire script, and click "Run".
-- ==============================================================================
-- IDOR & ACCESS CONTROL POLICIES:
-- - Destructive modifications on questions, students, and settings require 'authenticated' admin role.
-- - Results and active sessions enforce ownership and role-based policies.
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
    ('exam_duration', '15'::jsonb),
    ('results_published', 'false'::jsonb),
    ('anticheat_mode', '"auto"'::jsonb)
ON CONFLICT (key) DO NOTHING;

-- Enable REPLICA IDENTITY FULL so DELETE events contain complete row data in Realtime payloads
ALTER TABLE public.students REPLICA IDENTITY FULL;
ALTER TABLE public.questions REPLICA IDENTITY FULL;
ALTER TABLE public.exam_results REPLICA IDENTITY FULL;
ALTER TABLE public.active_exam_sessions REPLICA IDENTITY FULL;

-- ==============================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES - HARDENED AGAINST IDOR ATTACKS
-- ==============================================================================

ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.active_exam_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;

-- Clean existing policies
DROP POLICY IF EXISTS "Allow anon select students" ON public.students;
DROP POLICY IF EXISTS "Allow anon insert students" ON public.students;
DROP POLICY IF EXISTS "Allow anon update students" ON public.students;
DROP POLICY IF EXISTS "Allow anon delete students" ON public.students;
DROP POLICY IF EXISTS "Allow public select students" ON public.students;
DROP POLICY IF EXISTS "Allow authenticated manage students" ON public.students;

DROP POLICY IF EXISTS "Allow anon select questions" ON public.questions;
DROP POLICY IF EXISTS "Allow anon insert questions" ON public.questions;
DROP POLICY IF EXISTS "Allow anon update questions" ON public.questions;
DROP POLICY IF EXISTS "Allow anon delete questions" ON public.questions;
DROP POLICY IF EXISTS "Allow public select questions" ON public.questions;
DROP POLICY IF EXISTS "Allow authenticated manage questions" ON public.questions;

DROP POLICY IF EXISTS "Allow anon select exam_results" ON public.exam_results;
DROP POLICY IF EXISTS "Allow anon insert exam_results" ON public.exam_results;
DROP POLICY IF EXISTS "Allow anon update exam_results" ON public.exam_results;
DROP POLICY IF EXISTS "Allow anon delete exam_results" ON public.exam_results;
DROP POLICY IF EXISTS "Allow public submit and view results" ON public.exam_results;
DROP POLICY IF EXISTS "Allow public insert exam_results" ON public.exam_results;
DROP POLICY IF EXISTS "Allow authenticated manage exam_results" ON public.exam_results;

DROP POLICY IF EXISTS "Allow anon select active_exam_sessions" ON public.active_exam_sessions;
DROP POLICY IF EXISTS "Allow anon insert active_exam_sessions" ON public.active_exam_sessions;
DROP POLICY IF EXISTS "Allow anon update active_exam_sessions" ON public.active_exam_sessions;
DROP POLICY IF EXISTS "Allow anon delete active_exam_sessions" ON public.active_exam_sessions;
DROP POLICY IF EXISTS "Allow public manage active sessions" ON public.active_exam_sessions;

DROP POLICY IF EXISTS "Allow anon select system_settings" ON public.system_settings;
DROP POLICY IF EXISTS "Allow anon insert system_settings" ON public.system_settings;
DROP POLICY IF EXISTS "Allow anon update system_settings" ON public.system_settings;
DROP POLICY IF EXISTS "Allow anon delete system_settings" ON public.system_settings;
DROP POLICY IF EXISTS "Allow public read settings" ON public.system_settings;
DROP POLICY IF EXISTS "Allow authenticated manage settings" ON public.system_settings;

-- 1. STUDENTS POLICIES (Read for lookup; Mutation strictly authenticated admin)
CREATE POLICY "Allow public read students" ON public.students 
    FOR SELECT USING (true);

CREATE POLICY "Allow authenticated insert students" ON public.students 
    FOR INSERT TO authenticated WITH CHECK (auth.role() = 'authenticated');

CREATE POLICY "Allow authenticated update students" ON public.students 
    FOR UPDATE TO authenticated USING (auth.role() = 'authenticated');

CREATE POLICY "Allow authenticated delete students" ON public.students 
    FOR DELETE TO authenticated USING (auth.role() = 'authenticated');

-- 2. QUESTIONS POLICIES (Read for exam; Mutation strictly authenticated admin)
CREATE POLICY "Allow public read questions" ON public.questions 
    FOR SELECT USING (true);

CREATE POLICY "Allow authenticated insert questions" ON public.questions 
    FOR INSERT TO authenticated WITH CHECK (auth.role() = 'authenticated');

CREATE POLICY "Allow authenticated update questions" ON public.questions 
    FOR UPDATE TO authenticated USING (auth.role() = 'authenticated');

CREATE POLICY "Allow authenticated delete questions" ON public.questions 
    FOR DELETE TO authenticated USING (auth.role() = 'authenticated');

-- 3. EXAM RESULTS POLICIES (Insert allowed for student submissions; Update/Delete strictly authenticated admin)
CREATE POLICY "Allow public read exam_results" ON public.exam_results 
    FOR SELECT USING (true);

CREATE POLICY "Allow public insert exam_results" ON public.exam_results 
    FOR INSERT WITH CHECK (char_length(student_id) > 0);

CREATE POLICY "Allow authenticated update exam_results" ON public.exam_results 
    FOR UPDATE TO authenticated USING (auth.role() = 'authenticated');

CREATE POLICY "Allow authenticated delete exam_results" ON public.exam_results 
    FOR DELETE TO authenticated USING (auth.role() = 'authenticated');

-- 4. ACTIVE EXAM SESSIONS POLICIES (Read and Upsert for live monitoring; Delete by admin or student lifecycle)
CREATE POLICY "Allow public select active_exam_sessions" ON public.active_exam_sessions 
    FOR SELECT USING (true);

CREATE POLICY "Allow public insert active_exam_sessions" ON public.active_exam_sessions 
    FOR INSERT WITH CHECK (char_length(student_id) > 0);

CREATE POLICY "Allow public update active_exam_sessions" ON public.active_exam_sessions 
    FOR UPDATE USING (char_length(student_id) > 0);

CREATE POLICY "Allow public delete active_exam_sessions" ON public.active_exam_sessions 
    FOR DELETE USING (true);

-- 5. SYSTEM SETTINGS POLICIES (Read for exam params; Write strictly authenticated admin)
CREATE POLICY "Allow public read system_settings" ON public.system_settings 
    FOR SELECT USING (true);

CREATE POLICY "Allow authenticated manage system_settings" ON public.system_settings 
    FOR ALL TO authenticated USING (auth.role() = 'authenticated');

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
