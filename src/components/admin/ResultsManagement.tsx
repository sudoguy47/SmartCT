import React, { useState, useEffect } from 'react';
import { Search, Download, Eye, CheckCircle2, XCircle, Award, BookOpen, Clock, RotateCcw, Lock, GraduationCap, FileSpreadsheet, BarChart3, Sparkles } from 'lucide-react';
import { ExamResult } from '../../types';
import { storageService, subscribeStorage } from '../../services/storageService';
import { exportResultsToExcel } from '../../utils/excelUtils';
import { isDemoStudent } from '../../utils/demoUtils';
import { downloadResultPDF, getHighestResult, getAverageResult, getMarginalResult } from '../../utils/pdfUtils';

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

  // Exclude demo mode entries from official Results tab
  const actualResults = results.filter((r) => !isDemoStudent(r.student_id, r.student_name));

  const handleDownloadHighestPDF = () => {
    const target = getHighestResult(actualResults);
    if (!target) {
      if (showToast) showToast('error', 'No completed student exam results found.');
      return;
    }
    downloadResultPDF(target, 'HIGHEST SCORING STUDENT ANSWER SHEET');
    if (showToast) showToast('success', `Exported PDF for Highest Student: ${target.student_name} (${target.score}/${target.total_possible_score})`);
  };

  const handleDownloadAveragePDF = () => {
    const target = getAverageResult(actualResults);
    if (!target) {
      if (showToast) showToast('error', 'No completed student exam results found.');
      return;
    }
    const pct = Math.round((target.score / (target.total_possible_score || 10)) * 100);
    downloadResultPDF(target, 'AVERAGE SCORING STUDENT ANSWER SHEET');
    if (showToast) showToast('success', `Exported PDF for Average Student: ${target.student_name} (${pct}%)`);
  };

  const handleDownloadMarginalPDF = () => {
    const target = getMarginalResult(actualResults);
    if (!target) {
      if (showToast) showToast('error', 'No completed student exam results found.');
      return;
    }
    const pct = Math.round((target.score / (target.total_possible_score || 10)) * 100);
    downloadResultPDF(target, 'MARGINAL (41%+) STUDENT ANSWER SHEET');
    if (showToast) showToast('success', `Exported PDF for Marginal Student (41%+): ${target.student_name} (${pct}%)`);
  };

  const filteredResults = actualResults.filter(
    (r) =>
      r.student_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.student_id.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.roll.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.course.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-6">
      {/* Control Bar: Representative PDF Action Buttons & Excel Export */}
      <div className="bg-zinc-900/60 backdrop-blur-xl rounded-3xl border border-zinc-800/80 p-5 shadow-2xl flex flex-wrap items-center justify-between gap-4">

        <div className="flex items-center gap-2">
          <GraduationCap className="w-5 h-5 text-blue-400" />
          <div>
            <h3 className="text-sm font-bold text-zinc-100">Student Examination Results</h3>
            <p className="text-[11px] text-zinc-400">Total Submissions: {actualResults.length} enrolled students</p>
          </div>
        </div>

        {/* Export & PDF Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Highest PDF */}
          <button
            type="button"
            onClick={handleDownloadHighestPDF}
            disabled={actualResults.length === 0}
            className="text-xs font-semibold bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 px-3 py-2 rounded-xl transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
            title="Download PDF for Highest Scoring Student (Random Tie)"
          >
            <Award className="w-3.5 h-3.5" /> Highest PDF
          </button>

          {/* Average PDF */}
          <button
            type="button"
            onClick={handleDownloadAveragePDF}
            disabled={actualResults.length === 0}
            className="text-xs font-semibold bg-blue-500/10 hover:bg-blue-500/20 text-blue-400 border border-blue-500/30 px-3 py-2 rounded-xl transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
            title="Download PDF for Average Scoring Student"
          >
            <BarChart3 className="w-3.5 h-3.5" /> Average PDF
          </button>

          {/* Marginal PDF */}
          <button
            type="button"
            onClick={handleDownloadMarginalPDF}
            disabled={actualResults.length === 0}
            className="text-xs font-semibold bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 border border-amber-500/30 px-3 py-2 rounded-xl transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
            title="Download PDF for Marginal (41%+) Student"
          >
            <Sparkles className="w-3.5 h-3.5" /> Marginal (41%+) PDF
          </button>

          {/* Export to Excel */}
          <button
            onClick={() => exportResultsToExcel(actualResults, 'Student_Examination_Results')}
            disabled={actualResults.length === 0}
            className="text-xs font-bold bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-200 hover:text-white px-3.5 py-2 rounded-xl transition-all shadow-md flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Download className="w-3.5 h-3.5" /> Export to Excel
          </button>
        </div>
      </div>

      {/* Search Filter */}
      <div className="bg-zinc-900/60 backdrop-blur-xl rounded-2xl border border-zinc-800/80 p-4 shadow-xl flex items-center justify-between gap-4">
        <div className="relative max-w-md w-full">
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search student results by Name, ID, Batch, Course..."
            className="w-full pl-9 pr-4 py-2.5 border border-zinc-800 rounded-xl bg-zinc-950 text-xs text-zinc-100 placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-3" />
        </div>

        <div className="text-xs text-zinc-400 font-mono hidden sm:block">
          Showing <strong className="text-zinc-200 font-bold">{filteredResults.length}</strong> of{' '}
          <strong className="text-zinc-200 font-bold">{actualResults.length}</strong> entries
        </div>
      </div>

      {/* Results Table Section Header */}
      <div className="bg-zinc-900/60 backdrop-blur-xl rounded-3xl border border-zinc-800/80 shadow-2xl overflow-hidden">
        <div className="p-4 border-b border-zinc-800 bg-zinc-950/60 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <GraduationCap className="w-4 h-4 text-blue-400" />
            <h3 className="text-sm font-bold text-zinc-100">Official Student Examination Log</h3>
          </div>
          <span className="text-[11px] font-semibold text-zinc-400">
            Showing verified enrolled students only
          </span>
        </div>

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
                  <td colSpan={7} className="text-center py-12 text-zinc-500 space-y-2">
                    <p className="font-semibold">No student examination results found.</p>
                    <p className="text-[11px] text-zinc-600">No enrolled student has completed an exam submission yet.</p>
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
                        <span
                          className={`text-[11px] font-bold px-2 py-0.5 rounded-md border ${
                            pct >= 50
                              ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                              : 'bg-rose-500/10 text-rose-400 border-rose-500/20'
                          }`}
                        >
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
                            className="bg-zinc-800 hover:bg-blue-600/20 text-zinc-300 hover:text-blue-400 font-semibold px-2.5 py-1.5 rounded-xl border border-zinc-700/60 transition-colors flex items-center gap-1 cursor-pointer text-xs"
                          >
                            <Eye className="w-3.5 h-3.5" /> Details
                          </button>

                          <button
                            type="button"
                            onClick={() => downloadResultPDF(r)}
                            className="bg-blue-600/10 hover:bg-blue-600/20 text-blue-400 font-semibold px-2.5 py-1.5 rounded-xl border border-blue-500/30 transition-colors flex items-center gap-1 cursor-pointer text-xs"
                            title="Download student result sheet as PDF"
                          >
                            <Download className="w-3.5 h-3.5" /> PDF
                          </button>

                          <button
                            type="button"
                            onClick={() => handleResetResult(r)}
                            className="bg-rose-600/10 hover:bg-rose-600/20 text-rose-400 font-semibold px-2.5 py-1.5 rounded-xl border border-rose-500/30 transition-colors flex items-center gap-1 cursor-pointer text-xs"
                            title="Reset exam result to allow student to retake test"
                          >
                            <RotateCcw className="w-3 h-3" /> Reset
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
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-xs font-semibold uppercase tracking-wider text-blue-400">
                    Detailed Answer Sheet Breakdown
                  </span>
                  {isDemoStudent(selectedResult.student_id, selectedResult.student_name) ? (
                    <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-400 border border-amber-500/30 inline-flex items-center gap-1">
                      <Sparkles className="w-2.5 h-2.5" /> Demo Mode
                    </span>
                  ) : (
                    <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-blue-500/15 text-blue-400 border border-blue-500/30 inline-flex items-center gap-1">
                      <GraduationCap className="w-2.5 h-2.5" /> Actual Student
                    </span>
                  )}
                </div>
                <h3 className="text-xl font-bold text-zinc-100 mt-1">{selectedResult.student_name}</h3>
                <p className="text-xs text-zinc-400 font-mono mt-0.5">
                  ID: {selectedResult.student_id} | Batch: {selectedResult.roll} | Course: {selectedResult.course}
                </p>
              </div>

              <div className="text-right space-y-2">
                <div>
                  <span className="text-2xl font-bold text-blue-400">
                    {selectedResult.score} / {selectedResult.total_possible_score}
                  </span>
                  <p className="text-xs text-zinc-400 font-medium">
                    {Math.round((selectedResult.score / (selectedResult.total_possible_score || 10)) * 100)}% Overall Score
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => downloadResultPDF(selectedResult)}
                  className="bg-blue-600 hover:bg-blue-500 text-white font-extrabold px-3 py-1.5 rounded-xl text-xs flex items-center gap-1.5 transition-all shadow-md ml-auto cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> Download PDF
                </button>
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

