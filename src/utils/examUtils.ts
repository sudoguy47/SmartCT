import { Question, MCQQuestion, ExamQuestionState, ShuffledMCQOption, StudentAnswer, ExamResult, Student } from '../types';

export const TARGET_SECTIONS = [
  'Gerunds, Participles, and Infinitives',
  'Sentence Fragments',
  'Parallelism',
] as const;

export const TOTAL_EXAM_QUESTIONS = 20;

/**
 * Fisher-Yates array shuffle helper
 */
export function shuffleArray<T>(array: T[]): T[] {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Helper to normalize topic strings for flexible matching
 */
function normalizeTopic(topic: string | undefined): string {
  if (!topic) return '';
  return topic.trim().toLowerCase();
}

/**
 * Generates an exam session for a student:
 * - Selects 20 questions total with an equal mix across the 3 target sections:
 *   1. Gerunds, Participles, and Infinitives
 *   2. Sentence Fragments
 *   3. Parallelism
 * - For MCQ questions, shuffles options A, B, C, D independently.
 */
export function generateExamSession(questionBank: Question[]): ExamQuestionState[] {
  if (!questionBank || questionBank.length === 0) {
    return [];
  }

  // 1. Group questions by section topic
  const sec1Key = normalizeTopic(TARGET_SECTIONS[0]);
  const sec2Key = normalizeTopic(TARGET_SECTIONS[1]);
  const sec3Key = normalizeTopic(TARGET_SECTIONS[2]);

  const sec1Pool: Question[] = [];
  const sec2Pool: Question[] = [];
  const sec3Pool: Question[] = [];
  const otherPool: Question[] = [];

  questionBank.forEach((q) => {
    const norm = normalizeTopic(q.topic);
    if (norm.includes('gerund') || norm.includes('infinitive') || norm.includes('participle') || norm === sec1Key) {
      sec1Pool.push(q);
    } else if (norm.includes('fragment') || norm === sec2Key) {
      sec2Pool.push(q);
    } else if (norm.includes('parallel') || norm === sec3Key) {
      sec3Pool.push(q);
    } else {
      otherPool.push(q);
    }
  });

  // 2. Determine target count per section for 20 total questions
  // 20 / 3 = 6 remainder 2 -> Two sections get 7 questions, one section gets 6 questions
  const baseCount = Math.floor(TOTAL_EXAM_QUESTIONS / 3); // 6
  const remainder = TOTAL_EXAM_QUESTIONS % 3; // 2

  const sectionExtra = shuffleArray([1, 1, 0]); // 2 sections get +1 extra
  const targetCounts = [
    baseCount + sectionExtra[0],
    baseCount + sectionExtra[1],
    baseCount + sectionExtra[2],
  ];

  const pools = [shuffleArray(sec1Pool), shuffleArray(sec2Pool), shuffleArray(sec3Pool)];
  const selectedQuestions: Question[] = [];
  const remainingUnselected: Question[] = [];

  // Pick up to target count from each section
  pools.forEach((pool, idx) => {
    const target = targetCounts[idx];
    const picked = pool.slice(0, target);
    selectedQuestions.push(...picked);
    const unpicked = pool.slice(target);
    remainingUnselected.push(...unpicked);
  });

  // If total selected < 20 (e.g. if some sections in custom bank have fewer questions), fill from remaining
  if (selectedQuestions.length < TOTAL_EXAM_QUESTIONS) {
    const missingCount = TOTAL_EXAM_QUESTIONS - selectedQuestions.length;
    const backupPool = shuffleArray([...remainingUnselected, ...otherPool]);
    const extraPicked = backupPool.slice(0, missingCount);
    selectedQuestions.push(...extraPicked);
  }

  // If question bank as a whole has fewer than 20 questions, take whatever is available
  const finalQuestions = selectedQuestions.slice(0, Math.min(TOTAL_EXAM_QUESTIONS, questionBank.length));

  // 3. Shuffle final combined 20 questions so sections are mixed randomly
  const shuffledSelected = shuffleArray(finalQuestions);

  // 4. For each MCQ question, shuffle options A, B, C, D independently
  return shuffledSelected.map((q) => {
    if (q.type === 'mcq') {
      const mcq = q as MCQQuestion;
      const originalOptions: ShuffledMCQOption[] = [
        { key: 'A', text: mcq.option_a },
        { key: 'B', text: mcq.option_b },
        { key: 'C', text: mcq.option_c },
        { key: 'D', text: mcq.option_d },
      ];
      const shuffledOptions = shuffleArray(originalOptions);
      return {
        question: q,
        shuffled_options: shuffledOptions,
      };
    } else {
      return {
        question: q,
      };
    }
  });
}

/**
 * Evaluates a single fill-in-the-blank response against accepted answers.
 * Accepts exact matches, case-insensitive matches, and trimmed whitespace.
 */
export function checkFillInBlank(userAnswer: string, acceptedAnswers: string[]): boolean {
  if (!userAnswer) return false;
  const cleanUser = userAnswer.trim().toLowerCase();
  if (!cleanUser) return false;

  return acceptedAnswers.some((accepted) => accepted.trim().toLowerCase() === cleanUser);
}

/**
 * Computes the grading and returns the full ExamResult object.
 */
export function gradeExam(
  student: Student,
  examStates: ExamQuestionState[],
  userAnswers: Record<string, string> // question_id -> answer string
): ExamResult {
  let score = 0;
  let totalPossible = 0;
  let correctCount = 0;
  let wrongCount = 0;

  const studentAnswers: StudentAnswer[] = examStates.map((state) => {
    const q = state.question;
    const rawAnswer = userAnswers[q.id] || '';
    const qMarks = typeof q.marks === 'number' ? q.marks : 0.5;
    totalPossible += qMarks;

    let isCorrect = false;
    let correctAnswerDisplay = '';
    let studentAnswerDisplay = rawAnswer;

    if (q.type === 'mcq') {
      const mcq = q as MCQQuestion;
      const correctKey = mcq.correct_answer; // 'A' | 'B' | 'C' | 'D'
      
      // Get the correct option text
      let correctOptionText = '';
      if (correctKey === 'A') correctOptionText = mcq.option_a;
      else if (correctKey === 'B') correctOptionText = mcq.option_b;
      else if (correctKey === 'C') correctOptionText = mcq.option_c;
      else if (correctKey === 'D') correctOptionText = mcq.option_d;

      correctAnswerDisplay = correctOptionText;

      // Raw answer is the key chosen ('A', 'B', 'C', or 'D')
      isCorrect = rawAnswer.toUpperCase() === correctKey;

      if (rawAnswer) {
        // Find option text for student display
        if (rawAnswer === 'A') studentAnswerDisplay = `${mcq.option_a}`;
        else if (rawAnswer === 'B') studentAnswerDisplay = `${mcq.option_b}`;
        else if (rawAnswer === 'C') studentAnswerDisplay = `${mcq.option_c}`;
        else if (rawAnswer === 'D') studentAnswerDisplay = `${mcq.option_d}`;
      } else {
        studentAnswerDisplay = 'Not Answered';
      }
    } else {
      // Fill in blank
      const fillQ = q;
      correctAnswerDisplay = fillQ.accepted_answers.join(' / ');
      isCorrect = checkFillInBlank(rawAnswer, fillQ.accepted_answers);
      if (!rawAnswer.trim()) {
        studentAnswerDisplay = 'Not Answered';
      }
    }

    const marksObtained = isCorrect ? qMarks : 0;
    if (isCorrect) {
      score += marksObtained;
      correctCount++;
    } else {
      wrongCount++;
    }

    return {
      question_id: q.id,
      student_answer: studentAnswerDisplay,
      correct_answer: correctAnswerDisplay,
      is_correct: isCorrect,
      marks_obtained: Math.round(marksObtained * 100) / 100,
    };
  });

  const finalScore = Math.round(score * 100) / 100;
  const finalTotalPossible = Math.round(totalPossible * 100) / 100;

  return {
    id: 'res-' + Date.now(),
    student_id: student.student_id,
    student_name: student.name,
    roll: student.roll,
    course: student.course,
    score: finalScore,
    total_possible_score: finalTotalPossible,
    total_questions: examStates.length,
    correct_count: correctCount,
    wrong_count: wrongCount,
    submitted_at: new Date().toISOString(),
    answers: studentAnswers,
    questions: examStates.map((s) => s.question),
  };
}
