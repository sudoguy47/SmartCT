import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Clock, AlertTriangle, ArrowLeft, ArrowRight, CheckCircle2, Send, ShieldAlert, XOctagon, Maximize2, Sparkles } from 'lucide-react';
import { Student, ExamQuestionState, ExamResult } from '../../types';
import { generateExamSession, gradeExam } from '../../utils/examUtils';
import { storageService, subscribeStorage } from '../../services/storageService';
import { requestFullscreenMode, checkIsFullscreen } from '../../utils/fullscreenUtils';
import { inputValidator } from '../../services/inputValidator';

interface ExamRunnerProps {
  student: Student;
  onFinishExam: (result: ExamResult) => void;
}

export const ExamRunner: React.FC<ExamRunnerProps> = ({ student, onFinishExam }) => {
  const navigate = useNavigate();
  const [examStates, setExamStates] = useState<ExamQuestionState[]>([]);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [userAnswers, setUserAnswers] = useState<Record<string, string>>({});
  const [timeLeft, setTimeLeft] = useState<number>(() => storageService.getExamDuration() * 60);
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Anti-Cheating & Time Expiration States
  const [warningsCount, setWarningsCount] = useState(0);
  const [showWarningModal, setShowWarningModal] = useState(false);
  const [warningMessage, setWarningMessage] = useState('');
  const [isTerminated, setIsTerminated] = useState(false);
  const [terminationReason, setTerminationReason] = useState('');
  const [isTimeExpired, setIsTimeExpired] = useState(false);
  const [isFullscreenState, setIsFullscreenState] = useState<boolean>(() => checkIsFullscreen());

  // Stable refs — always hold the latest values so event-driven closures never go stale
  const hasAutoSubmittedRef = useRef(false);
  const isFinishedRef = useRef(false);
  const isSubmittingRef = useRef(false);
  const examStatesRef = useRef<ExamQuestionState[]>([]);
  const userAnswersRef = useRef<Record<string, string>>({});
  const onFinishExamRef = useRef(onFinishExam);
  const studentRef = useRef(student);

  // Question navigator scroll ref (mobile horizontal scroll)
  const qNavRef = useRef<HTMLDivElement>(null);

  // Keep refs in sync with latest state/props
  useEffect(() => { examStatesRef.current = examStates; }, [examStates]);
  useEffect(() => { userAnswersRef.current = userAnswers; }, [userAnswers]);
  useEffect(() => { onFinishExamRef.current = onFinishExam; }, [onFinishExam]);
  useEffect(() => { studentRef.current = student; }, [student]);

  // Auto-scroll question navigator to keep current question visible
  useEffect(() => {
    if (!qNavRef.current) return;
    const btn = qNavRef.current.children[currentIndex] as HTMLButtonElement;
    if (btn) {
      btn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  }, [currentIndex]);

  // ─── handleFinalSubmission defined EARLY so useEffect closures below can reference it ───
  const handleFinalSubmission = useRef((isAutoSubmit = false) => {
    if (isSubmittingRef.current || isFinishedRef.current) return;
    isSubmittingRef.current = true;
    isFinishedRef.current = true;
    setIsSubmitting(true);

    const result = gradeExam(studentRef.current, examStatesRef.current, userAnswersRef.current);
    storageService.saveResult(result);
    storageService.endExamSession(studentRef.current.student_id);
    storageService.clearPersistedStudent();

    setTimeout(() => {
      onFinishExamRef.current(result);
    }, 1200);
  });

  // Initialize exam session on mount and start active session
  useEffect(() => {
    if (storageService.getExamStatus() === 'closed') {
      storageService.endExamSession(student.student_id);
      storageService.clearPersistedStudent();
      navigate('/');
      return;
    }



    const existing = storageService.getResultForStudent(student.student_id);
    if (existing) {
      onFinishExamRef.current(existing);
      return;
    }


    window.history.pushState(null, '', window.location.href);
    const handlePopState = () => {
      window.history.pushState(null, '', window.location.href);
    };
    window.addEventListener('popstate', handlePopState);

    storageService.savePersistedStudent(student);

    const questions = storageService.getQuestions();
    const sessionStates = generateExamSession(questions);
    setExamStates(sessionStates);
    examStatesRef.current = sessionStates;

    const allSessions = storageService.getActiveSessions();
    const existingSession = allSessions.find((s) => s.student_id === student.student_id);
    const isReconnect = !!(existingSession && existingSession.status !== 'Submitted' && existingSession.status !== 'Terminated');

    const session = storageService.startExamSession(student, isReconnect);
    if (session) {
      setWarningsCount(session.violations_count || 0);
    }

    return () => {
      window.removeEventListener('popstate', handlePopState);
      if (!isFinishedRef.current && !hasAutoSubmittedRef.current) {
        storageService.updateSessionStatus(student.student_id, 'Disconnected');
      }
    };
  }, [student]);

  // Heartbeat: update last_active every 5s
  useEffect(() => {
    const heartbeat = setInterval(() => {
      if (!isFinishedRef.current && !hasAutoSubmittedRef.current) {
        storageService.updateHeartbeat(student.student_id);
      }
    }, 5000);
    return () => clearInterval(heartbeat);
  }, [student]);

  // Anti-Cheating Event Detection Engine
  const wasFullscreenRef = useRef<boolean>(checkIsFullscreen());

  useEffect(() => {
    let lastFocusEventTime = 0;
    wasFullscreenRef.current = checkIsFullscreen();

    const processViolation = (type: any, customMsg?: string) => {
      if (hasAutoSubmittedRef.current || isFinishedRef.current) return;

      const { session, forceTerminated } = storageService.reportCheatViolation(
        student.student_id,
        type,
        customMsg
      );
      if (!session) return;

      const newCount = session.violations_count;
      setWarningsCount(newCount);

      const acMode = storageService.getAntiCheatMode();
      const isWarningEvent = type === 'TAB_SWITCH' || type === 'WINDOW_BLUR' || type === 'FULLSCREEN_EXIT';

      if (forceTerminated) {
        hasAutoSubmittedRef.current = true;
        setIsTerminated(true);
        setTerminationReason('Exceeded maximum anti-cheating tab-switch limit (3/3)');
        handleFinalSubmission.current(true);
      } else if (isWarningEvent) {
        const modeNotice =
          acMode === 'auto'
            ? `(Warning ${newCount} of 3). Switching tabs or exiting fullscreen 3 times will result in automatic exam termination.`
            : `(Warning #${newCount} - Manual Monitoring Mode). This violation has been logged and reported to the Exam Administrator in real-time.`;
        setWarningMessage(`Tab switch or fullscreen exit detected! ${modeNotice}`);
        setShowWarningModal(true);
      }
    };

    const checkFullscreenState = () => {
      const isFullscreen = checkIsFullscreen();
      setIsFullscreenState(isFullscreen);

      if (isFullscreen) {
        wasFullscreenRef.current = true;
      } else if (wasFullscreenRef.current) {
        wasFullscreenRef.current = false;
        processViolation('FULLSCREEN_EXIT', 'Fullscreen mode exited by student');
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        processViolation('TAB_SWITCH');
      } else {
        lastFocusEventTime = Date.now();
        processViolation('WINDOW_FOCUS', 'Window regained focus / tab made visible');
      }
    };

    const handleWindowBlur = () => {
      if (!document.hidden) {
        processViolation('WINDOW_BLUR');
      }
    };

    const handleWindowFocus = () => {
      if (!document.hidden) {
        if (Date.now() - lastFocusEventTime < 100) return;
        lastFocusEventTime = Date.now();
        processViolation('WINDOW_FOCUS', 'Window regained focus');
      }
    };

    const handleFullscreenChange = () => {
      checkFullscreenState();
    };

    const handleResize = () => {
      checkFullscreenState();
    };

    const handlePageHide = () => {
      if (!document.hidden) {
        processViolation('WINDOW_BLUR', 'Page hidden or app backgrounded');
      }
    };

    const handleBeforeUnload = () => {
      if (!isFinishedRef.current && !hasAutoSubmittedRef.current) {
        storageService.reportCheatViolation(student.student_id, 'PAGE_REFRESH', 'Page refresh / tab close initiated');
        storageService.updateSessionStatus(student.student_id, 'Disconnected');
      }
    };

    // Copy, Cut, Paste and Context Menu Prevention
    const handleCopyCutPaste = (e: Event) => {
      e.preventDefault();
      processViolation('COPY_PASTE_ATTEMPT', `Copy/Cut/Paste action blocked (${e.type})`);
      setWarningMessage('Copying, cutting, and pasting are strictly disabled during the examination.');
      setShowWarningModal(true);
    };

    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };

    // Screenshot & Shortcut Prevention (PrintScreen, Ctrl+P, Ctrl+C/V/X, Win+Shift+S, F12)
    const handleKeyDown = (e: KeyboardEvent) => {
      const isCmdOrCtrl = e.ctrlKey || e.metaKey;
      const key = e.key ? e.key.toLowerCase() : '';

      // Block PrintScreen key
      if (e.key === 'PrintScreen' || e.code === 'PrintScreen') {
        e.preventDefault();
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          navigator.clipboard.writeText('').catch(() => {});
        }
        processViolation('SCREENSHOT_ATTEMPT', 'PrintScreen key pressed');
        setWarningMessage('Screenshots are strictly prohibited during the examination.');
        setShowWarningModal(true);
        return;
      }

      // Block Ctrl+P / Cmd+P (Print)
      if (isCmdOrCtrl && key === 'p') {
        e.preventDefault();
        processViolation('SCREENSHOT_ATTEMPT', 'Print shortcut (Ctrl/Cmd+P) blocked');
        setWarningMessage('Printing exam materials is disabled.');
        setShowWarningModal(true);
        return;
      }

      // Block Copy/Paste/Cut/SelectAll shortcuts (Ctrl+C, Ctrl+V, Ctrl+X, Ctrl+A, Ctrl+U, Ctrl+S)
      if (isCmdOrCtrl && (key === 'c' || key === 'v' || key === 'x' || key === 'a' || key === 'u' || key === 's')) {
        e.preventDefault();
        processViolation('COPY_PASTE_ATTEMPT', `Keyboard shortcut blocked (Ctrl/Cmd+${key.toUpperCase()})`);
        setWarningMessage('Keyboard shortcuts for copying, pasting, or saving are disabled.');
        setShowWarningModal(true);
        return;
      }

      // Block Screenshot & DevTools shortcuts (Win+Shift+S, Cmd+Shift+3/4/5, Ctrl+Shift+S/I/J, F12)
      if (
        (isCmdOrCtrl && e.shiftKey && (key === 's' || key === 'i' || key === 'j')) ||
        (e.metaKey && e.shiftKey && (key === '3' || key === '4' || key === '5')) ||
        e.key === 'F12'
      ) {
        e.preventDefault();
        processViolation('SCREENSHOT_ATTEMPT', 'Screenshot/Inspect shortcut blocked');
        setWarningMessage('Screenshot and Developer Tool shortcuts are disabled.');
        setShowWarningModal(true);
        return;
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'PrintScreen' || e.code === 'PrintScreen') {
        e.preventDefault();
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          navigator.clipboard.writeText('').catch(() => {});
        }
      }
    };

    // Attach listeners across desktop and mobile browsers (standard & WebKit)
    window.addEventListener('visibilitychange', handleVisibilityChange);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleWindowBlur);
    window.addEventListener('focus', handleWindowFocus);
    window.addEventListener('pagehide', handlePageHide);

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('webkitfullscreenchange', handleFullscreenChange);
    document.addEventListener('mozfullscreenchange', handleFullscreenChange);
    document.addEventListener('MSFullscreenChange', handleFullscreenChange);
    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleResize);

    window.addEventListener('beforeunload', handleBeforeUnload);

    window.addEventListener('copy', handleCopyCutPaste);
    window.addEventListener('cut', handleCopyCutPaste);
    window.addEventListener('paste', handleCopyCutPaste);
    window.addEventListener('contextmenu', handleContextMenu);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    // 1-second fallback poller to reliably detect fullscreen exit on mobile webviews/browsers
    const poller = setInterval(() => {
      checkFullscreenState();
    }, 1000);

    return () => {
      clearInterval(poller);

      window.removeEventListener('visibilitychange', handleVisibilityChange);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('focus', handleWindowFocus);
      window.removeEventListener('pagehide', handlePageHide);

      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', handleFullscreenChange);
      document.removeEventListener('mozfullscreenchange', handleFullscreenChange);
      document.removeEventListener('MSFullscreenChange', handleFullscreenChange);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);

      window.removeEventListener('beforeunload', handleBeforeUnload);

      window.removeEventListener('copy', handleCopyCutPaste);
      window.removeEventListener('cut', handleCopyCutPaste);
      window.removeEventListener('paste', handleCopyCutPaste);
      window.removeEventListener('contextmenu', handleContextMenu);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [student]);


  // Listen for Admin Stop/Terminate Commands
  useEffect(() => {
    const checkSessionStatus = () => {
      if (hasAutoSubmittedRef.current || isFinishedRef.current) return;
      const sessions = storageService.getActiveSessions();
      const mySession = sessions.find((s) => s.student_id === student.student_id);

      if (mySession && (mySession.status === 'Terminated' || mySession.terminated_by_admin)) {
        hasAutoSubmittedRef.current = true;
        setIsTerminated(true);
        setTerminationReason(
          mySession.terminated_by_admin
            ? 'Exam was forcibly stopped by the Exam Administrator.'
            : 'Exam was terminated due to anti-cheating policy enforcement.'
        );
        handleFinalSubmission.current(true);
      }
    };

    const unsubscribe = subscribeStorage(checkSessionStatus);
    const interval = setInterval(checkSessionStatus, 1500);

    return () => {
      unsubscribe();
      clearInterval(interval);
    };
  }, [student]);

  const calculateRemainingSeconds = (): number => {
    const sessions = storageService.getActiveSessions();
    const mySession = sessions.find((s) => s.student_id === student.student_id);
    if (!mySession) return storageService.getExamDuration() * 60;

    const startedTime = new Date(mySession.started_at).getTime();
    const durationMins = mySession.duration_minutes || storageService.getExamDuration();
    const extraMins = mySession.extra_minutes || 0;
    const totalAllowedMs = (durationMins + extraMins) * 60 * 1000;
    const targetEndTime = startedTime + totalAllowedMs;
    const remainingMs = targetEndTime - Date.now();

    return Math.max(0, Math.floor(remainingMs / 1000));
  };

  // Timer Countdown Effect
  useEffect(() => {
    if (examStates.length === 0) return;

    const updateTimer = () => {
      const remaining = calculateRemainingSeconds();
      setTimeLeft(remaining);

      if (remaining <= 0 && !hasAutoSubmittedRef.current && !isFinishedRef.current) {
        hasAutoSubmittedRef.current = true;
        setIsTimeExpired(true);
        handleFinalSubmission.current(true);
      }
    };

    updateTimer();
    const timer = setInterval(updateTimer, 1000);
    const unsubscribe = subscribeStorage(updateTimer);

    return () => {
      clearInterval(timer);
      unsubscribe();
    };
  }, [examStates, student]);

  const handleAnswerSelect = (questionId: string, answerValue: string) => {
    const sanitizedAnswer = inputValidator.validateStudentAnswer(answerValue);
    setUserAnswers((prev) => ({
      ...prev,
      [questionId]: sanitizedAnswer,
    }));
  };

  const handleAutoFillDemoAnswers = () => {
    const filled: Record<string, string> = { ...userAnswers };
    examStates.forEach((es) => {
      const q = es.question;
      if (q.type === 'mcq') {
        const opts: ('A' | 'B' | 'C' | 'D')[] = ['A', 'B', 'C', 'D'];
        filled[q.id] = opts[Math.floor(Math.random() * opts.length)];
      } else if (q.type === 'fill_in_blank') {
        if (q.accepted_answers && q.accepted_answers.length > 0) {
          filled[q.id] = q.accepted_answers[Math.floor(Math.random() * q.accepted_answers.length)];
        } else {
          filled[q.id] = 'sample answer';
        }
      }
    });
    setUserAnswers(filled);
  };

  const handleFinalSubmissionClick = (isAutoSubmit = false) => {
    handleFinalSubmission.current(isAutoSubmit);
  };

  if (examStates.length === 0) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-semibold text-zinc-400">Generating randomized question paper...</p>
        </div>
      </div>
    );
  }

  const currentExamState = examStates[currentIndex];
  const currentQ = currentExamState.question;
  const answeredCount = Object.keys(userAnswers).filter((k) => userAnswers[k]?.trim() !== '').length;

  // Format time mm:ss
  const minutes = Math.floor(timeLeft / 60);
  const seconds = timeLeft % 60;
  const formattedTime = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  const isTimeCritical = timeLeft < 180;

  const goToPrev = () => setCurrentIndex((prev) => Math.max(0, prev - 1));
  const goToNext = () => setCurrentIndex((prev) => Math.min(examStates.length - 1, prev + 1));
  const isFirst = currentIndex === 0;
  const isLast = currentIndex === examStates.length - 1;
  const isCurrentAnswered = !!(userAnswers[currentQ.id]?.trim());

  return (
    /* Add pb-24 to avoid content being hidden behind the fixed bottom bar */
    <div className="max-w-5xl mx-auto px-3 sm:px-4 py-3 sm:py-5 pb-24 lg:pb-6 select-none no-select">

      {/* ─── Compact Sticky Header ─── */}
      <div className="bg-zinc-900/95 backdrop-blur-xl rounded-2xl border border-zinc-800/80 px-3 py-2.5 sm:px-5 sm:py-3 shadow-2xl mb-3 sticky top-14 z-30 flex items-center justify-between gap-2">
        {/* Left: Anti-cheat + Name */}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span
              className={`text-[9px] sm:text-[10px] font-bold px-2 py-0.5 rounded-full border flex items-center gap-1 shrink-0 ${
                warningsCount === 0
                  ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                  : 'bg-rose-500/10 text-rose-400 border-rose-500/20 animate-pulse'
              }`}
            >
              <ShieldAlert className="w-3 h-3" /> {warningsCount}/3
            </span>
            <span className="text-xs sm:text-sm font-bold text-zinc-100 truncate">{student.name}</span>
          </div>
          <p className="text-[10px] text-zinc-500 font-mono truncate mt-0.5">
            ID: {student.student_id}
          </p>
        </div>

        {/* Right: Fullscreen control, Auto-Fill Demo & Timer */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {student.student_id.startsWith('DEMO-') && (
            <button
              type="button"
              onClick={handleAutoFillDemoAnswers}
              className="px-2.5 py-1.5 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300 hover:bg-amber-500/25 text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer active:scale-[0.97]"
              title="Instantly select random answers for testing"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-400 fill-amber-400 shrink-0" />
              <span className="hidden sm:inline">Auto-Fill Answers</span>
              <span className="sm:hidden">Fill</span>
            </button>
          )}

          <button
            type="button"
            id="runner-force-fullscreen-btn"
            onClick={async () => {
              await requestFullscreenMode();
            }}
            className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
              isFullscreenState
                ? 'bg-zinc-950/80 border-zinc-800 text-zinc-400 hover:text-zinc-200'
                : 'bg-purple-600/20 border-purple-500/40 text-purple-300 hover:bg-purple-600/30 animate-pulse'
            }`}
            title={isFullscreenState ? 'Fullscreen Mode Active' : 'Click to Force Fullscreen'}
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{isFullscreenState ? 'Fullscreen' : 'Force Fullscreen'}</span>
          </button>

          <div
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border font-mono font-bold shrink-0 transition-all ${
              isTimeCritical
                ? 'bg-rose-500/10 border-rose-500/30 text-rose-300 animate-pulse'
                : 'bg-zinc-950/80 border-zinc-800 text-blue-400'
            }`}
          >
            <Clock className={`w-3.5 h-3.5 ${isTimeCritical ? 'text-rose-400' : 'text-blue-400'}`} />
            <span className="text-sm sm:text-base tabular-nums">{formattedTime}</span>
          </div>
        </div>
      </div>

      {/* Fullscreen Warning Banner if exited */}
      {!isFullscreenState && !isFinishedRef.current && (
        <div className="mb-3 p-3 bg-amber-500/15 border border-amber-500/30 rounded-2xl text-amber-200 text-xs flex items-center justify-between gap-3 animate-in fade-in">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            <span><strong>Fullscreen Inactive:</strong> Please re-enter fullscreen mode to prevent security violations.</span>
          </div>
          <button
            onClick={async () => {
              await requestFullscreenMode();
            }}
            className="bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold px-3 py-1.5 rounded-xl text-xs flex items-center gap-1.5 shrink-0 cursor-pointer shadow-md"
          >
            <Maximize2 className="w-3.5 h-3.5" /> Force Full Screen
          </button>
        </div>
      )}

      {/* ─── Mobile: Horizontal Question Navigator ─── */}
      <div className="lg:hidden mb-3">
        <div className="flex items-center justify-between mb-1.5 px-0.5">
          <p className="text-[11px] text-zinc-400 font-medium">
            Questions — <span className="text-blue-400 font-bold">{answeredCount}</span>/{examStates.length} answered
          </p>
          <p className="text-[11px] text-zinc-500">Scroll to navigate</p>
        </div>
        <div
          ref={qNavRef}
          className="flex gap-1.5 overflow-x-auto scrollbar-hidden py-1"
        >
          {examStates.map((st, idx) => {
            const isCurrent = idx === currentIndex;
            const isAnswered = !!(userAnswers[st.question.id]?.trim());

            return (
              <button
                key={st.question.id}
                onClick={() => setCurrentIndex(idx)}
                className={`w-9 h-9 rounded-xl text-xs font-bold transition-all flex items-center justify-center relative shrink-0 cursor-pointer ${
                  isCurrent
                    ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/30 ring-2 ring-blue-400/50'
                    : isAnswered
                    ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/40'
                    : 'bg-zinc-900 text-zinc-400 border border-zinc-800'
                }`}
              >
                {idx + 1}
                {isAnswered && !isCurrent && (
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 absolute bottom-1 right-1" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* ─── Main Content Grid ─── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">

        {/* Question Card */}
        <div className="lg:col-span-2">
          <div className="bg-zinc-900/60 backdrop-blur-xl rounded-2xl sm:rounded-3xl border border-zinc-800/80 p-4 sm:p-7 shadow-2xl">

            {/* Question Meta */}
            <div className="flex items-center justify-between gap-2 mb-4 pb-3 border-b border-zinc-800/80">
              <span className="text-xs font-semibold px-3 py-1 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-400 shrink-0">
                Q {currentIndex + 1} / {examStates.length}
              </span>
              <div className="flex items-center gap-1.5 flex-wrap justify-end">
                <span className="text-[11px] font-medium text-zinc-400 bg-zinc-800/60 px-2 py-0.5 rounded-lg border border-zinc-700/50 truncate max-w-[120px] sm:max-w-none">
                  {currentQ.topic || 'General'}
                </span>
                <span className="text-[11px] font-medium text-zinc-400 bg-zinc-800/60 px-2 py-0.5 rounded-lg border border-zinc-700/50 shrink-0">
                  {currentQ.marks ?? 0.5} Mark{(currentQ.marks ?? 0.5) === 1 ? '' : 's'}
                </span>
              </div>
            </div>

            {/* Question Text */}
            <h3 className="text-base sm:text-xl font-bold text-zinc-100 leading-snug mb-5 tracking-tight">
              {currentQ.question}
            </h3>

            {/* Answer Controls */}
            {currentQ.type === 'mcq' ? (
              <div className="space-y-2.5">
                {currentExamState.shuffled_options?.map((option, idx) => {
                  const isSelected = userAnswers[currentQ.id] === option.key;
                  const optionLetter = String.fromCharCode(65 + idx);

                  return (
                    <button
                      key={option.key}
                      onClick={() => handleAnswerSelect(currentQ.id, option.key)}
                      className={`w-full text-left rounded-xl border text-sm transition-all flex items-start gap-3 cursor-pointer active:scale-[0.99] ${
                        isSelected
                          ? 'bg-blue-600/15 border-blue-500 text-zinc-100 font-semibold shadow-lg shadow-blue-500/10'
                          : 'bg-zinc-950/60 border-zinc-800 text-zinc-300 hover:bg-zinc-800/60 hover:border-zinc-700'
                      }`}
                      style={{ padding: '14px 16px' }}
                    >
                      <span
                        className={`w-7 h-7 rounded-xl text-xs font-bold flex items-center justify-center shrink-0 border transition-all ${
                          isSelected
                            ? 'bg-blue-600 text-white border-blue-500'
                            : 'bg-zinc-800/80 text-zinc-400 border-zinc-700'
                        }`}
                      >
                        {optionLetter}
                      </span>
                      <span className="leading-relaxed pt-0.5">{option.text}</span>
                    </button>
                  );
                })}
              </div>
            ) : (
              /* Fill in the Blank */
              <div className="space-y-3 bg-zinc-950/60 p-4 rounded-xl border border-zinc-800">
                <label htmlFor="fill-blank-input" className="block text-xs font-semibold text-zinc-300">
                  Type your answer below:
                </label>
                <input
                  id="fill-blank-input"
                  type="text"
                  value={userAnswers[currentQ.id] || ''}
                  onChange={(e) => handleAnswerSelect(currentQ.id, e.target.value)}
                  placeholder="Enter answer here..."
                  className="w-full border border-zinc-800 rounded-xl bg-zinc-900 text-zinc-100 placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent font-mono"
                  style={{ fontSize: '16px', padding: '12px 14px' }}
                  autoComplete="off"
                />
                <p className="text-xs text-zinc-500">
                  Answers are evaluated automatically (case-insensitive).
                </p>
              </div>
            )}

            {/* Desktop Pagination (hidden on mobile, replaced by fixed bottom bar) */}
            <div className="hidden lg:flex items-center justify-between gap-3 mt-7 pt-4 border-t border-zinc-800/80">
              <button
                onClick={goToPrev}
                disabled={isFirst}
                className="px-4 py-2.5 rounded-xl border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-white font-semibold text-xs disabled:opacity-30 disabled:cursor-not-allowed flex items-center gap-1.5 transition-all cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" /> Previous
              </button>

              <span className="text-xs text-zinc-500 font-mono font-medium">
                {currentIndex + 1} / {examStates.length}
              </span>

              {!isLast ? (
                <button
                  onClick={goToNext}
                  className="px-4 py-2.5 rounded-xl bg-zinc-100 hover:bg-white text-zinc-900 font-bold text-xs flex items-center gap-1.5 transition-all cursor-pointer shadow-md"
                >
                  Next <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  onClick={() => setShowSubmitModal(true)}
                  className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs flex items-center gap-1.5 transition-all shadow-lg shadow-blue-600/30 cursor-pointer"
                >
                  Submit Exam <Send className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Mobile: Status nudge when answered */}
          {isCurrentAnswered && (
            <div className="lg:hidden mt-2 flex items-center gap-1.5 px-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              <span className="text-[11px] text-emerald-400 font-medium">Answer recorded</span>
            </div>
          )}
        </div>

        {/* Desktop Right Sidebar: Question Navigator */}
        <div className="hidden lg:block lg:col-span-1 bg-zinc-900/60 backdrop-blur-xl rounded-3xl border border-zinc-800/80 p-5 sm:p-6 shadow-2xl space-y-4 sticky top-20">
          <div>
            <h4 className="text-base font-bold text-zinc-100 mb-1">Question Navigator</h4>
            <p className="text-xs text-zinc-400">
              Answered: <strong className="text-blue-400 font-bold">{answeredCount}</strong> / {examStates.length}
            </p>
          </div>

          <div className="grid grid-cols-5 gap-2">
            {examStates.map((st, idx) => {
              const isCurrent = idx === currentIndex;
              const isAnswered = !!(userAnswers[st.question.id]?.trim());

              return (
                <button
                  key={st.question.id}
                  onClick={() => setCurrentIndex(idx)}
                  className={`w-full aspect-square rounded-xl text-xs font-bold transition-all flex items-center justify-center relative cursor-pointer ${
                    isCurrent
                      ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/30 ring-2 ring-blue-400'
                      : isAnswered
                      ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/40'
                      : 'bg-zinc-950/80 text-zinc-400 border border-zinc-800 hover:bg-zinc-800 hover:text-zinc-100'
                  }`}
                >
                  {idx + 1}
                  {isAnswered && !isCurrent && (
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 absolute bottom-1 right-1" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Legend */}
          <div className="space-y-2 pt-3.5 border-t border-zinc-800/80 text-xs text-zinc-400 font-medium">
            <div className="flex items-center gap-2"><span className="w-3.5 h-3.5 rounded-lg bg-blue-600 shrink-0" /> Current Question</div>
            <div className="flex items-center gap-2"><span className="w-3.5 h-3.5 rounded-lg bg-emerald-500/20 border border-emerald-500/40 shrink-0" /> Answered</div>
            <div className="flex items-center gap-2"><span className="w-3.5 h-3.5 rounded-lg bg-zinc-950 border border-zinc-800 shrink-0" /> Unanswered</div>
          </div>

          <button
            onClick={() => setShowSubmitModal(true)}
            className="w-full mt-3 bg-blue-600 hover:bg-blue-500 text-white font-bold py-3.5 px-4 rounded-xl text-xs transition-all shadow-lg shadow-blue-600/25 flex items-center justify-center gap-2 cursor-pointer"
          >
            <Send className="w-4 h-4" /> Submit Exam
          </button>
        </div>
      </div>

      {/* ─── Mobile Fixed Bottom Navigation Bar (Elevated Floating Bar) ─── */}
      <div className="lg:hidden fixed bottom-4 left-3 right-3 z-40 bg-zinc-900/95 backdrop-blur-xl border border-zinc-800/90 rounded-2xl p-2.5 shadow-2xl max-w-lg mx-auto">
        <div className="flex items-center gap-2 max-w-lg mx-auto">
          {/* Previous */}
          <button
            onClick={goToPrev}
            disabled={isFirst}
            className="w-11 h-11 rounded-xl border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 flex items-center justify-center disabled:opacity-30 disabled:cursor-not-allowed transition-all cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          {/* Center: Submit or Next */}
          {isLast ? (
            <button
              onClick={() => setShowSubmitModal(true)}
              className="flex-1 h-11 rounded-xl bg-blue-600 hover:bg-blue-500 active:bg-blue-700 text-white font-bold text-sm flex items-center justify-center gap-2 transition-all shadow-lg shadow-blue-600/30 cursor-pointer"
            >
              <Send className="w-4 h-4" /> Submit Exam
            </button>
          ) : (
            <button
              onClick={goToNext}
              className="flex-1 h-11 rounded-xl bg-zinc-100 hover:bg-white active:bg-zinc-200 text-zinc-900 font-bold text-sm flex items-center justify-center gap-2 transition-all shadow-md cursor-pointer"
            >
              Next <ArrowRight className="w-4 h-4" />
            </button>
          )}

          {/* Quick submit always accessible */}
          {!isLast && (
            <button
              onClick={() => setShowSubmitModal(true)}
              className="w-11 h-11 rounded-xl border border-blue-500/30 bg-blue-500/10 text-blue-400 hover:bg-blue-500/20 flex items-center justify-center transition-all cursor-pointer shrink-0"
              title="Submit Exam"
            >
              <Send className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* ─── Confirmation Submit Modal ─── */}
      {showSubmitModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-3xl w-full sm:max-w-md p-5 sm:p-7 shadow-2xl space-y-4 animate-slide-up">
            <div className="w-12 h-12 rounded-2xl bg-blue-500/10 border border-blue-500/20 text-blue-400 flex items-center justify-center mx-auto">
              <Send className="w-6 h-6" />
            </div>

            <div className="text-center">
              <h3 className="text-xl font-bold text-zinc-100">Submit Examination?</h3>
              <p className="text-xs text-zinc-400 mt-1">
                You have answered <strong className="text-zinc-200">{answeredCount}</strong> out of{' '}
                <strong>{examStates.length}</strong> questions.
              </p>
              {answeredCount < examStates.length && (
                <div className="mt-3 p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-200 text-xs flex items-center gap-2.5 text-left">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>
                    You still have {examStates.length - answeredCount} unanswered question(s).
                  </span>
                </div>
              )}
            </div>

            <div className="flex items-center gap-3 pt-1">
              <button
                onClick={() => setShowSubmitModal(false)}
                className="flex-1 py-3.5 border border-zinc-800 hover:bg-zinc-800 text-zinc-300 font-semibold text-sm rounded-xl transition-all cursor-pointer"
              >
                Return to Exam
              </button>
              <button
                onClick={() => handleFinalSubmissionClick(false)}
                disabled={isSubmitting}
                className="flex-1 py-3.5 bg-blue-600 hover:bg-blue-500 text-white font-bold text-sm rounded-xl transition-all shadow-lg shadow-blue-600/30 flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                {isSubmitting ? 'Grading...' : 'Yes, Submit Now'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── Anti-Cheating Warning Modal ─── */}
      {showWarningModal && !isTerminated && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-zinc-900 border-2 border-amber-500/80 rounded-3xl w-full sm:max-w-md p-5 sm:p-7 shadow-2xl space-y-4 animate-slide-up text-center">
            <div className="w-14 h-14 rounded-2xl bg-amber-500/20 border border-amber-500/40 text-amber-400 flex items-center justify-center mx-auto animate-bounce">
              <ShieldAlert className="w-8 h-8 text-amber-400" />
            </div>

            <div className="space-y-1.5">
              <span className="text-[10px] font-extrabold uppercase tracking-widest text-amber-400 bg-amber-500/10 px-2.5 py-1 rounded-full border border-amber-500/20">
                Violation Warning ({warningsCount}/3)
              </span>
              <h3 className="text-lg font-extrabold text-zinc-100">Tab Switch Detected!</h3>
              <p className="text-xs text-zinc-300 leading-relaxed font-medium">
                {warningMessage}
              </p>
            </div>

            <div className="p-3 bg-zinc-950/80 rounded-xl border border-zinc-800 text-[11px] text-zinc-400 font-mono text-left">
              • Event Logged: <strong className="text-zinc-200">{new Date().toLocaleTimeString()}</strong><br />
              • Real-time Alert Sent to Admin Control Center
            </div>

            <button
              onClick={async () => {
                if (!checkIsFullscreen()) {
                  await requestFullscreenMode();
                }
                setShowWarningModal(false);
              }}
              className="w-full py-3.5 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-extrabold text-xs rounded-xl transition-all shadow-lg shadow-amber-500/25 cursor-pointer uppercase tracking-wider flex items-center justify-center gap-2"
            >
              <Maximize2 className="w-4 h-4" />
              Re-enter Full Screen &amp; Resume Exam
            </button>
          </div>
        </div>
      )}

      {/* ─── Time Expired Overlay ─── */}
      {isTimeExpired && !isTerminated && (
        <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-xl flex items-center justify-center p-4">
          <div className="bg-zinc-900 border-2 border-amber-500 rounded-3xl max-w-sm w-full p-6 sm:p-8 shadow-2xl space-y-5 text-center animate-slide-up">
            <div className="w-16 h-16 rounded-2xl bg-amber-500/20 border border-amber-500/40 text-amber-400 flex items-center justify-center mx-auto animate-pulse">
              <Clock className="w-9 h-9 text-amber-400" />
            </div>
            <div className="space-y-2">
              <span className="text-[10px] font-extrabold uppercase tracking-widest text-amber-400 bg-amber-500/10 px-3 py-1 rounded-full border border-amber-500/30">
                Time Limit Reached
              </span>
              <h3 className="text-2xl font-black text-zinc-100">Time Has Expired!</h3>
              <p className="text-xs text-amber-300/90 leading-relaxed font-medium bg-amber-500/10 p-3 rounded-xl border border-amber-500/20">
                Your answers are being automatically submitted for evaluation.
              </p>
            </div>
            <div className="w-6 h-6 border-2 border-amber-500 border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-xs font-mono text-zinc-500">Grading and redirecting to results page...</p>
          </div>
        </div>
      )}

      {/* ─── Force Terminated Overlay ─── */}
      {isTerminated && (
        <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-xl flex items-center justify-center p-4">
          <div className="bg-zinc-900 border-2 border-rose-600 rounded-3xl max-w-sm w-full p-6 sm:p-8 shadow-2xl space-y-5 text-center animate-slide-up">
            <div className="w-16 h-16 rounded-2xl bg-rose-500/20 border border-rose-500/40 text-rose-400 flex items-center justify-center mx-auto animate-pulse">
              <XOctagon className="w-10 h-10 text-rose-500" />
            </div>
            <div className="space-y-2">
              <span className="text-[10px] font-extrabold uppercase tracking-widest text-rose-400 bg-rose-500/10 px-3 py-1 rounded-full border border-rose-500/30">
                Exam Session Terminated
              </span>
              <h3 className="text-2xl font-black text-zinc-100">Examination Stopped</h3>
              <p className="text-xs text-rose-300/90 leading-relaxed font-medium bg-rose-500/10 p-3 rounded-xl border border-rose-500/20">
                {terminationReason || 'Your exam was terminated due to anti-cheating rule violations.'}
              </p>
            </div>
            <p className="text-xs text-zinc-400">
              Your answers have been automatically saved and submitted.
            </p>
            <div className="w-6 h-6 border-2 border-rose-500 border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-xs font-mono text-zinc-500">Redirecting to exam results page...</p>
          </div>
        </div>
      )}
    </div>
  );
};
