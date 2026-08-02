import React, { useState, useEffect } from 'react';
import { Search, Download, Eye, CheckCircle2, XCircle, Award, BookOpen, Clock, RotateCcw, Lock } from 'lucide-react';
import { ExamResult } from '../../types';
import { storageService, subscribeStorage } from '../../services/storageService';
import { exportResultsToExcel } from '../../utils/excelUtils';

interface ResultsManagementProps {
  results: ExamResult[];
  onRefreshData?: () => void;
  showToast?: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const ResultsManagement: React.FC<ResultsManagementProps> = ({ results, onRefreshData, showToast }) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedResult, setSelectedResult] = useState<ExamResult | null>(null);
  const [resultsPublished, setResultsPublished] = useState<boolean>(() => storageService.getResultsPublished());

  useEffect(() => {
    const updatePublished = () => {
      setResultsPublished(storageService.getResultsPublished());
    };
    const unsub = subscribeStorage(updatePublished);
    return () => unsub();
  }, []);

  const handleTogglePublishResults = () => {
    const next = !resultsPublished;
    storageService.saveResultsPublished(next);
    if (showToast) {
      showToast(
        next ? 'success' : 'info',
        next
          ? 'Results & Answer Keys Published! Students can now view detailed question solutions.'
          : 'Results Unpublished! Detailed question solutions are now locked for students.'
      );
    }
  };

  const handleResetResult = (result: ExamResult) => {
    if (window.confirm(`Reset exam result for ${result.student_name} (${result.student_id}) to allow them to take the exam again?`)) {
      storageService.resetStudentResult(result.student_id);
      if (showToast) showToast('success', `Reset exam status for ${result.student_name}. Student can now retake exam.`);
      if (selectedResult?.student_id === result.student_id) {
        setSelectedResult(null);
      }
      if (onRefreshData) onRefreshData();
    }
  };

  const filteredResults = results.filter(
    (r) =>
      r.student_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.student_id.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.roll.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.course.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="bg-zinc-900/60 backdrop-blur-xl rounded-3xl border border-zinc-800/80 p-5 shadow-2xl flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-zinc-100">Student Exam Results Logs</h2>
          <p className="text-xs text-zinc-400 mt-0.5">
            Total Submissions: <strong className="text-zinc-200 font-bold">{results.length} Completed Exams</strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleTogglePublishResults}
            className={`text-xs font-extrabold px-4 py-2.5 rounded-xl transition-all shadow-lg flex items-center gap-1.5 cursor-pointer ${
              resultsPublished
                ? 'bg-amber-600/20 hover:bg-amber-600 text-amber-200 hover:text-white border border-amber-500/30'
                : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-600/25'
            }`}
          >
            {resultsPublished ? (
              <>
                <Lock className="w-3.5 h-3.5" /> Unpublish / Lock Answers
              </>
            ) : (
              <>
                <Eye className="w-3.5 h-3.5" /> Publish Results & Answer Key
              </>
            )}
          </button>

          <button
            onClick={() => exportResultsToExcel(results)}
            disabled={results.length === 0}
            className="text-xs font-bold bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-200 hover:text-white px-4 py-2.5 rounded-xl transition-all shadow-md flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Download className="w-3.5 h-3.5" /> Export Results to Excel
          </button>
        </div>
      </div>

      {/* Search Filter */}
      <div className="bg-zinc-900/60 backdrop-blur-xl rounded-2xl border border-zinc-800/80 p-4 shadow-xl">
        <div className="relative max-w-md">
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search results by Student Name, ID, or Batch..."
            className="w-full pl-9 pr-4 py-2.5 border border-zinc-800 rounded-xl bg-zinc-950 text-xs text-zinc-100 placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-3" />
        </div>
      </div>

      {/* Results Table */}
      <div className="bg-zinc-900/60 backdrop-blur-xl rounded-3xl border border-zinc-800/80 shadow-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-zinc-950/80 text-zinc-400 font-semibold border-b border-zinc-800">
              <tr>
                <th className="py-3.5 px-4">Student ID</th>
                <th className="py-3.5 px-4">Student Name</th>
                <th className="py-3.5 px-4">Batch No.</th>
                <th className="py-3.5 px-4">Course</th>
                <th className="py-3.5 px-4">Score</th>
                <th className="py-3.5 px-4">Submission Time</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/60 text-zinc-200">
              {filteredResults.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-10 text-zinc-500">
                    No examination results found.
                  </td>
                </tr>
              ) : (
                filteredResults.map((r) => {
                  const pct = Math.round((r.score / (r.total_possible_score || 10)) * 100);

                  return (
                    <tr key={r.id} className="hover:bg-zinc-800/40 transition-colors">
                      <td className="py-3.5 px-4 font-mono font-bold text-blue-400">{r.student_id}</td>
                      <td className="py-3.5 px-4 font-semibold text-zinc-100">{r.student_name}</td>
                      <td className="py-3.5 px-4 font-mono text-zinc-400">{r.roll}</td>
                      <td className="py-3.5 px-4 text-zinc-300">{r.course}</td>
                      <td className="py-3.5 px-4">
                        <span className="font-bold text-zinc-100">
                          {r.score} / {r.total_possible_score}
                        </span>{' '}
                        <span className={`text-[11px] font-bold px-2 py-0.5 rounded-md border ${
                          pct >= 50
                            ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                            : 'bg-rose-500/10 text-rose-400 border-rose-500/20'
                        }`}>
                          {pct}%
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-zinc-400 font-mono">
                        {new Date(r.submitted_at).toLocaleDateString()}{' '}
                        {new Date(r.submitted_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedResult(r)}
                            className="bg-zinc-800 hover:bg-blue-600/20 text-zinc-300 hover:text-blue-400 font-semibold px-2.5 py-1.5 rounded-xl border border-zinc-700/60 transition-colors flex items-center gap-1 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" /> Details
                          </button>

                          <button
                            type="button"
                            onClick={() => handleResetResult(r)}
                            className="bg-rose-600/10 hover:bg-rose-600/20 text-rose-400 font-semibold px-2.5 py-1.5 rounded-xl border border-rose-500/30 transition-colors flex items-center gap-1 cursor-pointer text-[11px]"
                            title="Reset exam result to allow student to retake test"
                          >
                            <RotateCcw className="w-3 h-3" /> Reset for Retest
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* View Details Modal */}
      {selectedResult && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-zinc-900 border border-zinc-800 rounded-3xl max-w-3xl w-full p-6 sm:p-7 shadow-2xl space-y-6 my-8 animate-in fade-in zoom-in-95 max-h-[90vh] overflow-y-auto">
            {/* Modal Header */}
            <div className="flex items-start justify-between border-b border-zinc-800 pb-4">
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-blue-400">
                  Detailed Answer Sheet Breakdown
                </span>
                <h3 className="text-xl font-bold text-zinc-100 mt-1">{selectedResult.student_name}</h3>
                <p className="text-xs text-zinc-400 font-mono mt-0.5">
                  ID: {selectedResult.student_id} | Batch: {selectedResult.roll} | Course: {selectedResult.course}
                </p>
              </div>

              <div className="text-right">
                <span className="text-2xl font-bold text-blue-400">
                  {selectedResult.score} / {selectedResult.total_possible_score}
                </span>
                <p className="text-xs text-zinc-400 font-medium">
                  {Math.round((selectedResult.score / (selectedResult.total_possible_score || 10)) * 100)}% Overall Score
                </p>
              </div>
            </div>

            {/* Answer Logs List */}
            <div className="space-y-4 text-xs">
              {selectedResult.answers.map((ans, idx) => {
                const originalQ = selectedResult.questions[idx];

                return (
                  <div
                    key={idx}
                    className={`p-4 rounded-2xl border ${
                      ans.is_correct
                        ? 'bg-zinc-950/60 border-zinc-800'
                        : 'bg-rose-500/5 border-rose-500/20'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-bold text-zinc-300 bg-zinc-800 px-2 py-0.5 rounded border border-zinc-700/50">
                        Q{idx + 1} ({originalQ?.topic || 'General'})
                      </span>

                      {ans.is_correct ? (
                        <span className="inline-flex items-center gap-1 text-emerald-400 font-bold bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-0.5 rounded-full">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> Correct (+1)
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-rose-400 font-bold bg-rose-500/10 border border-rose-500/20 px-2.5 py-0.5 rounded-full">
                          <XCircle className="w-3.5 h-3.5 text-rose-400" /> Wrong (0)
                        </span>
                      )}
                    </div>

                    <p className="font-bold text-zinc-100 text-sm mb-3">{originalQ?.question}</p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div className="p-3 rounded-xl border border-zinc-800 bg-zinc-950/80">
                        <span className="text-zinc-500 block mb-0.5 font-medium">Student's Answer:</span>
                        <strong className="text-zinc-100 font-mono">{ans.student_answer || 'Not Answered'}</strong>
                      </div>

                      <div className="p-3 rounded-xl border border-blue-500/30 bg-blue-500/10">
                        <span className="text-blue-400 block mb-0.5 font-medium">Correct Answer:</span>
                        <strong className="text-blue-200 font-mono">{ans.correct_answer}</strong>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="pt-4 border-t border-zinc-800 text-right">
              <button
                onClick={() => setSelectedResult(null)}
                className="py-2.5 px-6 bg-zinc-100 hover:bg-white text-zinc-950 font-bold text-xs rounded-xl transition-all cursor-pointer shadow-lg"
              >
                Close Breakdown
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
