import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Search, UserCheck, AlertCircle, ArrowRight, CheckCircle2, History, Clock, FileText, Lock, X, Maximize2, ShieldCheck, ShieldAlert, Sparkles, RefreshCw } from 'lucide-react';
import { Student, ExamResult, ExamStatus } from '../../types';
import { storageService, subscribeStorage } from '../../services/storageService';
import { abuseProtectionService } from '../../services/abuseProtectionService';
import { inputValidator } from '../../services/inputValidator';
import { requestFullscreenMode, checkIsFullscreen } from '../../utils/fullscreenUtils';
import { createAndSaveDemoStudent } from '../../utils/demoUtils';

interface StudentPortalProps {
  onStartExam: (student: Student) => void;
  onViewResult: (result: ExamResult) => void;
}

export const StudentPortal: React.FC<StudentPortalProps> = ({ onStartExam, onViewResult }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const [studentIdInput, setStudentIdInput] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [foundStudent, setFoundStudent] = useState<Student | null>(null);
  const [existingResult, setExistingResult] = useState<ExamResult | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  
  // Anti-Bot & Abuse Defense States
  const [formMountedAt] = useState<number>(() => Date.now());
  const [honeypotTrap, setHoneypotTrap] = useState<string>('');
  const [rateLimitCooldown, setRateLimitCooldown] = useState<number>(0);

  // Fullscreen state
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() => checkIsFullscreen());

  // Live Exam Permission, Duration & Results Publishing states
  const [examStatus, setExamStatus] = useState<ExamStatus>(() => storageService.getExamStatus());
  const [examDuration, setExamDuration] = useState<number>(() => storageService.getExamDuration());
  const [resultsPublished, setResultsPublished] = useState<boolean>(() => storageService.getResultsPublished());

  const handleLaunchDemo = () => {
    if (!storageService.getDemoExamOpen()) {
      setErrorMsg('Demo exam mode is currently closed by the administrator.');
      return;
    }
    setErrorMsg('');
    const demoStudent = createAndSaveDemoStudent();
    setFoundStudent(demoStudent);
    setExistingResult(null);
    setShowModal(true);
  };


  useEffect(() => {
    const searchParams = new URLSearchParams(location.search);
    if (searchParams.get('demo') === 'true') {
      handleLaunchDemo();
    }
  }, [location.search]);

  useEffect(() => {
    const updateSettings = () => {
      setExamStatus(storageService.getExamStatus());
      setExamDuration(storageService.getExamDuration());
      setResultsPublished(storageService.getResultsPublished());
    };

    const unsubscribe = subscribeStorage(updateSettings);
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (rateLimitCooldown <= 0) return;
    const timer = setInterval(() => {
      setRateLimitCooldown((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [rateLimitCooldown]);

  useEffect(() => {
    const handleFSChange = () => {
      setIsFullscreen(checkIsFullscreen());
    };

    document.addEventListener('fullscreenchange', handleFSChange);
    document.addEventListener('webkitfullscreenchange', handleFSChange);
    document.addEventListener('mozfullscreenchange', handleFSChange);
    document.addEventListener('MSFullscreenChange', handleFSChange);

    return () => {
      document.removeEventListener('fullscreenchange', handleFSChange);
      document.removeEventListener('webkitfullscreenchange', handleFSChange);
      document.removeEventListener('mozfullscreenchange', handleFSChange);
      document.removeEventListener('MSFullscreenChange', handleFSChange);
    };
  }, []);

  const isExamClosed = examStatus === 'closed';

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setFoundStudent(null);
    setExistingResult(null);

    // 1. Anti-Bot Honeypot Defense
    if (!abuseProtectionService.validateHoneypot(honeypotTrap, 'student_portal_lookup')) {
      setErrorMsg('Automated script activity detected. Request rejected.');
      return;
    }

    // 2. Human Interaction Timing Check (Min 300ms)
    if (!abuseProtectionService.validateHumanTiming(formMountedAt, 300, 'student_portal_lookup')) {
      setErrorMsg('Submission too rapid. Please try again.');
      return;
    }

    // 3. Strict Input Validation & SQL/Command Injection Filter
    const idValidation = inputValidator.validateStudentId(studentIdInput);
    if (!idValidation.isValid || !idValidation.sanitizedValue) {
      setErrorMsg(idValidation.error || 'Please enter a valid Student ID.');
      return;
    }

    const cleanId = idValidation.sanitizedValue;

    // 4. Multi-Bucket Rate Limiter (Max 8 queries / 30s)
    const rateStatus = abuseProtectionService.consumeToken('student_lookup');
    if (!rateStatus.isAllowed) {
      setRateLimitCooldown(rateStatus.retryAfterSeconds);
      setErrorMsg(`Too many queries. Abuse defense active. Please wait ${rateStatus.retryAfterSeconds} seconds.`);
      return;
    }

    const student = storageService.findStudentById(cleanId);

    if (student) {
      // Reset rate counter on valid match
      abuseProtectionService.resetBucket('student_lookup');
      setFoundStudent(student);
      const res = storageService.getResultForStudent(student.student_id);
      if (res) {
        setExistingResult(res);
      }
      setShowModal(true);
    } else {
      setErrorMsg(`No student found with ID "${cleanId}". Please check and try again.`);
    }
  };

  return (
    <div className="max-w-lg mx-auto px-4 py-6 sm:py-12">
      {/* Search Header Card */}
      <div className="bg-zinc-900/60 backdrop-blur-xl rounded-2xl sm:rounded-3xl border border-zinc-800/80 p-5 sm:p-8 shadow-2xl relative overflow-hidden">
        <div className="absolute -top-10 -right-10 w-40 h-40 bg-blue-600/10 rounded-full blur-3xl pointer-events-none" />

        <div className="flex items-center gap-3 mb-5 sm:mb-6">
          <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center font-bold shadow-lg shadow-blue-500/20 shrink-0">
            <UserCheck className="w-5 h-5 sm:w-6 sm:h-6" />
          </div>
          <div>
            <h2 className="text-lg sm:text-2xl font-bold text-zinc-100 tracking-tight leading-snug">Student Identity Lookup</h2>
            <p className="text-[11px] sm:text-xs text-zinc-400 mt-0.5">Enter your assigned Student ID to verify enrollment</p>
          </div>
        </div>

        <form onSubmit={handleSearch} className="space-y-4">
          {/* Invisible Anti-Bot Honeypot Field */}
          <div className="hidden" aria-hidden="true" style={{ display: 'none' }}>
            <label htmlFor="_portal_hp">Leave this blank</label>
            <input
              id="_portal_hp"
              type="text"
              name="_portal_hp"
              value={honeypotTrap}
              onChange={(e) => setHoneypotTrap(e.target.value)}
              tabIndex={-1}
              autoComplete="off"
            />
          </div>

          <div>
            <label htmlFor="student-id-input" className="block text-xs font-semibold text-zinc-300 uppercase tracking-wider mb-2">
              Student ID Number
            </label>
            <div className="relative">
              <input
                id="student-id-input"
                type="text"
                inputMode="numeric"
                disabled={rateLimitCooldown > 0}
                value={studentIdInput}
                onChange={(e) => {
                  setStudentIdInput(e.target.value);
                  if (errorMsg) setErrorMsg('');
                }}
                placeholder="e.g. 2025200000117"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
                /* font-size 16px prevents iOS auto-zoom on focus */
                className="w-full pl-11 pr-4 bg-zinc-950/80 border border-zinc-800 rounded-xl text-zinc-100 placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent font-mono tracking-wide disabled:opacity-50"
                style={{ fontSize: '16px', paddingTop: '14px', paddingBottom: '14px' }}
              />
              <Search className="w-5 h-5 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            </div>
          </div>

          <div className="pt-1">
            <button
              type="submit"
              id="verify-student-btn"
              disabled={rateLimitCooldown > 0}
              className="w-full bg-blue-600 hover:bg-blue-500 active:bg-blue-700 disabled:bg-zinc-800 disabled:text-zinc-500 disabled:cursor-not-allowed text-white font-bold rounded-xl text-sm transition-all shadow-lg shadow-blue-600/25 flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98]"
              style={{ paddingTop: '14px', paddingBottom: '14px' }}
            >
              {rateLimitCooldown > 0 ? (
                <>
                  <Clock className="w-4 h-4 text-amber-400 animate-spin" /> Cooldown Active ({rateLimitCooldown}s)
                </>
              ) : (
                <>
                  Verify Identity &amp; Search <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </div>
        </form>


        {/* Error Feedback inline below search form */}
        {errorMsg && (
          <div className="mt-4 p-4 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-200 text-sm flex items-start gap-3 animate-in fade-in">
            <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Verification Notice</p>
              <p className="text-xs text-rose-300/80 mt-0.5">{errorMsg}</p>
            </div>
          </div>
        )}
      </div>

      {/* Global Exam Closed Warning Banner */}
      {isExamClosed && (
        <div className="mt-4 p-4 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-200 text-sm flex items-start gap-3 animate-in fade-in">
          <Lock className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold text-amber-300">Exam Portal Closed</p>
            <p className="text-xs text-amber-200/90 mt-0.5 leading-relaxed font-medium">
              {resultsPublished
                ? 'Exam testing is closed. If you have already submitted, search your Student ID to view your published results.'
                : 'The exam is currently closed. Please wait for the administrator to open the portal.'}
            </p>
          </div>
        </div>
      )}

      {/* Pop-up Modal for Student Verification & Exam Start */}
      {showModal && foundStudent && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in">
          {/* Backdrop tap to close */}
          <div className="absolute inset-0" onClick={() => setShowModal(false)} />

          {/* Centered Modal */}
          <div className="relative bg-zinc-900 border border-zinc-800 rounded-3xl w-full sm:max-w-lg p-5 sm:p-7 shadow-2xl space-y-4 animate-slide-up max-h-[90vh] overflow-y-auto scrollbar-hidden">

            {/* Modal Close Button */}
            <button
              onClick={() => setShowModal(false)}
              className="absolute top-4 right-4 p-2 text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 rounded-xl transition-colors cursor-pointer"
              title="Close"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-zinc-800/80 pb-3 pr-8">
              {foundStudent.student_id.startsWith('DEMO-') ? (
                <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300 bg-amber-500/15 border border-amber-500/30 px-3 py-1 rounded-full animate-pulse">
                  <Sparkles className="w-3.5 h-3.5 text-amber-400 fill-amber-400" /> Random Demo Profile
                </div>
              ) : (
                <div className="flex items-center gap-2 text-xs font-semibold text-blue-400 bg-blue-500/10 border border-blue-500/20 px-3 py-1 rounded-full">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Identity Verified
                </div>
              )}
              <span className="text-xs text-zinc-400 font-mono">ID: {foundStudent.student_id}</span>
            </div>

            {/* Student Info */}
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs text-zinc-500 font-medium uppercase tracking-wider">Student Name</p>
                  <p className="text-2xl font-extrabold text-zinc-100 mt-0.5 leading-tight">{foundStudent.name}</p>
                </div>
                {foundStudent.student_id.startsWith('DEMO-') && (
                  <button
                    type="button"
                    onClick={() => {
                      const nextDemo = createAndSaveDemoStudent();
                      setFoundStudent(nextDemo);
                      setExistingResult(null);
                    }}
                    className="flex items-center gap-1.5 text-xs font-bold text-amber-400 bg-amber-500/10 border border-amber-500/30 px-3 py-2 rounded-xl hover:bg-amber-500/20 active:scale-[0.97] transition-all cursor-pointer shrink-0 mt-1"
                    title="Generate another random student"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Shuffle Demo</span>
                  </button>
                )}
              </div>

              <div className="bg-zinc-950/70 p-3.5 rounded-xl border border-zinc-800/80 text-xs">
                <p className="text-zinc-500 font-medium uppercase tracking-wider text-[10px]">Enrolled Course</p>
                <p className="font-semibold text-zinc-200 text-sm mt-0.5 leading-tight">{foundStudent.course}</p>
              </div>

              {/* Exam Parameters */}
              <div className="bg-blue-950/40 border border-blue-500/30 p-3.5 rounded-xl space-y-2 text-xs">
                <h4 className="font-bold text-blue-200 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-blue-400" /> Exam Info
                </h4>
                <div className="grid grid-cols-2 gap-2 text-zinc-300">
                  <div className="flex items-center gap-2 bg-zinc-900/60 p-2.5 rounded-xl border border-zinc-800">
                    <Clock className="w-4 h-4 text-amber-400 shrink-0" />
                    <div>
                      <p className="text-[10px] text-zinc-500 font-medium">Time Limit</p>
                      <p className="font-bold text-amber-300">{examDuration} Minutes</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 bg-zinc-900/60 p-2.5 rounded-xl border border-zinc-800">
                    <FileText className="w-4 h-4 text-blue-400 shrink-0" />
                    <div>
                      <p className="text-[10px] text-zinc-500 font-medium">Questions</p>
                      <p className="font-bold text-blue-300">20 × 0.5 Marks</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div>
              {existingResult ? (
                <div className="space-y-3">
                  <div className="bg-amber-500/10 border border-amber-500/20 p-3.5 rounded-xl text-xs text-amber-200 flex items-start gap-3">
                    <History className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold">Exam Already Submitted</span>
                      <p className="text-amber-300/80 mt-0.5 leading-relaxed">
                        You scored <strong className="font-bold text-amber-200">{existingResult.score} / {existingResult.total_possible_score}</strong> on{' '}
                        {new Date(existingResult.submitted_at).toLocaleDateString()} at{' '}
                        {new Date(existingResult.submitted_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.
                      </p>
                    </div>
                  </div>

                  {!resultsPublished ? (
                    <div className="space-y-2">
                      <div className="bg-amber-500/10 border border-amber-500/30 p-3 rounded-xl text-xs text-amber-300 flex items-start gap-2">
                        <Lock className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                        <div>
                          <span className="font-bold text-amber-200">Results Pending Publication</span>
                          <p className="text-amber-300/80 text-[11px] mt-0.5 leading-relaxed">
                            The administrator has not published the official solution keys and answer breakdown yet.
                          </p>
                        </div>
                      </div>
                      <button
                        disabled
                        className="w-full bg-zinc-800 text-zinc-500 font-bold rounded-xl text-sm cursor-not-allowed border border-zinc-700/50 flex items-center justify-center gap-2"
                        style={{ paddingTop: '14px', paddingBottom: '14px' }}
                      >
                        <Lock className="w-4 h-4" /> Result Breakdown Locked
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => {
                        setShowModal(false);
                        onViewResult(existingResult);
                        navigate('/result');
                      }}
                      className="w-full bg-blue-600 hover:bg-blue-500 active:bg-blue-700 text-white font-bold rounded-xl text-sm transition-all shadow-lg shadow-blue-600/25 flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98]"
                      style={{ paddingTop: '15px', paddingBottom: '15px' }}
                    >
                      <History className="w-4 h-4" /> View Exam Result Breakdown
                    </button>
                  )}
                </div>
              ) : isExamClosed ? (
                <div className="space-y-3">
                  <div className="bg-amber-500/10 border border-amber-500/30 p-3.5 rounded-xl text-xs text-amber-300 flex items-start gap-3">
                    <Lock className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold text-amber-200">Exam Portal Closed</span>
                      <p className="text-amber-300/90 mt-0.5 leading-relaxed">
                        The exam has not started yet. Please wait for the administrator to open the portal.
                      </p>
                    </div>
                  </div>
                  <button
                    disabled
                    className="w-full bg-zinc-800 text-zinc-500 font-bold rounded-xl text-sm cursor-not-allowed border border-zinc-700/50 flex items-center justify-center gap-2"
                    style={{ paddingTop: '15px', paddingBottom: '15px' }}
                  >
                    <Lock className="w-4 h-4" /> Start Exam Locked
                  </button>
                </div>

              ) : (
                <button
                  onClick={async () => {
                    if (!checkIsFullscreen()) {
                      await requestFullscreenMode();
                    }
                    setShowModal(false);
                    onStartExam(foundStudent);
                    navigate('/exam');
                  }}
                  id="start-exam-btn"
                  className="w-full bg-blue-600 hover:bg-blue-500 active:bg-blue-700 text-white font-bold rounded-xl text-sm transition-all shadow-lg shadow-blue-600/30 flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98]"
                  style={{ paddingTop: '15px', paddingBottom: '15px' }}
                >
                  {storageService.getActiveSessions().some((s) => s.student_id === foundStudent.student_id && s.status !== 'Submitted' && s.status !== 'Terminated')
                    ? 'Resume Ongoing Exam'
                    : `Start Exam (${examDuration} Mins)`}{' '}
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
