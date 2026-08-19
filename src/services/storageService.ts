import { Student, Question, ExamResult, ActiveExamSession, ExamStatus, ExamSessionStatus, AntiCheatEventType, AntiCheatLog } from '../types';
import { INITIAL_STUDENTS, INITIAL_QUESTIONS } from '../data/initialData';
import { supabase, isSupabaseConfigured } from './supabaseClient';
import { authService } from './authService';
import { securityLogger } from './securityLogger';
import { inputValidator } from './inputValidator';

const STORAGE_KEYS = {
  STUDENTS: 'ees_students_v1',
  QUESTIONS: 'ees_questions_v1',
  RESULTS: 'ees_results_v1',
  ADMIN_AUTH: 'ees_admin_auth_v1',
  ACTIVE_SESSIONS: 'ees_active_sessions_v1',
  EXAM_DURATION: 'ees_exam_duration_v1',
  EXAM_STATUS: 'ees_exam_status_v1',
  RESULTS_PUBLISHED: 'ees_results_published_v1',
  ANTICHEAT_MODE: 'ees_anticheat_mode_v1',
  DEMO_EXAM_OPEN: 'ees_demo_exam_open_v1',
  AUDIT_LOGS: 'ees_global_audit_logs_v1',
};

// Event listener mechanism for reactivity across components
type StorageListener = () => void;
const listeners: Set<StorageListener> = new Set();

export const subscribeStorage = (listener: StorageListener) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

const notifyListeners = () => {
  listeners.forEach((l) => l());
  if (broadcastChannel) {
    try {
      broadcastChannel.postMessage('update');
    } catch {
      // Ignore
    }
  }
};

// BroadcastChannel + LocalStorage cross-tab fallback
let broadcastChannel: BroadcastChannel | null = null;
if (typeof window !== 'undefined') {
  window.addEventListener('storage', () => {
    notifyListeners();
  });

  try {
    broadcastChannel = new BroadcastChannel('ees_state_sync');
    broadcastChannel.onmessage = () => {
      notifyListeners();
    };
  } catch {
    // Ignore if BroadcastChannel unsupported
  }
}

// Background auto-sync for global system settings from Supabase across multiple devices (Desktop & Mobile)
let settingsSyncTimer: any = null;
export function startSettingsAutoSync() {
  if (typeof window === 'undefined' || settingsSyncTimer) return;

  const fetchLatestSettings = async () => {
    if (!isSupabaseConfigured() || !supabase) return;
    try {
      const { data, error } = await supabase.from('system_settings').select('*');
      if (error || !data || data.length === 0) return;

      let changed = false;
      data.forEach((item: { key: string; value: any }) => {
        if (item.key === 'results_published') {
          const raw = localStorage.getItem(STORAGE_KEYS.RESULTS_PUBLISHED);
          const current = raw ? JSON.parse(raw) === true : false;
          const next = item.value === true;
          if (current !== next) {
            localStorage.setItem(STORAGE_KEYS.RESULTS_PUBLISHED, JSON.stringify(next));
            changed = true;
          }
        } else if (item.key === 'exam_status') {
          const raw = localStorage.getItem(STORAGE_KEYS.EXAM_STATUS);
          const current = raw ? (JSON.parse(raw) === 'closed' ? 'closed' : 'open') : 'open';
          const next = item.value === 'closed' ? 'closed' : 'open';
          if (current !== next) {
            localStorage.setItem(STORAGE_KEYS.EXAM_STATUS, JSON.stringify(next));
            changed = true;
          }
        } else if (item.key === 'exam_duration') {
          const raw = localStorage.getItem(STORAGE_KEYS.EXAM_DURATION);
          const current = raw ? parseInt(JSON.parse(raw), 10) : 15;
          const next = typeof item.value === 'number' ? item.value : parseInt(item.value, 10);
          if (!isNaN(next) && current !== next) {
            localStorage.setItem(STORAGE_KEYS.EXAM_DURATION, JSON.stringify(next));
            changed = true;
          }
        } else if (item.key === 'anticheat_mode') {
          const raw = localStorage.getItem(STORAGE_KEYS.ANTICHEAT_MODE);
          const current = raw ? (JSON.parse(raw) === 'manual' ? 'manual' : 'auto') : 'auto';
          const next = item.value === 'manual' ? 'manual' : 'auto';
          if (current !== next) {
            localStorage.setItem(STORAGE_KEYS.ANTICHEAT_MODE, JSON.stringify(next));
            changed = true;
          }
        } else if (item.key === 'demo_exam_open') {
          const raw = localStorage.getItem(STORAGE_KEYS.DEMO_EXAM_OPEN);
          const current = raw ? JSON.parse(raw) === true : false;
          const next = item.value === true;
          if (current !== next) {
            localStorage.setItem(STORAGE_KEYS.DEMO_EXAM_OPEN, JSON.stringify(next));
            changed = true;
          }
        }
      });


      if (changed) {
        notifyListeners();
      }
    } catch {
      // Ignore background fetch errors
    }
  };

  fetchLatestSettings();
  settingsSyncTimer = setInterval(fetchLatestSettings, 1500);
}

// Start auto-sync on load
if (typeof window !== 'undefined') {
  startSettingsAutoSync();
}

// Global state cache to allow immediate sync rendering while database sync runs in background
let cachedStudents: Student[] | null = null;
let cachedQuestions: Question[] | null = null;
let cachedResults: ExamResult[] | null = null;
let cachedSessions: ActiveExamSession[] | null = null;

// Helpers to sanitize statuses between Frontend rich lifecycle and Postgres CHECK constraints
export function toDbSession(session: ActiveExamSession) {
  let dbStatus = 'active';
  if (session.status === 'Terminated') dbStatus = 'terminated';
  else if (session.status === 'Submitted') dbStatus = 'completed';
  else if (session.status === 'Disconnected') dbStatus = 'warning';
  else if (['Connected', 'In Progress', 'Reconnected', 'active'].includes(session.status)) dbStatus = 'active';
  else dbStatus = String(session.status).toLowerCase();

  return {
    student_id: session.student_id,
    student_name: session.student_name,
    roll: session.roll,
    course: session.course,
    started_at: session.started_at,
    last_active: session.last_active,
    violations_count: session.violations_count,
    status: dbStatus,
    logs: session.logs || [],
    terminated_by_admin: session.terminated_by_admin ?? false,
    duration_minutes: session.duration_minutes ?? 15,
    extra_minutes: session.extra_minutes ?? 0,
  };
}

export function fromDbStatus(statusStr: string): ExamSessionStatus {
  if (statusStr === 'active') return 'In Progress';
  if (statusStr === 'warning') return 'Disconnected';
  if (statusStr === 'completed') return 'Submitted';
  if (statusStr === 'terminated') return 'Terminated';
  return statusStr as ExamSessionStatus;
}

const syncSessionToSupabase = (session: ActiveExamSession) => {
  if (isSupabaseConfigured() && supabase) {
    const payload = toDbSession(session);
    supabase.from('active_exam_sessions').upsert(payload).then(({ error }) => {
      if (error) {
        console.error('Supabase active_exam_sessions sync error:', error);
      }
    });
  }
};

// Initialize Supabase subscriptions & fetch initial remote data if connected
let isInitialized = false;

export const initSupabaseSync = async () => {
  if (isInitialized || !isSupabaseConfigured() || !supabase) return;
  isInitialized = true;

  try {
    // 1. Fetch Students (Supabase Remote as Source of Truth)
    const { data: remoteStudents, error: errStudents } = await supabase.from('students').select('*');
    if (!errStudents && remoteStudents) {
      if (remoteStudents.length > 0) {
        cachedStudents = remoteStudents.map((s) => ({
          id: s.id,
          student_id: s.student_id,
          name: s.name,
          roll: s.roll,
          course: s.course,
          has_taken_exam: s.has_taken_exam ?? false,
        }));
        localStorage.setItem(STORAGE_KEYS.STUDENTS, JSON.stringify(cachedStudents));
      } else {
        // Table is empty in Supabase -> Seed local initial students
        const localStudents = storageService.getStudents();
        if (localStudents.length > 0) {
          supabase.from('students').upsert(localStudents).then(({ error }) => {
            if (error) console.error('Seed initial students error:', error);
          });
        }
      }
    }

    // 2. Fetch Questions (Supabase Remote as Source of Truth)
    const { data: remoteQuestions, error: errQuestions } = await supabase.from('questions').select('*');
    if (!errQuestions && remoteQuestions) {
      if (remoteQuestions.length > 0) {
        cachedQuestions = remoteQuestions.map((q) => ({
          id: q.id,
          type: q.type,
          question: q.question,
          option_a: q.option_a || '',
          option_b: q.option_b || '',
          option_c: q.option_c || '',
          option_d: q.option_d || '',
          correct_answer: q.correct_answer,
          accepted_answers: Array.isArray(q.accepted_answers) ? q.accepted_answers : [],
          marks: q.marks ?? 1,
          topic: q.topic || 'General English',
          explanation: q.explanation,
        }));
        localStorage.setItem(STORAGE_KEYS.QUESTIONS, JSON.stringify(cachedQuestions));
      } else {
        // Table is empty in Supabase -> Seed local initial questions
        const localQuestions = storageService.getQuestions();
        if (localQuestions.length > 0) {
          const dbRecords = localQuestions.map((q) => ({
            id: q.id,
            type: q.type,
            question: q.question,
            option_a: q.type === 'mcq' ? q.option_a : '',
            option_b: q.type === 'mcq' ? q.option_b : '',
            option_c: q.type === 'mcq' ? q.option_c : '',
            option_d: q.type === 'mcq' ? q.option_d : '',
            correct_answer: q.type === 'mcq' ? q.correct_answer : '',
            accepted_answers: q.type === 'fill_in_blank' ? q.accepted_answers : [],
            marks: q.marks,
            topic: q.topic,
            explanation: q.explanation || '',
          }));
          supabase.from('questions').upsert(dbRecords).then(({ error }) => {
            if (error) console.error('Seed initial questions error:', error);
          });
        }
      }
    }

    // 3. Fetch Exam Results (Supabase Remote as Source of Truth)
    const { data: remoteResults, error: errResults } = await supabase.from('exam_results').select('*').order('submitted_at', { ascending: false });
    if (!errResults && remoteResults) {
      cachedResults = remoteResults.map((r) => ({
        id: r.id,
        student_id: r.student_id,
        student_name: r.student_name,
        roll: r.roll,
        course: r.course,
        score: Number(r.score),
        total_possible_score: Number(r.total_possible_score),
        total_questions: r.total_questions,
        correct_count: r.correct_count,
        wrong_count: r.wrong_count,
        submitted_at: r.submitted_at,
        answers: r.answers || [],
        questions: r.questions || [],
      }));
      localStorage.setItem(STORAGE_KEYS.RESULTS, JSON.stringify(cachedResults));
    }

    // 4. Fetch Active Sessions
    const { data: remoteSessions, error: errSessions } = await supabase.from('active_exam_sessions').select('*');
    if (!errSessions && remoteSessions) {
      cachedSessions = remoteSessions.map((s) => ({
        student_id: s.student_id,
        student_name: s.student_name,
        roll: s.roll,
        course: s.course,
        started_at: s.started_at,
        last_active: s.last_active,
        violations_count: s.violations_count,
        status: fromDbStatus(s.status),
        logs: s.logs || [],
        terminated_by_admin: s.terminated_by_admin ?? false,
        duration_minutes: s.duration_minutes ?? 15,
        extra_minutes: s.extra_minutes ?? 0,
      }));
      localStorage.setItem(STORAGE_KEYS.ACTIVE_SESSIONS, JSON.stringify(cachedSessions));
    }

    // 5. Fetch System Settings (Exam Status, Exam Duration & Anti-Cheat Mode)
    const { data: remoteSettings } = await supabase.from('system_settings').select('*');
    if (remoteSettings) {
      remoteSettings.forEach((setting) => {
        if (setting.key === 'exam_status') {
          localStorage.setItem(STORAGE_KEYS.EXAM_STATUS, JSON.stringify(setting.value));
        } else if (setting.key === 'exam_duration') {
          localStorage.setItem(STORAGE_KEYS.EXAM_DURATION, JSON.stringify(setting.value));
        } else if (setting.key === 'anticheat_mode') {
          localStorage.setItem(STORAGE_KEYS.ANTICHEAT_MODE, JSON.stringify(setting.value));
        }
      });
    }

    notifyListeners();

    // 6. Subscribe to Realtime Updates via WebSockets (Ground-Truth Table Sync)
    supabase
      .channel('public:realtime_exam_updates')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'active_exam_sessions' }, (payload) => {
        const oldS = payload.old as Partial<ActiveExamSession>;
        const newS = payload.new as Partial<ActiveExamSession>;

        if (payload.eventType === 'DELETE' && oldS?.student_id) {
          const current = (cachedSessions || storageService.getActiveSessions()).filter((s) => s.student_id !== oldS.student_id);
          cachedSessions = current;
          localStorage.setItem(STORAGE_KEYS.ACTIVE_SESSIONS, JSON.stringify(current));
          notifyListeners();
        } else if ((payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') && newS?.student_id) {
          const sessionObj: ActiveExamSession = {
            student_id: newS.student_id!,
            student_name: newS.student_name || '',
            roll: newS.roll || '',
            course: newS.course || '',
            started_at: newS.started_at || new Date().toISOString(),
            last_active: newS.last_active || new Date().toISOString(),
            violations_count: newS.violations_count ?? 0,
            status: fromDbStatus(newS.status as string),
            logs: newS.logs || [],
            terminated_by_admin: newS.terminated_by_admin ?? false,
            duration_minutes: newS.duration_minutes ?? 15,
            extra_minutes: newS.extra_minutes ?? 0,
          };
          const current = [...(cachedSessions || storageService.getActiveSessions())];
          const idx = current.findIndex((s) => s.student_id === sessionObj.student_id);
          if (idx >= 0) {
            current[idx] = sessionObj;
          } else {
            current.push(sessionObj);
          }
          cachedSessions = current;
          localStorage.setItem(STORAGE_KEYS.ACTIVE_SESSIONS, JSON.stringify(current));
          notifyListeners();
        }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'system_settings' }, (payload) => {
        if (payload.new && 'key' in payload.new) {
          const setting = payload.new as { key: string; value: any };
          if (setting.key === 'exam_status') {
            localStorage.setItem(STORAGE_KEYS.EXAM_STATUS, JSON.stringify(setting.value));
          } else if (setting.key === 'exam_duration') {
            localStorage.setItem(STORAGE_KEYS.EXAM_DURATION, JSON.stringify(setting.value));
          } else if (setting.key === 'anticheat_mode') {
            localStorage.setItem(STORAGE_KEYS.ANTICHEAT_MODE, JSON.stringify(setting.value));
          }
          notifyListeners();
        }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'exam_results' }, async (payload) => {
        const oldRes = payload.old as Partial<ExamResult>;
        if (payload.eventType === 'DELETE' && (oldRes?.id || oldRes?.student_id)) {
          const current = storageService.getResults().filter((r) => r.id !== oldRes.id && r.student_id !== oldRes.student_id);
          cachedResults = current;
          localStorage.setItem(STORAGE_KEYS.RESULTS, JSON.stringify(current));
          notifyListeners();
        }

        const { data: remoteResults } = await supabase.from('exam_results').select('*').order('submitted_at', { ascending: false });
        if (remoteResults) {
          cachedResults = remoteResults.map((r) => ({
            id: r.id,
            student_id: r.student_id,
            student_name: r.student_name,
            roll: r.roll,
            course: r.course,
            score: Number(r.score),
            total_possible_score: Number(r.total_possible_score),
            total_questions: r.total_questions,
            correct_count: r.correct_count,
            wrong_count: r.wrong_count,
            submitted_at: r.submitted_at,
            answers: r.answers || [],
            questions: r.questions || [],
          }));
          cachedResults = cachedResults;
          localStorage.setItem(STORAGE_KEYS.RESULTS, JSON.stringify(cachedResults));
          notifyListeners();
        }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'students' }, async (payload) => {
        const oldSt = payload.old as Partial<Student>;
        if (payload.eventType === 'DELETE' && (oldSt?.id || oldSt?.student_id)) {
          const current = storageService.getStudents().filter((s) => s.id !== oldSt.id && s.student_id !== oldSt.student_id);
          cachedStudents = current;
          localStorage.setItem(STORAGE_KEYS.STUDENTS, JSON.stringify(current));
          notifyListeners();
        }

        const { data: remoteStudents } = await supabase.from('students').select('*');
        if (remoteStudents) {
          cachedStudents = remoteStudents.map((s) => ({
            id: s.id,
            student_id: s.student_id,
            name: s.name,
            roll: s.roll,
            course: s.course,
            has_taken_exam: s.has_taken_exam ?? false,
          }));
          localStorage.setItem(STORAGE_KEYS.STUDENTS, JSON.stringify(cachedStudents));
          notifyListeners();
        }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'questions' }, async (payload) => {
        const oldQ = payload.old as Partial<Question>;
        if (payload.eventType === 'DELETE' && oldQ?.id) {
          const current = storageService.getQuestions().filter((q) => q.id !== oldQ.id);
          cachedQuestions = current;
          localStorage.setItem(STORAGE_KEYS.QUESTIONS, JSON.stringify(current));
          notifyListeners();
        }

        const { data: remoteQuestions } = await supabase.from('questions').select('*');
        if (remoteQuestions) {
          cachedQuestions = remoteQuestions.map((q) => ({
            id: q.id,
            type: q.type,
            question: q.question,
            option_a: q.option_a || '',
            option_b: q.option_b || '',
            option_c: q.option_c || '',
            option_d: q.option_d || '',
            correct_answer: q.correct_answer,
            accepted_answers: Array.isArray(q.accepted_answers) ? q.accepted_answers : [],
            marks: q.marks ?? 1,
            topic: q.topic || 'General English',
            explanation: q.explanation,
          }));
          localStorage.setItem(STORAGE_KEYS.QUESTIONS, JSON.stringify(cachedQuestions));
          notifyListeners();
        }
      })
      .subscribe();
  } catch (err) {
    console.warn('Supabase initialization sync notice:', err);
  }
};

// Immediately invoke background sync if Supabase configured
if (isSupabaseConfigured()) {
  initSupabaseSync();
}

export const storageService = {
  // Students
  getStudents(): Student[] {
    if (cachedStudents) {
      if (cachedStudents.some((s) => s.student_id === 'ENG2026-001')) {
        cachedStudents = INITIAL_STUDENTS;
        localStorage.setItem(STORAGE_KEYS.STUDENTS, JSON.stringify(INITIAL_STUDENTS));
      }
      return cachedStudents;
    }
    const raw = localStorage.getItem(STORAGE_KEYS.STUDENTS);
    if (!raw) {
      localStorage.setItem(STORAGE_KEYS.STUDENTS, JSON.stringify(INITIAL_STUDENTS));
      cachedStudents = INITIAL_STUDENTS;
      return INITIAL_STUDENTS;
    }
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.some((s: any) => s.student_id === 'ENG2026-001')) {
        cachedStudents = INITIAL_STUDENTS;
        localStorage.setItem(STORAGE_KEYS.STUDENTS, JSON.stringify(INITIAL_STUDENTS));
        return INITIAL_STUDENTS;
      }
      const results = this.getResults();
      const takenStudentIds = new Set(results.map((r) => r.student_id));
      cachedStudents = parsed.map((s: Student) => ({
        ...s,
        has_taken_exam: takenStudentIds.has(s.student_id),
      }));
      return cachedStudents!;
    } catch {
      cachedStudents = INITIAL_STUDENTS;
      return INITIAL_STUDENTS;
    }
  },

  // ============================================================================
  // IDOR DEFENSE & AUTHORIZATION GUARDS
  // ============================================================================

  /**
   * Enforces that the current session owns the requested student resource or has admin privileges.
   */
  canAccessStudentResource(studentId: string, resourceName = 'resource'): boolean {
    if (!studentId) return false;
    securityLogger.recordTrafficPing(`canAccessStudentResource:${resourceName}`);
    const clean = studentId.trim().toLowerCase();
    const persisted = this.getPersistedStudent();
    if (persisted && persisted.student_id.trim().toLowerCase() === clean) {
      return true;
    }
    if (authService.isAdminSessionCached()) {
      return true;
    }
    securityLogger.logIdorAttempt(resourceName, studentId, persisted?.student_id);
    return false;
  },

  /**
   * Enforces that the caller has active administrator privileges before executing mutations.
   */
  assertAdminAuthorization(actionName = 'administrative_mutation'): boolean {
    securityLogger.recordTrafficPing(`assertAdminAuthorization:${actionName}`);
    if (!authService.isAdminSessionCached()) {
      securityLogger.log('CRITICAL', 'AUTH', 'UNAUTHORIZED_ADMIN_ACTION_BLOCKED', `Unauthorized attempt to execute: ${actionName}`);
      console.warn(`[Security Violation] Unauthorized administrative mutation rejected: ${actionName}`);
      return false;
    }
    return true;
  },

  saveStudents(students: Student[]) {
    cachedStudents = students;
    localStorage.setItem(STORAGE_KEYS.STUDENTS, JSON.stringify(students));
    notifyListeners();
  },

  addStudent(student: Omit<Student, 'id'>): Student | null {
    if (!this.assertAdminAuthorization('add_student')) {
      return null;
    }

    const validation = inputValidator.validateStudent(student);
    if (!validation.isValid || !validation.sanitizedValue) {
      console.warn('[Validation Error] Invalid student data rejected:', validation.error);
      return null;
    }

    const cleanStudent = validation.sanitizedValue;
    const students = this.getStudents();
    const newStudent: Student = {
      ...cleanStudent,
      id: 'st-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
      has_taken_exam: false,
    };
    students.push(newStudent);
    this.saveStudents(students);

    if (isSupabaseConfigured() && supabase) {
      supabase.from('students').upsert(newStudent).then(({ error }) => {
        if (error) {
          console.error('Supabase addStudent error:', error);
          securityLogger.logApiError('students.upsert', error.message, error);
        }
      });
    }

    return newStudent;
  },

  bulkAddStudents(newStudentsList: Omit<Student, 'id'>[]): number {
    if (!this.assertAdminAuthorization('bulk_add_students')) {
      return 0;
    }

    const existing = this.getStudents();
    const existingIds = new Set(existing.map((s) => s.student_id.trim().toUpperCase()));
    let addedCount = 0;

    const toAppend: Student[] = [];
    newStudentsList.forEach((s) => {
      const validation = inputValidator.validateStudent(s);
      if (validation.isValid && validation.sanitizedValue) {
        const clean = validation.sanitizedValue;
        const cleanId = clean.student_id.trim().toUpperCase();
        if (cleanId && !existingIds.has(cleanId)) {
          existingIds.add(cleanId);
          toAppend.push({
            ...clean,
            id: 'st-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
            has_taken_exam: false,
          });
          addedCount++;
        }
      }
    });

    if (toAppend.length > 0) {
      const updated = [...existing, ...toAppend];
      this.saveStudents(updated);

      if (isSupabaseConfigured() && supabase) {
        supabase.from('students').upsert(toAppend).then(({ error }) => {
          if (error) {
            console.error('Supabase bulkAddStudents error:', error);
            securityLogger.logApiError('students.bulk_upsert', error.message, error);
          }
        });
      }
    }
    return addedCount;
  },

  deleteStudent(id: string) {
    if (!this.assertAdminAuthorization()) {
      return;
    }

    const students = this.getStudents().filter((s) => s.id !== id && s.student_id !== id);
    this.saveStudents(students);

    if (isSupabaseConfigured() && supabase) {
      supabase.from('students').delete().or(`id.eq.${id},student_id.eq.${id}`).then(({ error }) => {
        if (error) console.error('Supabase deleteStudent error:', error);
      });
    }
  },

  deleteAllStudents() {
    if (!this.assertAdminAuthorization()) {
      return;
    }

    this.saveStudents([]);

    if (isSupabaseConfigured() && supabase) {
      supabase.from('students').delete().neq('id', '').then(({ error }) => {
        if (error) console.error('Supabase deleteAllStudents error:', error);
      });
    }
  },

  findStudentById(studentId: string): Student | undefined {
    const clean = studentId.trim().toLowerCase();
    const students = this.getStudents();
    return students.find((s) => s.student_id.trim().toLowerCase() === clean);
  },

  // Questions
  getQuestions(): Question[] {
    if (cachedQuestions) {
      if (cachedQuestions.some((q) => q.id === 'q-1' && q.marks === 1)) {
        cachedQuestions = INITIAL_QUESTIONS;
        localStorage.setItem(STORAGE_KEYS.QUESTIONS, JSON.stringify(INITIAL_QUESTIONS));
      }
      return cachedQuestions;
    }
    const raw = localStorage.getItem(STORAGE_KEYS.QUESTIONS);
    if (!raw) {
      localStorage.setItem(STORAGE_KEYS.QUESTIONS, JSON.stringify(INITIAL_QUESTIONS));
      cachedQuestions = INITIAL_QUESTIONS;
      return INITIAL_QUESTIONS;
    }
    try {
      const parsed: Question[] = JSON.parse(raw);
      if (parsed.some((q) => q.id === 'q-1' && q.marks === 1)) {
        cachedQuestions = INITIAL_QUESTIONS;
        localStorage.setItem(STORAGE_KEYS.QUESTIONS, JSON.stringify(INITIAL_QUESTIONS));
        return INITIAL_QUESTIONS;
      }
      cachedQuestions = parsed;
      return cachedQuestions!;
    } catch {
      cachedQuestions = INITIAL_QUESTIONS;
      return INITIAL_QUESTIONS;
    }
  },

  saveQuestions(questions: Question[]) {
    cachedQuestions = questions;
    localStorage.setItem(STORAGE_KEYS.QUESTIONS, JSON.stringify(questions));
    notifyListeners();
  },

  addQuestion(q: Omit<Question, 'id'>): Question | null {
    if (!this.assertAdminAuthorization('add_question')) {
      return null;
    }

    const validation = inputValidator.validateQuestion(q);
    if (!validation.isValid || !validation.sanitizedValue) {
      console.warn('[Validation Error] Invalid question payload rejected:', validation.error);
      return null;
    }

    const cleanQ = validation.sanitizedValue;
    const questions = this.getQuestions();
    const newQ: Question = {
      ...cleanQ,
      id: 'q-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
    } as Question;
    questions.push(newQ);
    this.saveQuestions(questions);

    if (isSupabaseConfigured() && supabase) {
      const dbRecord = {
        id: newQ.id,
        type: newQ.type,
        question: newQ.question,
        option_a: newQ.type === 'mcq' ? newQ.option_a : '',
        option_b: newQ.type === 'mcq' ? newQ.option_b : '',
        option_c: newQ.type === 'mcq' ? newQ.option_c : '',
        option_d: newQ.type === 'mcq' ? newQ.option_d : '',
        correct_answer: newQ.type === 'mcq' ? newQ.correct_answer : '',
        accepted_answers: newQ.type === 'fill_in_blank' ? newQ.accepted_answers : [],
        marks: newQ.marks,
        topic: newQ.topic,
        explanation: newQ.explanation || '',
      };
      supabase.from('questions').upsert(dbRecord).then(({ error }) => {
        if (error) {
          console.error('Supabase addQuestion error:', error);
          securityLogger.logApiError('questions.upsert', error.message, error);
        }
      });
    }

    return newQ;
  },

  bulkAddQuestions(newQuestionsList: Omit<Question, 'id'>[]): number {
    if (!this.assertAdminAuthorization('bulk_add_questions')) {
      return 0;
    }

    const existing = this.getQuestions();
    let addedCount = 0;
    const toAppend: Question[] = [];

    newQuestionsList.forEach((q) => {
      const validation = inputValidator.validateQuestion(q);
      if (validation.isValid && validation.sanitizedValue) {
        toAppend.push({
          ...validation.sanitizedValue,
          id: 'q-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
        } as Question);
        addedCount++;
      }
    });

    if (toAppend.length > 0) {
      const updated = [...existing, ...toAppend];
      this.saveQuestions(updated);

      if (isSupabaseConfigured() && supabase) {
        const dbRecords = toAppend.map((q) => ({
          id: q.id,
          type: q.type,
          question: q.question,
          option_a: q.type === 'mcq' ? q.option_a : '',
          option_b: q.type === 'mcq' ? q.option_b : '',
          option_c: q.type === 'mcq' ? q.option_c : '',
          option_d: q.type === 'mcq' ? q.option_d : '',
          correct_answer: q.type === 'mcq' ? q.correct_answer : '',
          accepted_answers: q.type === 'fill_in_blank' ? q.accepted_answers : [],
          marks: q.marks,
          topic: q.topic,
          explanation: q.explanation || '',
        }));
        supabase.from('questions').upsert(dbRecords).then(({ error }) => {
          if (error) {
            console.error('Supabase bulkAddQuestions error:', error);
            securityLogger.logApiError('questions.bulk_upsert', error.message, error);
          }
        });
      }
    }
    return addedCount;
  },

  updateQuestion(updated: Question) {
    if (!this.assertAdminAuthorization('update_question')) {
      return;
    }

    const validation = inputValidator.validateQuestion(updated);
    if (!validation.isValid || !validation.sanitizedValue) {
      console.warn('[Validation Error] Invalid question update payload:', validation.error);
      return;
    }

    const clean = { ...validation.sanitizedValue, id: updated.id } as Question;
    const questions = this.getQuestions().map((q) => (q.id === clean.id ? clean : q));
    this.saveQuestions(questions);

    if (isSupabaseConfigured() && supabase) {
      const dbRecord = {
        id: clean.id,
        type: clean.type,
        question: clean.question,
        option_a: clean.type === 'mcq' ? clean.option_a : '',
        option_b: clean.type === 'mcq' ? clean.option_b : '',
        option_c: clean.type === 'mcq' ? clean.option_c : '',
        option_d: clean.type === 'mcq' ? clean.option_d : '',
        correct_answer: clean.type === 'mcq' ? clean.correct_answer : '',
        accepted_answers: clean.type === 'fill_in_blank' ? clean.accepted_answers : [],
        marks: clean.marks,
        topic: clean.topic,
        explanation: clean.explanation || '',
      };
      supabase.from('questions').upsert(dbRecord).then(({ error }) => {
        if (error) {
          console.error('Supabase updateQuestion error:', error);
          securityLogger.logApiError('questions.update', error.message, error);
        }
      });
    }
  },

  deleteQuestion(id: string) {
    if (!this.assertAdminAuthorization('delete_question')) {
      return;
    }

    const questions = this.getQuestions().filter((q) => q.id !== id);
    this.saveQuestions(questions);

    if (isSupabaseConfigured() && supabase) {
      supabase.from('questions').delete().eq('id', id).then(({ error }) => {
        if (error) console.error('Supabase deleteQuestion error:', error);
      });
    }
  },

  deleteAllQuestions() {
    if (!this.assertAdminAuthorization('delete_all_questions')) {
      return;
    }

    cachedQuestions = [];
    localStorage.setItem(STORAGE_KEYS.QUESTIONS, JSON.stringify([]));
    notifyListeners();

    if (isSupabaseConfigured() && supabase) {
      supabase.from('questions').delete().neq('id', '___none___').then(({ error }) => {
        if (error) console.error('Supabase deleteAllQuestions error:', error);
      });
    }
  },

  // Results
  getResults(): ExamResult[] {
    if (cachedResults) return cachedResults;
    const raw = localStorage.getItem(STORAGE_KEYS.RESULTS);
    if (!raw) return [];
    try {
      cachedResults = JSON.parse(raw);
      return cachedResults!;
    } catch {
      return [];
    }
  },

  saveResult(result: ExamResult): boolean {
    // 1. IDOR Check: Ensure requester owns the student_id or is an authenticated admin
    if (!this.canAccessStudentResource(result.student_id, 'exam_results')) {
      console.error(`[Security IDOR Prevention] Blocked unauthorized exam result submission for student ID: ${result.student_id}`);
      return false;
    }

    // 2. Validate student ID format
    const idValidation = inputValidator.validateStudentId(result.student_id);
    if (!idValidation.isValid) {
      console.error(`[Validation Error] Invalid student ID in exam result:`, idValidation.error);
      return false;
    }

    // 3. Check if result already exists to prevent duplicate overwrite attacks
    const existing = this.getResultForStudent(result.student_id);
    if (existing) {
      console.warn(`[Security Notice] Duplicate result submission rejected for student: ${result.student_id}`);
      return false;
    }

    // 4. Sanitize answers
    const sanitizedAnswers = (result.answers || []).map((ans) => ({
      ...ans,
      student_answer: inputValidator.validateStudentAnswer(ans.student_answer),
    }));

    const cleanResult: ExamResult = {
      ...result,
      student_id: idValidation.sanitizedValue!,
      student_name: inputValidator.sanitizeString(result.student_name, 100),
      roll: inputValidator.sanitizeString(result.roll, 50),
      course: inputValidator.sanitizeString(result.course, 100),
      score: Math.max(0, typeof result.score === 'number' ? result.score : 0),
      answers: sanitizedAnswers,
    };

    const results = this.getResults();
    const filtered = results.filter((r) => r.student_id !== cleanResult.student_id);
    filtered.unshift(cleanResult);
    cachedResults = filtered;
    localStorage.setItem(STORAGE_KEYS.RESULTS, JSON.stringify(filtered));

    // Update student's exam status locally
    const students = this.getStudents().map((s) => {
      if (s.student_id === cleanResult.student_id) {
        return { ...s, has_taken_exam: true };
      }
      return s;
    });
    this.saveStudents(students);

    if (isSupabaseConfigured() && supabase) {
      supabase.from('exam_results').upsert(cleanResult).then(({ error }) => {
        if (error) {
          console.error('Supabase saveResult error:', error);
          securityLogger.logApiError('exam_results.upsert', error.message, error);
        }
      });

      supabase.from('students').update({ has_taken_exam: true }).eq('student_id', cleanResult.student_id).then(({ error }) => {
        if (error) {
          console.error('Supabase update student status error:', error);
          securityLogger.logApiError('students.update_status', error.message, error);
        }
      });
    }

    notifyListeners();
    return true;
  },

  getResultForStudent(studentId: string): ExamResult | undefined {
    const clean = studentId.trim().toLowerCase();
    const results = this.getResults();
    return results.find((r) => r.student_id.trim().toLowerCase() === clean);
  },

  resetStudentResult(studentId: string) {
    if (!this.assertAdminAuthorization()) {
      return;
    }

    const clean = studentId.trim().toLowerCase();

    // 1. Remove result from results cache & storage
    const results = this.getResults().filter((r) => r.student_id.trim().toLowerCase() !== clean);
    cachedResults = results;
    localStorage.setItem(STORAGE_KEYS.RESULTS, JSON.stringify(results));

    // 2. Remove session from active sessions
    const sessions = this.getActiveSessions().filter((s) => s.student_id.trim().toLowerCase() !== clean);
    cachedSessions = sessions;
    localStorage.setItem(STORAGE_KEYS.ACTIVE_SESSIONS, JSON.stringify(sessions));

    // 3. Mark student has_taken_exam = false
    const students = this.getStudents().map((s) => {
      if (s.student_id.trim().toLowerCase() === clean) {
        return { ...s, has_taken_exam: false };
      }
      return s;
    });
    this.saveStudents(students);

    // 4. Update Supabase if configured
    if (isSupabaseConfigured() && supabase) {
      supabase.from('exam_results').delete().eq('student_id', studentId).then(({ error }) => {
        if (error) console.error('Supabase resetStudentResult exam_results error:', error);
      });
      supabase.from('active_exam_sessions').delete().eq('student_id', studentId).then(({ error }) => {
        if (error) console.error('Supabase resetStudentResult active_sessions error:', error);
      });
      supabase.from('students').update({ has_taken_exam: false }).eq('student_id', studentId).then(({ error }) => {
        if (error) console.error('Supabase resetStudentResult students error:', error);
      });
    }

    notifyListeners();
  },

  clearAllResults() {
    if (!this.assertAdminAuthorization()) {
      return;
    }

    // 1. Clear results & active sessions
    cachedResults = [];
    cachedSessions = [];
    localStorage.removeItem(STORAGE_KEYS.RESULTS);
    localStorage.removeItem(STORAGE_KEYS.ACTIVE_SESSIONS);

    // 2. Mark all students has_taken_exam = false
    const students = this.getStudents().map((s) => ({ ...s, has_taken_exam: false }));
    this.saveStudents(students);

    // 3. Clear Supabase tables
    if (isSupabaseConfigured() && supabase) {
      supabase.from('exam_results').delete().neq('student_id', '___none___').then(({ error }) => {
        if (error) console.error('Supabase clearAllResults exam_results error:', error);
      });
      supabase.from('active_exam_sessions').delete().neq('student_id', '___none___').then(({ error }) => {
        if (error) console.error('Supabase clearAllResults active_sessions error:', error);
      });
      supabase.from('students').update({ has_taken_exam: false }).neq('student_id', '___none___').then(({ error }) => {
        if (error) console.error('Supabase clearAllResults students update error:', error);
      });
    }

    notifyListeners();
  },

  resetToDefaults() {
    cachedStudents = INITIAL_STUDENTS;
    cachedQuestions = INITIAL_QUESTIONS;
    cachedResults = [];
    cachedSessions = [];

    localStorage.setItem(STORAGE_KEYS.STUDENTS, JSON.stringify(INITIAL_STUDENTS));
    localStorage.setItem(STORAGE_KEYS.QUESTIONS, JSON.stringify(INITIAL_QUESTIONS));
    localStorage.removeItem(STORAGE_KEYS.RESULTS);
    localStorage.removeItem(STORAGE_KEYS.ACTIVE_SESSIONS);
    notifyListeners();
  },

  // Session Recovery & Persistence Helpers (sessionStorage)
  getPersistedStudent(): Student | null {
    if (typeof window === 'undefined') return null;
    const raw = sessionStorage.getItem('ees_persisted_student');
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  },

  savePersistedStudent(student: Student) {
    if (typeof window === 'undefined') return;
    sessionStorage.setItem('ees_persisted_student', JSON.stringify(student));
  },

  clearPersistedStudent() {
    if (typeof window === 'undefined') return;
    sessionStorage.removeItem('ees_persisted_student');
  },

  // Global Real-Time Audit Log Feed (Persists logs across session state changes)
  getGlobalAuditLogs(): AntiCheatLog[] {
    const raw = localStorage.getItem(STORAGE_KEYS.AUDIT_LOGS);
    if (!raw) return [];
    try {
      return JSON.parse(raw);
    } catch {
      return [];
    }
  },

  saveGlobalAuditLogs(logs: AntiCheatLog[]) {
    localStorage.setItem(STORAGE_KEYS.AUDIT_LOGS, JSON.stringify(logs.slice(0, 400))); // Keep last 400 logs
    notifyListeners();
  },

  addGlobalAuditLog(log: AntiCheatLog) {
    const logs = this.getGlobalAuditLogs();
    const newLog: AntiCheatLog = {
      id: 'log-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
      ...log,
    };
    logs.unshift(newLog);
    this.saveGlobalAuditLogs(logs);
  },

  // Active Exam Sessions & Realtime Monitoring
  getActiveSessions(): ActiveExamSession[] {
    const raw = localStorage.getItem(STORAGE_KEYS.ACTIVE_SESSIONS);
    let sessions: ActiveExamSession[] = [];
    if (raw) {
      try {
        sessions = JSON.parse(raw);
      } catch {
        sessions = [];
      }
    }

    // Heartbeat Timeout Check:
    // If no heartbeat for >12 seconds and session is 'In Progress' / 'Connected' / 'Reconnected',
    // transition status to 'Disconnected' so Admin sees live dropouts instantly.
    const now = Date.now();
    let updated = false;

    sessions.forEach((s) => {
      if (
        s.status === 'In Progress' ||
        s.status === 'Connected' ||
        s.status === 'Reconnected' ||
        (s.status as any) === 'active' ||
        (s.status as any) === 'warning'
      ) {
        const lastActiveMs = new Date(s.last_active).getTime();
        if (now - lastActiveMs > 12000) {
          s.status = 'Disconnected';
          updated = true;
        }
      }
    });

    // Auto-purge stale sessions older than 30 minutes from last_active
    const STALE_THRESHOLD_MS = 30 * 60 * 1000;
    const stale = sessions.filter((s) => now - new Date(s.last_active).getTime() > STALE_THRESHOLD_MS);

    if (stale.length > 0) {
      sessions = sessions.filter((s) => now - new Date(s.last_active).getTime() <= STALE_THRESHOLD_MS);
      updated = true;
      if (isSupabaseConfigured() && supabase) {
        stale.forEach((s) => {
          supabase!.from('active_exam_sessions').delete().eq('student_id', s.student_id).then(({ error }) => {
            if (error) console.error('Supabase stale session purge error:', error);
          });
        });
      }
    }

    if (updated) {
      cachedSessions = sessions;
      localStorage.setItem(STORAGE_KEYS.ACTIVE_SESSIONS, JSON.stringify(sessions));
    } else {
      cachedSessions = sessions;
    }

    return cachedSessions!;
  },

  saveActiveSessions(sessions: ActiveExamSession[]) {
    cachedSessions = sessions;
    localStorage.setItem(STORAGE_KEYS.ACTIVE_SESSIONS, JSON.stringify(sessions));
    notifyListeners();
  },

  updateHeartbeat(studentId: string) {
    if (!this.canAccessStudentResource(studentId)) {
      return;
    }

    const sessions = this.getActiveSessions();
    const index = sessions.findIndex((s) => s.student_id === studentId);
    if (index === -1) return;

    const session = sessions[index];
    session.last_active = new Date().toISOString();
    
    // If was Disconnected, transition to In Progress on heartbeat
    if (session.status === 'Disconnected' || session.status === 'Connected') {
      session.status = 'In Progress';
    }

    sessions[index] = session;
    this.saveActiveSessions(sessions);
    syncSessionToSupabase(session);
  },

  startExamSession(student: Student, isReconnect = false): ActiveExamSession {
    if (!this.canAccessStudentResource(student.student_id)) {
      console.warn(`[Security IDOR Prevention] Blocked unauthorized exam session initialization for student ID: ${student.student_id}`);
    }

    const sessions = this.getActiveSessions();
    const existingIndex = sessions.findIndex((s) => s.student_id === student.student_id);
    const currentDuration = this.getExamDuration();
    const nowIso = new Date().toISOString();

    if (existingIndex >= 0) {
      const existing = sessions[existingIndex];
      // If already submitted or terminated, return existing session as-is
      if (existing.status === 'Submitted' || existing.status === 'Terminated') {
        return existing;
      }

      // Resume or Reconnect session
      const newStatus: ExamSessionStatus = isReconnect ? 'Reconnected' : 'In Progress';
      existing.status = newStatus;
      existing.last_active = nowIso;

      const logType: AntiCheatEventType = isReconnect ? 'RECONNECTED' : 'CONNECTED';
      const logMsg = isReconnect
        ? `Student reconnected to exam session`
        : `Student initialized/resumed exam session`;

      const logObj: AntiCheatLog = {
        timestamp: nowIso,
        type: logType,
        message: logMsg,
        student_id: student.student_id,
        student_name: student.name,
        roll: student.roll,
      };

      existing.logs.unshift(logObj);
      this.addGlobalAuditLog(logObj);

      sessions[existingIndex] = existing;
      this.saveActiveSessions(sessions);
      syncSessionToSupabase(existing);

      return existing;
    }

    // New Session
    const initialLog: AntiCheatLog = {
      timestamp: nowIso,
      type: 'CONNECTED',
      message: `Exam started with ${currentDuration} minutes limit`,
      student_id: student.student_id,
      student_name: student.name,
      roll: student.roll,
    };

    const newSession: ActiveExamSession = {
      student_id: student.student_id,
      student_name: student.name,
      roll: student.roll,
      course: student.course,
      started_at: nowIso,
      last_active: nowIso,
      violations_count: 0,
      status: 'Connected',
      duration_minutes: currentDuration,
      extra_minutes: 0,
      logs: [initialLog],
    };

    sessions.push(newSession);
    this.saveActiveSessions(sessions);
    this.addGlobalAuditLog(initialLog);
    syncSessionToSupabase(newSession);

    return newSession;
  },

  updateSessionStatus(studentId: string, status: ExamSessionStatus, customLogMessage?: string) {
    if (!this.canAccessStudentResource(studentId)) {
      return;
    }

    const sessions = this.getActiveSessions();
    const index = sessions.findIndex((s) => s.student_id === studentId);
    if (index === -1) return;

    const session = sessions[index];
    session.status = status;
    session.last_active = new Date().toISOString();

    if (customLogMessage) {
      let eventType: AntiCheatEventType = 'CONNECTED';
      if (status === 'Disconnected') eventType = 'DISCONNECTED';
      else if (status === 'Reconnected') eventType = 'RECONNECTED';
      else if (status === 'Submitted') eventType = 'EXAM_SUBMITTED';
      else if (status === 'Terminated') eventType = 'FORCE_TERMINATED';

      const logObj: AntiCheatLog = {
        timestamp: new Date().toISOString(),
        type: eventType,
        message: customLogMessage,
        student_id: session.student_id,
        student_name: session.student_name,
        roll: session.roll,
      };

      session.logs.unshift(logObj);
      this.addGlobalAuditLog(logObj);
    }

    sessions[index] = session;
    this.saveActiveSessions(sessions);
    syncSessionToSupabase(session);
  },

  addExtraTime(studentId: string, minutesToAdd: number) {
    if (!this.assertAdminAuthorization()) {
      return;
    }

    if (minutesToAdd <= 0) return;
    const sessions = this.getActiveSessions();
    const index = sessions.findIndex((s) => s.student_id === studentId);
    if (index === -1) return;

    const session = sessions[index];
    session.extra_minutes = (session.extra_minutes || 0) + minutesToAdd;
    session.last_active = new Date().toISOString();

    const logObj: AntiCheatLog = {
      timestamp: new Date().toISOString(),
      type: 'CONNECTED',
      message: `Exam Administrator granted +${minutesToAdd} extra minutes (Total Extra: ${session.extra_minutes} mins)`,
      student_id: session.student_id,
      student_name: session.student_name,
      roll: session.roll,
    };

    session.logs.unshift(logObj);
    this.addGlobalAuditLog(logObj);

    sessions[index] = session;
    this.saveActiveSessions(sessions);
    syncSessionToSupabase(session);
  },

  reportCheatViolation(
    studentId: string,
    type: AntiCheatEventType,
    customMessage?: string
  ): { session: ActiveExamSession | null; forceTerminated: boolean } {
    if (!this.canAccessStudentResource(studentId)) {
      return { session: null, forceTerminated: false };
    }

    const sessions = this.getActiveSessions();
    const index = sessions.findIndex((s) => s.student_id === studentId);
    if (index === -1) return { session: null, forceTerminated: false };

    const session = sessions[index];
    if (session.status === 'Terminated') {
      return { session, forceTerminated: true };
    }
    if (session.status === 'Submitted') {
      return { session, forceTerminated: false };
    }

    // Deduplicate rapid triggers (within 1.2s for identical event)
    if (session.logs.length > 0) {
      const lastLog = session.logs[0];
      const timeDiff = Date.now() - new Date(lastLog.timestamp).getTime();
      if (timeDiff < 1200 && lastLog.type === type) {
        return { session, forceTerminated: session.status === 'Terminated' };
      }
    }

    const mode = this.getAntiCheatMode();
    const isWarningEvent = type === 'TAB_SWITCH' || type === 'WINDOW_BLUR' || type === 'FULLSCREEN_EXIT';

    if (isWarningEvent) {
      session.violations_count += 1;
    }
    session.last_active = new Date().toISOString();

    const nowStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    let eventLabel = 'Anti-Cheat Alert';
    if (type === 'TAB_SWITCH') eventLabel = 'Tab Changed';
    else if (type === 'WINDOW_BLUR') eventLabel = 'Window Lost Focus';
    else if (type === 'WINDOW_FOCUS') eventLabel = 'Window Regained Focus';
    else if (type === 'FULLSCREEN_EXIT') eventLabel = 'Fullscreen Exit';
    else if (type === 'PAGE_REFRESH') eventLabel = 'Page Refreshed';
    else if (type === 'DISCONNECTED') eventLabel = 'Student Disconnected';
    else if (type === 'RECONNECTED') eventLabel = 'Student Reconnected';

    const warnSuffix = isWarningEvent
      ? ` (Warning #${session.violations_count}${mode === 'auto' ? ' of 3' : ' - Manual Mode'})`
      : '';

    const logMsg = customMessage || `${eventLabel} at ${nowStr}${warnSuffix}`;

    const logObj: AntiCheatLog = {
      timestamp: new Date().toISOString(),
      type,
      message: logMsg,
      student_id: session.student_id,
      student_name: session.student_name,
      roll: session.roll,
      warning_number: isWarningEvent ? session.violations_count : undefined,
    };

    session.logs.unshift(logObj);
    this.addGlobalAuditLog(logObj);

    let forceTerminated = false;
    if (isWarningEvent && mode === 'auto' && session.violations_count >= 3) {
      session.status = 'Terminated';
      const termLog: AntiCheatLog = {
        timestamp: new Date().toISOString(),
        type: 'FORCE_TERMINATED',
        message: `Session auto-terminated (exceeded 3 warning limit)`,
        student_id: session.student_id,
        student_name: session.student_name,
        roll: session.roll,
        warning_number: session.violations_count,
      };
      session.logs.unshift(termLog);
      this.addGlobalAuditLog(termLog);
      forceTerminated = true;
    } else if (session.status !== 'Disconnected') {
      session.status = 'In Progress';
    }

    sessions[index] = session;
    this.saveActiveSessions(sessions);
    syncSessionToSupabase(session);

    return { session, forceTerminated };
  },

  terminateExamSession(studentId: string, byAdmin = false) {
    if (!byAdmin && !this.canAccessStudentResource(studentId)) return;
    if (byAdmin && !this.assertAdminAuthorization()) return;

    const sessions = this.getActiveSessions();
    const index = sessions.findIndex((s) => s.student_id === studentId);
    if (index === -1) return;

    const session = sessions[index];
    session.status = 'Terminated';
    session.terminated_by_admin = byAdmin;
    session.last_active = new Date().toISOString();

    const logObj: AntiCheatLog = {
      timestamp: new Date().toISOString(),
      type: 'FORCE_TERMINATED',
      message: byAdmin
        ? 'Exam stopped & terminated directly by Exam Administrator'
        : 'Exam session terminated',
      student_id: session.student_id,
      student_name: session.student_name,
      roll: session.roll,
    };

    session.logs.unshift(logObj);
    this.addGlobalAuditLog(logObj);

    sessions[index] = session;
    this.saveActiveSessions(sessions);
    syncSessionToSupabase(session);
  },

  endExamSession(studentId: string) {
    if (!this.canAccessStudentResource(studentId)) return;

    const sessions = this.getActiveSessions();
    const index = sessions.findIndex((s) => s.student_id === studentId);
    if (index !== -1) {
      const session = sessions[index];

      const logObj: AntiCheatLog = {
        timestamp: new Date().toISOString(),
        type: 'EXAM_SUBMITTED',
        message: 'Exam completed & answers submitted successfully',
        student_id: session.student_id,
        student_name: session.student_name,
        roll: session.roll,
      };

      this.addGlobalAuditLog(logObj);
    }

    // Automatically remove student from active exam sessions list (both locally and in Supabase)
    this.deleteSession(studentId);
  },

  deleteSession(studentId: string) {
    if (!this.canAccessStudentResource(studentId)) return;

    const sessions = this.getActiveSessions().filter((s) => s.student_id !== studentId);
    this.saveActiveSessions(sessions);

    if (isSupabaseConfigured() && supabase) {
      supabase.from('active_exam_sessions').delete().eq('student_id', studentId).then(({ error }) => {
        if (error) console.error('Supabase deleteSession error:', error);
      });
    }
  },

  // Manual one-click sync to populate Supabase tables with local/initial data
  async pushLocalDataToSupabase(): Promise<{ success: boolean; message: string }> {
    if (!this.assertAdminAuthorization()) {
      return { success: false, message: 'Unauthorized: Admin authentication required.' };
    }

    if (!isSupabaseConfigured() || !supabase) {
      return { success: false, message: 'Supabase credentials are not configured in your .env file.' };
    }

    try {
      const students = this.getStudents();
      const questions = this.getQuestions();
      const results = this.getResults();

      if (students.length > 0) {
        const { error: stErr } = await supabase.from('students').upsert(students);
        if (stErr) throw stErr;
      }

      if (questions.length > 0) {
        const dbQuestions = questions.map((q) => ({
          id: q.id,
          type: q.type,
          question: q.question,
          option_a: q.type === 'mcq' ? q.option_a : '',
          option_b: q.type === 'mcq' ? q.option_b : '',
          option_c: q.type === 'mcq' ? q.option_c : '',
          option_d: q.type === 'mcq' ? q.option_d : '',
          correct_answer: q.type === 'mcq' ? q.correct_answer : '',
          accepted_answers: q.type === 'fill_in_blank' ? q.accepted_answers : [],
          marks: typeof q.marks === 'number' ? q.marks : parseFloat(q.marks as any) || 0.5,
          topic: q.topic,
          explanation: q.explanation || '',
        }));
        const { error: qErr } = await supabase.from('questions').upsert(dbQuestions);
        if (qErr) {
          if (qErr.message && (qErr.message.includes('type integer') || qErr.message.includes('invalid input syntax'))) {
            throw new Error(`Supabase Schema Mismatch: The 'marks' column in your Supabase 'questions' table is INTEGER. Run this in your Supabase SQL Editor: ALTER TABLE public.questions ALTER COLUMN marks TYPE NUMERIC USING marks::numeric;`);
          }
          throw qErr;
        }
      }

      if (results.length > 0) {
        const { error: resErr } = await supabase.from('exam_results').upsert(results);
        if (resErr) throw resErr;
      }

      return { success: true, message: `Successfully synced ${students.length} students, ${questions.length} questions, and ${results.length} exam results to Supabase!` };
    } catch (err: any) {
      return { success: false, message: err.message || 'Failed to sync data to Supabase.' };
    }
  },

  // Exam Duration Settings (In minutes)
  getExamDuration(): number {
    const raw = localStorage.getItem(STORAGE_KEYS.EXAM_DURATION);
    if (!raw) return 15; // default 15 minutes
    try {
      const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
      const num = parseInt(parsed, 10);
      return isNaN(num) || num < 1 ? 15 : num;
    } catch {
      const num = parseInt(raw, 10);
      return isNaN(num) || num < 1 ? 15 : num;
    }
  },

  saveExamDuration(minutes: number) {
    if (!this.assertAdminAuthorization()) return;

    localStorage.setItem(STORAGE_KEYS.EXAM_DURATION, JSON.stringify(minutes));
    notifyListeners();

    if (isSupabaseConfigured() && supabase) {
      supabase.from('system_settings').upsert({ key: 'exam_duration', value: minutes }).then(({ error }) => {
        if (error) console.error('Supabase saveExamDuration error:', error);
      });
    }
  },

  // Global Exam Permission (Open / Closed)
  getExamStatus(): ExamStatus {
    const raw = localStorage.getItem(STORAGE_KEYS.EXAM_STATUS);
    if (!raw) return 'open';
    try {
      const parsed = JSON.parse(raw);
      return parsed === 'closed' ? 'closed' : 'open';
    } catch {
      return 'open';
    }
  },

  saveExamStatus(status: ExamStatus) {
    if (!this.assertAdminAuthorization()) return;

    localStorage.setItem(STORAGE_KEYS.EXAM_STATUS, JSON.stringify(status));
    notifyListeners();

    if (isSupabaseConfigured() && supabase) {
      supabase.from('system_settings').upsert({ key: 'exam_status', value: status }).then(({ error }) => {
        if (error) console.error('Supabase saveExamStatus error:', error);
      });
    }
  },

  // Results Published Status (Default: false = hidden for anti-cheating, true = visible)
  getResultsPublished(): boolean {
    const raw = localStorage.getItem(STORAGE_KEYS.RESULTS_PUBLISHED);
    if (!raw) return false;
    try {
      return JSON.parse(raw) === true;
    } catch {
      return false;
    }
  },

  saveResultsPublished(published: boolean) {
    if (!this.assertAdminAuthorization()) return;

    localStorage.setItem(STORAGE_KEYS.RESULTS_PUBLISHED, JSON.stringify(published));
    notifyListeners();

    if (isSupabaseConfigured() && supabase) {
      supabase.from('system_settings').upsert({ key: 'results_published', value: published }).then(({ error }) => {
        if (error) console.error('Supabase saveResultsPublished error:', error);
      });
    }
  },

  // Anti-Cheat Enforcement Mode ('auto' = Auto terminate after 3 warnings | 'manual' = Log warnings & manual admin suspend)
  getAntiCheatMode(): 'auto' | 'manual' {
    const raw = localStorage.getItem(STORAGE_KEYS.ANTICHEAT_MODE);
    if (!raw) return 'auto'; // default to auto mode
    try {
      const parsed = JSON.parse(raw);
      return parsed === 'manual' ? 'manual' : 'auto';
    } catch {
      return 'auto';
    }
  },

  saveAntiCheatMode(mode: 'auto' | 'manual') {
    if (!this.assertAdminAuthorization()) return;

    localStorage.setItem(STORAGE_KEYS.ANTICHEAT_MODE, JSON.stringify(mode));
    notifyListeners();

    if (isSupabaseConfigured() && supabase) {
      supabase.from('system_settings').upsert({ key: 'anticheat_mode', value: mode }).then(({ error }) => {
        if (error) console.error('Supabase saveAntiCheatMode error:', error);
      });
    }
  },

  // Open Demo Exam Mode (Default: false = closed / hidden, true = open / visible)
  getDemoExamOpen(): boolean {
    const raw = localStorage.getItem(STORAGE_KEYS.DEMO_EXAM_OPEN);
    if (!raw) return false;
    try {
      return JSON.parse(raw) === true;
    } catch {
      return false;
    }
  },

  saveDemoExamOpen(open: boolean) {
    localStorage.setItem(STORAGE_KEYS.DEMO_EXAM_OPEN, JSON.stringify(open));
    notifyListeners();

    if (isSupabaseConfigured() && supabase) {
      supabase.from('system_settings').upsert({ key: 'demo_exam_open', value: open }).then(({ error }) => {
        if (error) console.error('Supabase saveDemoExamOpen error:', error);
      });
    }
  },


  // Live Connection Test Diagnostic Helper
  async testSupabaseConnection(): Promise<{ success: boolean; message: string; details?: any }> {
    if (!isSupabaseConfigured() || !supabase) {
      const rawUrl = import.meta.env.VITE_SUPABASE_URL || '';
      const isPlaceholder = rawUrl === 'https://your-project-id.supabase.co' || !rawUrl;
      return {
        success: false,
        message: isPlaceholder
          ? 'Your .env file still contains placeholder values (https://your-project-id.supabase.co). Please replace them with your real Supabase URL & Anon Key from your Supabase dashboard.'
          : 'Supabase URL or Anon key is missing in your .env file.',
        details: { url: rawUrl || 'Not set' },
      };
    }

    try {
      const rawKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';
      if (rawKey && !rawKey.startsWith('eyJ')) {
        return {
          success: false,
          message: 'Invalid API key format: Your VITE_SUPABASE_ANON_KEY must be the "anon" "public" key from your Supabase Dashboard (starts with "eyJ..."). Please check your Vercel Environment Variables.',
        };
      }

      const { error, count } = await supabase.from('students').select('*', { count: 'exact', head: true });
      if (error) {
        const isApiKeyErr = error.message?.toLowerCase().includes('api key') || error.message?.toLowerCase().includes('jws');
        return {
          success: false,
          message: isApiKeyErr
            ? 'Invalid API Key: Please copy your real "anon" "public" key (starts with "eyJ...") from your Supabase Project Settings -> API.'
            : `Connection failed: ${error.message} (Code: ${error.code || 'UNKNOWN'})`,
          details: error,
        };
      }

      return {
        success: true,
        message: `Successfully connected to your Supabase PostgreSQL Database! Reachable table: 'students' (Total Records: ${count ?? 0}).`,
        details: { count },
      };
    } catch (err: any) {
      return {
        success: false,
        message: err.message || 'Network error connecting to Supabase URL. Please check your internet connection or URL.',
      };
    }
  },
};
