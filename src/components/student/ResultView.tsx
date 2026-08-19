import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, XCircle, Award, ArrowLeft, BookOpen, Lock, Home, Sparkles, Download, ShieldAlert } from 'lucide-react';
import { ExamResult, ExamStatus } from '../../types';
import { storageService, subscribeStorage } from '../../services/storageService';
import { authService } from '../../services/authService';
import { downloadResultPDF } from '../../utils/pdfUtils';

interface ResultViewProps {
  result: ExamResult;
  onHome: () => void;
}

export const ResultView: React.FC<ResultViewProps> = ({ result, onHome }) => {
  const navigate = useNavigate();
  const percentage = Math.round((result.score / (result.total_possible_score || 10)) * 100);
  const isPassed = percentage >= 50;

  const [resultsPublished, setResultsPublished] = useState<boolean>(() => storageService.getResultsPublished());
  const [examStatus, setExamStatus] = useState<ExamStatus>(() => storageService.getExamStatus());

  useEffect(() => {
    const updatePublished = () => {
      setResultsPublished(storageService.getResultsPublished());
      setExamStatus(storageService.getExamStatus());
    };
    const unsubscribe = subscribeStorage(updatePublished);
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    window.history.pushState(null, '', window.location.href);
    const handlePopState = () => {
      window.history.pushState(null, '', window.location.href);
    };
    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, []);

  const handleReturnHome = () => {
    onHome();
    navigate('/');
  };

  const handleTryAnotherDemo = () => {
    onHome();
    navigate('/student?demo=true');
  };

  const persistedStudent = storageService.getPersistedStudent();
  const isOwner = persistedStudent?.student_id?.trim().toLowerCase() === result.student_id?.trim().toLowerCase();
  const isAdmin = authService.isAdminSessionCached();
  const isAuthorized = isOwner || resultsPublished || isAdmin;

  if (examStatus === 'closed' && !isAdmin) {
    return (
      <div className="max-w-md mx-auto px-4 py-12 text-center space-y-5">
        <div className="bg-zinc-900/80 backdrop-blur-xl rounded-3xl border border-amber-500/30 p-8 shadow-2xl space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-400 flex items-center justify-center mx-auto">
            <Lock className="w-7 h-7" />
          </div>
          <div className="space-y-1">
            <h2 className="text-xl font-bold text-zinc-100">Exam Portal Closed</h2>
            <p className="text-xs text-amber-200/90 leading-relaxed font-medium">
              The exam portal is currently CLOSED by the administrator. Viewing results is locked.
            </p>
          </div>
          <button
            onClick={handleReturnHome}
            className="w-full py-3 bg-zinc-800 hover:bg-zinc-700 text-zinc-100 font-bold rounded-xl text-xs transition-all border border-zinc-700 cursor-pointer"
          >
            Return to Portal Home
          </button>
        </div>
      </div>
    );
  }

  if (!isAuthorized) {
    return (
      <div className="max-w-md mx-auto px-4 py-12 text-center space-y-4">
        <div className="bg-zinc-900/70 p-6 rounded-3xl border border-zinc-800 space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-400 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <h3 className="text-lg font-bold text-zinc-100">Result Access Restricted</h3>
          <p className="text-xs text-zinc-400 leading-relaxed">
            Detailed examination results for other candidates are private and cannot be accessed before the administrator publishes the final results.
          </p>
          <button
            onClick={handleReturnHome}
            className="w-full bg-blue-600 hover:bg-blue-500 text-white font-bold py-2.5 px-4 rounded-xl text-xs transition-all mt-2 cursor-pointer"
          >
            Return to Portal Home
          </button>
        </div>
      </div>
    );
  }
  return (
    /* pb-24 to avoid content hidden behind sticky bottom bar */
    <div className="max-w-2xl mx-auto px-4 py-5 sm:py-8 space-y-5 pb-24">

      {/* ─── Top Result Banner ─── */}
      <div className="bg-zinc-900/60 backdrop-blur-xl rounded-2xl sm:rounded-3xl border border-zinc-800/80 p-5 sm:p-8 shadow-2xl text-center relative overflow-hidden">
        <div
          className={`absolute top-0 left-0 right-0 h-1 ${isPassed ? 'bg-emerald-500' : 'bg-rose-500'}`}
        />

        <div className="space-y-3">
          <div
            className={`w-14 h-14 rounded-2xl mx-auto flex items-center justify-center shadow-lg ${
              isPassed
                ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                : 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
            }`}
          >
            <Award className="w-7 h-7" />
          </div>

          <span
            className={`inline-block px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${
              isPassed
                ? 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-400'
                : 'bg-rose-500/10 border border-rose-500/20 text-rose-400'
            }`}
          >
            {isPassed ? 'Examination Passed' : 'Needs Improvement'}
          </span>

          <h2 className="text-2xl sm:text-3xl font-black text-zinc-100 tracking-tight">
            {result.student_name}
          </h2>
          <p className="text-xs text-zinc-400 font-mono leading-relaxed">
            ID: {result.student_id}<br className="sm:hidden" />
            <span className="hidden sm:inline"> | </span>Batch: {result.roll}<br className="sm:hidden" />
            <span className="hidden sm:inline"> | </span>{result.course}

          </p>
        </div>

        {/* Score Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-6 pt-5 border-t border-zinc-800/80">
          <div className="bg-zinc-950/60 p-3.5 rounded-xl border border-zinc-800/80">
            <p className="text-[11px] text-zinc-500 font-medium">Total Score</p>
            <p className="text-2xl sm:text-3xl font-extrabold text-blue-400 mt-0.5 tracking-tight">
              {result.score} <span className="text-xs font-normal text-zinc-500">/ {result.total_possible_score}</span>
            </p>
          </div>

          <div className="bg-zinc-950/60 p-3.5 rounded-xl border border-zinc-800/80">
            <p className="text-[11px] text-zinc-500 font-medium">Percentage</p>
            <p className={`text-2xl sm:text-3xl font-extrabold mt-0.5 tracking-tight ${isPassed ? 'text-emerald-400' : 'text-rose-400'}`}>
              {percentage}%
            </p>
          </div>

          <div className="bg-zinc-950/60 p-3.5 rounded-xl border border-zinc-800/80">
            <p className="text-[11px] text-zinc-500 font-medium">Correct</p>
            <p className="text-2xl sm:text-3xl font-extrabold text-emerald-400 mt-0.5 tracking-tight">{result.correct_count}</p>
          </div>

          <div className="bg-zinc-950/60 p-3.5 rounded-xl border border-zinc-800/80">
            <p className="text-[11px] text-zinc-500 font-medium">Wrong</p>
            <p className="text-2xl sm:text-3xl font-extrabold text-rose-400 mt-0.5 tracking-tight">{result.wrong_count}</p>
          </div>
        </div>

        {/* PDF Download Action Button */}
        <div className="mt-5 pt-4 border-t border-zinc-800/80 flex justify-center">
          <button
            onClick={() => downloadResultPDF(result)}
            className="w-full sm:w-auto bg-blue-600 hover:bg-blue-500 text-white font-extrabold py-3 px-6 rounded-2xl text-xs sm:text-sm transition-all shadow-lg shadow-blue-600/25 flex items-center justify-center gap-2 cursor-pointer uppercase tracking-wider"
          >
            <Download className="w-4 h-4" /> Download Full Result Sheet (PDF)
          </button>
        </div>
      </div>


      {/* ─── Question Review Section ─── */}
      <div className="bg-zinc-900/60 backdrop-blur-xl rounded-2xl sm:rounded-3xl border border-zinc-800/80 p-4 sm:p-8 shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-3 border-b border-zinc-800/80 pb-4">
          <div>
            <h3 className="text-lg font-bold text-zinc-100 tracking-tight">Detailed Review</h3>
            <p className="text-xs text-zinc-400 mt-0.5">
              {resultsPublished
                ? 'Review your responses and correct solutions'
                : 'Detailed answers will be released by administrator'}
            </p>
          </div>
        </div>

        {!resultsPublished ? (
          <div className="py-10 text-center space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-400 flex items-center justify-center mx-auto">
              <Lock className="w-7 h-7" />
            </div>
            <h4 className="text-base font-bold text-zinc-100">Answer Review Locked</h4>
            <p className="text-xs text-zinc-400 max-w-xs mx-auto leading-relaxed">
              Detailed answers and explanations will be published by the administrator after all exam sessions are complete.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {result.answers.map((ans, idx) => {
              const originalQ = result.questions[idx];

              return (
                <div
                  key={ans.question_id || idx}
                  className={`p-4 sm:p-5 rounded-xl border transition-all ${
                    ans.is_correct
                      ? 'bg-zinc-950/60 border-zinc-800'
                      : 'bg-rose-500/5 border-rose-500/20'
                  }`}
                >
                  {/* Question header */}
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-zinc-800 text-zinc-300 border border-zinc-700/60">
                        Q{idx + 1}
                      </span>
                      <span className="text-xs text-zinc-400 bg-zinc-900 px-2 py-0.5 rounded-md border border-zinc-800 font-medium">
                        {originalQ?.topic || 'Grammar'}
                      </span>
                    </div>

                    {ans.is_correct ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-bold shrink-0">
                        <CheckCircle2 className="w-3.5 h-3.5" /> +{ans.marks_obtained}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs font-bold shrink-0">
                        <XCircle className="w-3.5 h-3.5" /> 0
                      </span>
                    )}
                  </div>

                  <p className="text-sm sm:text-base font-bold text-zinc-100 leading-snug mb-3">
                    {originalQ?.question}
                  </p>

                  {/* Answer comparison — single column on mobile */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    <div
                      className={`p-3 rounded-xl border ${
                        ans.is_correct
                          ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-200'
                          : 'bg-rose-500/10 border-rose-500/20 text-rose-200'
                      }`}
                    >
                      <span className="text-zinc-400 font-medium block mb-0.5">Your Answer:</span>
                      <strong className="font-bold text-sm">{ans.student_answer || 'Not Answered'}</strong>
                    </div>

                    <div className="p-3 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-200">
                      <span className="text-blue-400 font-medium block mb-0.5">Correct Answer:</span>
                      <strong className="font-bold text-sm">{ans.correct_answer}</strong>
                    </div>
                  </div>

                  {originalQ?.explanation && (
                    <div className="mt-2.5 p-3 rounded-xl bg-zinc-950/80 border border-zinc-800/80 text-zinc-300 text-xs leading-relaxed flex items-start gap-2.5">
                      <BookOpen className="w-4 h-4 text-zinc-400 shrink-0 mt-0.5" />
                      <div>
                        <strong className="font-bold text-zinc-200">Explanation: </strong>
                        {originalQ.explanation}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ─── Mobile Sticky Return Home Bar (Elevated Floating Bar) ─── */}
      <div className="fixed bottom-4 left-3 right-3 z-40 bg-zinc-900/95 backdrop-blur-xl border border-zinc-800/90 rounded-2xl p-2.5 shadow-2xl max-w-md mx-auto">
        <button
          onClick={handleReturnHome}
          id="return-home-btn"
          className="w-full flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-500 active:bg-blue-700 text-white font-bold py-3 px-4 rounded-xl text-xs sm:text-sm transition-all shadow-lg shadow-blue-600/25 cursor-pointer active:scale-[0.98]"
        >
          <Home className="w-4 h-4" /> Return to Home
        </button>
      </div>

    </div>
  );
};
