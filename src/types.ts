export type QuestionType = 'mcq' | 'fill_in_blank';

export interface MCQQuestion {
  id: string;
  type: 'mcq';
  question: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  correct_answer: 'A' | 'B' | 'C' | 'D'; // Corresponds to original option key
  marks: number;
  topic: string;
  explanation?: string;
}

export interface FillInBlankQuestion {
  id: string;
  type: 'fill_in_blank';
  question: string;
  accepted_answers: string[]; // e.g. ["learned", "learnt"]
  marks: number;
  topic: string;
  explanation?: string;
}

export type Question = MCQQuestion | FillInBlankQuestion;

export interface Student {
  id: string;
  student_id: string; // e.g. "2025200000117"
  name: string;
  roll: string;
  course: string;
  has_taken_exam?: boolean;
}

export interface ShuffledMCQOption {
  key: 'A' | 'B' | 'C' | 'D'; // Original option label
  text: string;
}

export interface ExamQuestionState {
  question: Question;
  shuffled_options?: ShuffledMCQOption[]; // Shuffled display options for MCQ
}

export interface StudentAnswer {
  question_id: string;
  student_answer: string; // "A"/"B"/"C"/"D" for MCQ or typed text for fill_in_blank
  correct_answer: string; // Display string of correct answer
  is_correct: boolean;
  marks_obtained: number;
}

export interface ExamResult {
  id: string;
  student_id: string;
  student_name: string;
  roll: string;
  course: string;
  score: number;
  total_possible_score: number;
  total_questions: number;
  correct_count: number;
  wrong_count: number;
  submitted_at: string; // ISO date string
  answers: StudentAnswer[];
  questions: Question[]; // The 10 questions assigned to this student
}

export type AntiCheatEventType = 
  | 'CONNECTED'
  | 'RECONNECTED'
  | 'DISCONNECTED'
  | 'PAGE_REFRESH'
  | 'TAB_SWITCH'
  | 'WINDOW_BLUR'
  | 'WINDOW_FOCUS'
  | 'FULLSCREEN_EXIT'
  | 'FORCE_TERMINATED'
  | 'EXAM_SUBMITTED'
  | 'COPY_PASTE_ATTEMPT'
  | 'SCREENSHOT_ATTEMPT';

export interface AntiCheatLog {
  id?: string;
  timestamp: string;
  type: AntiCheatEventType;
  message: string;
  student_id?: string;
  student_name?: string;
  roll?: string;
  warning_number?: number;
}

export type ExamStatus = 'open' | 'closed';

export type ExamSessionStatus =
  | 'Waiting'
  | 'Connected'
  | 'In Progress'
  | 'Disconnected'
  | 'Reconnected'
  | 'Submitted'
  | 'Time Expired'
  | 'Terminated';

export interface ActiveExamSession {
  student_id: string;
  student_name: string;
  roll: string;
  course: string;
  started_at: string;
  last_active: string;
  violations_count: number;
  status: ExamSessionStatus;
  logs: AntiCheatLog[];
  terminated_by_admin?: boolean;
  duration_minutes?: number;
  extra_minutes?: number;
}

export type AntiCheatMode = 'auto' | 'manual';

export interface AdminUser {
  username: string;
  isLoggedIn: boolean;
}
