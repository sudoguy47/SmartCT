import React, { useState, useEffect } from 'react';
import { Search, Plus, Upload, Download, Edit3, Trash2, HelpCircle, FileSpreadsheet, CheckCircle2, Sparkles, Bot, Clock, ShieldAlert, Wand2, Loader2, X } from 'lucide-react';
import { Question, MCQQuestion, FillInBlankQuestion } from '../../types';
import { storageService } from '../../services/storageService';
import { parseQuestionsExcel, downloadQuestionSampleExcel } from '../../utils/excelUtils';
import { aiQuestionService } from '../../services/aiQuestionService';
import { abuseProtectionService } from '../../services/abuseProtectionService';
import { inputValidator } from '../../services/inputValidator';

interface QuestionBankProps {
  questions: Question[];
  onRefreshData: () => void;
  showToast: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const QuestionBank: React.FC<QuestionBankProps> = ({
  questions,
  onRefreshData,
  showToast,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'mcq' | 'fill_in_blank'>('all');

  const [showAddModal, setShowAddModal] = useState(false);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState<Question | null>(null);
  const [questionToDelete, setQuestionToDelete] = useState<Question | null>(null);
  const [isUploading, setIsUploading] = useState(false);

  // AI Generator Modal State (Protected with Anti-Bot & Rate Limiting)
  const [showAiModal, setShowAiModal] = useState(false);
  const [aiTopic, setAiTopic] = useState('Gerunds, Participles, and Infinitives');
  const [aiCount, setAiCount] = useState(5);
  const [aiType, setAiType] = useState<'mcq' | 'fill_in_blank'>('mcq');
  const [aiMarks, setAiMarks] = useState(0.5);
  const [isAiGenerating, setIsAiGenerating] = useState(false);
  const [aiError, setAiError] = useState('');
  const [aiCooldown, setAiCooldown] = useState(0);
  const [aiHoneypot, setAiHoneypot] = useState('');
  const [aiMountedAt, setAiMountedAt] = useState<number>(() => Date.now());

  // Question Form Fields
  const [formType, setFormType] = useState<'mcq' | 'fill_in_blank'>('mcq');
  const [formQuestion, setFormQuestion] = useState('');
  const [formTopic, setFormTopic] = useState('Gerunds, Participles, and Infinitives');
  const [formMarks, setFormMarks] = useState(0.5);

  // MCQ Specific
  const [optA, setOptA] = useState('');
  const [optB, setOptB] = useState('');
  const [optC, setOptC] = useState('');
  const [optD, setOptD] = useState('');
  const [correctKey, setCorrectKey] = useState<'A' | 'B' | 'C' | 'D'>('A');

  // Fill in Blank Specific
  const [acceptedAnswersStr, setAcceptedAnswersStr] = useState('');

  useEffect(() => {
    if (aiCooldown <= 0) return;
    const timer = setInterval(() => {
      setAiCooldown((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [aiCooldown]);

  const openAiModal = () => {
    setAiMountedAt(Date.now());
    setAiHoneypot('');
    setAiError('');
    setShowAiModal(true);
  };

  const handleGenerateAi = async (e: React.FormEvent) => {
    e.preventDefault();
    setAiError('');
    setIsAiGenerating(true);

    try {
      const res = await aiQuestionService.generateQuestions({
        topic: aiTopic,
        count: aiCount,
        type: aiType,
        marks: aiMarks,
        honeypotTrap: aiHoneypot,
        mountedAt: aiMountedAt,
      });

      if (!res.success) {
        setAiError(res.error || 'Failed to generate questions.');
        if (res.retryAfterSeconds) {
          setAiCooldown(res.retryAfterSeconds);
        }
        setIsAiGenerating(false);
        return;
      }

      if (res.questions && res.questions.length > 0) {
        const added = storageService.bulkAddQuestions(res.questions);
        showToast('success', `AI successfully generated and added ${added} question(s) to the bank!`);
        setShowAiModal(false);
        onRefreshData();
      }
    } catch (err: any) {
      setAiError(err.message || 'An unexpected error occurred.');
    } finally {
      setIsAiGenerating(false);
    }
  };

  const filteredQuestions = questions.filter((q) => {
    const matchesSearch =
      q.question.toLowerCase().includes(searchTerm.toLowerCase()) ||
      q.topic.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesType = typeFilter === 'all' || q.type === typeFilter;
    return matchesSearch && matchesType;
  });

  const openAddForm = () => {
    setEditingQuestion(null);
    setFormType('mcq');
    setFormQuestion('');
    setFormTopic('Gerunds, Participles, and Infinitives');
    setFormMarks(0.5);
    setOptA('');
    setOptB('');
    setOptC('');
    setOptD('');
    setCorrectKey('A');
    setAcceptedAnswersStr('');
    setShowAddModal(true);
  };

  const openEditForm = (q: Question) => {
    setEditingQuestion(q);
    setFormType(q.type);
    setFormQuestion(q.question);
    setFormTopic(q.topic || 'Gerunds, Participles, and Infinitives');
    setFormMarks(typeof q.marks === 'number' ? q.marks : 0.5);

    if (q.type === 'mcq') {
      const mcq = q as MCQQuestion;
      setOptA(mcq.option_a);
      setOptB(mcq.option_b);
      setOptC(mcq.option_c);
      setOptD(mcq.option_d);
      setCorrectKey(mcq.correct_answer);
    } else {
      const fill = q as FillInBlankQuestion;
      setAcceptedAnswersStr(fill.accepted_answers.join(', '));
    }
    setShowAddModal(true);
  };

  const handleSaveQuestion = (e: React.FormEvent) => {
    e.preventDefault();

    let rawQuestionData: any;
    if (formType === 'mcq') {
      rawQuestionData = {
        type: 'mcq',
        question: formQuestion,
        option_a: optA,
        option_b: optB,
        option_c: optC,
        option_d: optD,
        correct_answer: correctKey,
        marks: Number(formMarks) || 0.5,
        topic: formTopic || 'General English',
      };
    } else {
      rawQuestionData = {
        type: 'fill_in_blank',
        question: formQuestion,
        accepted_answers: acceptedAnswersStr,
        marks: Number(formMarks) || 0.5,
        topic: formTopic || 'General English',
      };
    }

    const qValidation = inputValidator.validateQuestion(rawQuestionData);
    if (!qValidation.isValid || !qValidation.sanitizedValue) {
      showToast('error', qValidation.error || 'Invalid question information.');
      return;
    }

    const cleanData = qValidation.sanitizedValue;

    if (editingQuestion) {
      storageService.updateQuestion({ ...cleanData, id: editingQuestion.id } as Question);
      showToast('success', 'Question updated successfully.');
    } else {
      storageService.addQuestion(cleanData as any);
      showToast('success', `New ${cleanData.type === 'mcq' ? 'MCQ' : 'Fill-in-Blank'} Question added.`);
    }

    setShowAddModal(false);
    onRefreshData();
  };

  const confirmDeleteQuestion = () => {
    if (!questionToDelete) return;
    storageService.deleteQuestion(questionToDelete.id);
    showToast('info', 'Question deleted successfully.');
    setQuestionToDelete(null);
    onRefreshData();
  };

  const handleExcelQuestionUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    try {
      const parsedQuestions = await parseQuestionsExcel(file);
      if (parsedQuestions.length === 0) {
        showToast('error', 'No valid questions found in Excel file.');
        setIsUploading(false);
        return;
      }

      const count = storageService.bulkAddQuestions(parsedQuestions);
      showToast('success', `Imported ${count} new question(s) from Excel.`);
      setShowUploadModal(false);
      onRefreshData();
    } catch (err: any) {
      showToast('error', err.message || 'Error processing Excel file.');
    } finally {
      setIsUploading(false);
      e.target.value = '';
    }
  };

  const handleDeleteAllQuestions = () => {
    if (questions.length === 0) return;
    if (
      window.confirm(
        `Are you sure you want to delete ALL ${questions.length} questions from the bank?\n\nThis will permanently remove all questions from both local storage and Supabase!`
      )
    ) {
      storageService.deleteAllQuestions();
      onRefreshData();
      showToast('success', 'All questions have been deleted from the question bank.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="bg-zinc-900/60 backdrop-blur-xl rounded-3xl border border-zinc-800/80 p-5 shadow-2xl flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-zinc-100">Question Bank Directory</h2>
          <p className="text-xs text-zinc-400 mt-0.5">
            Total Bank Size: <strong className="text-zinc-200 font-bold">{questions.length} Questions</strong> (20 will be randomly assigned per student).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={downloadQuestionSampleExcel}
            className="text-xs font-semibold border border-zinc-800 hover:bg-zinc-800 text-zinc-300 hover:text-white px-3.5 py-2.5 rounded-xl transition-all flex items-center gap-1.5 cursor-pointer"
            title="Download Excel Template"
          >
            <Download className="w-3.5 h-3.5" /> Sample Excel
          </button>

          <button
            onClick={() => setShowUploadModal(true)}
            className="text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2.5 rounded-xl transition-all shadow-lg shadow-emerald-600/25 flex items-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" /> Import Questions
          </button>

          <button
            onClick={openAddForm}
            className="text-xs font-bold bg-blue-600 hover:bg-blue-500 text-white px-4 py-2.5 rounded-xl transition-all shadow-lg shadow-blue-600/25 flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Add Question
          </button>

          <button
            onClick={openAiModal}
            className="text-xs font-bold bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white px-4 py-2.5 rounded-xl transition-all shadow-lg shadow-purple-600/25 flex items-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-300 animate-pulse" /> AI Generator
          </button>

          <button
            onClick={handleDeleteAllQuestions}
            disabled={questions.length === 0}
            className="text-xs font-bold bg-rose-500/15 hover:bg-rose-600 text-rose-300 hover:text-white border border-rose-500/30 px-4 py-2.5 rounded-xl transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            title="Delete all questions from the question bank"
          >
            <Trash2 className="w-3.5 h-3.5" /> Delete All Questions
          </button>
        </div>
      </div>

      {/* Filter and Search controls */}
      <div className="bg-zinc-900/60 backdrop-blur-xl rounded-2xl border border-zinc-800/80 p-4 shadow-xl flex flex-wrap items-center justify-between gap-4">
        <div className="relative max-w-md w-full">
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search questions by text or topic..."
            className="w-full pl-9 pr-4 py-2.5 border border-zinc-800 rounded-xl bg-zinc-950 text-xs text-zinc-100 placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-3" />
        </div>

        <div className="flex items-center gap-1.5 bg-zinc-950/80 p-1 rounded-xl text-xs font-medium border border-zinc-800">
          <button
            onClick={() => setTypeFilter('all')}
            className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
              typeFilter === 'all' ? 'bg-zinc-800 text-zinc-100 font-bold border border-zinc-700/60 shadow-sm' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            All Types ({questions.length})
          </button>
          <button
            onClick={() => setTypeFilter('mcq')}
            className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
              typeFilter === 'mcq' ? 'bg-blue-600/20 text-blue-400 border border-blue-500/30 font-bold' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            MCQs ({questions.filter((q) => q.type === 'mcq').length})
          </button>
          <button
            onClick={() => setTypeFilter('fill_in_blank')}
            className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
              typeFilter === 'fill_in_blank'
                ? 'bg-purple-600/20 text-purple-400 border border-purple-500/30 font-bold'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Fill in Blank ({questions.filter((q) => q.type === 'fill_in_blank').length})
          </button>
        </div>
      </div>

      {/* Question Cards List */}
      <div className="space-y-4">
        {filteredQuestions.length === 0 ? (
          <div className="bg-zinc-900/60 backdrop-blur-xl rounded-3xl border border-zinc-800/80 p-12 text-center text-zinc-500 text-xs">
            No questions found matching your filter criteria.
          </div>
        ) : (
          filteredQuestions.map((q, idx) => {
            return (
              <div
                key={q.id}
                className="bg-zinc-900/60 backdrop-blur-xl rounded-3xl border border-zinc-800/80 p-5 shadow-2xl hover:border-zinc-700 transition-all"
              >
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold px-2.5 py-0.5 rounded bg-zinc-800 text-zinc-300 border border-zinc-700/60">
                      #{idx + 1}
                    </span>
                    <span
                      className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                        q.type === 'mcq'
                          ? 'bg-blue-500/10 text-blue-400 border border-blue-500/20'
                          : 'bg-purple-500/10 text-purple-400 border border-purple-500/20'
                      }`}
                    >
                      {q.type === 'mcq' ? 'MCQ' : 'Fill in the Blank'}
                    </span>
                    <span className="text-xs text-zinc-400 bg-zinc-950 px-2 py-0.5 rounded font-medium border border-zinc-800">
                      Topic: {q.topic}
                    </span>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => openEditForm(q)}
                      className="p-1.5 text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 rounded-lg transition-colors cursor-pointer"
                      title="Edit Question"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setQuestionToDelete(q)}
                      className="p-1.5 text-rose-400 hover:bg-rose-500/10 rounded-lg transition-colors cursor-pointer"
                      title="Delete Question"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <p className="text-base font-bold text-zinc-100 mb-3">{q.question}</p>

                {q.type === 'mcq' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    {(['A', 'B', 'C', 'D'] as const).map((key) => {
                      const mcq = q as MCQQuestion;
                      const textMap = {
                        A: mcq.option_a,
                        B: mcq.option_b,
                        C: mcq.option_c,
                        D: mcq.option_d,
                      };
                      const isCorrect = mcq.correct_answer === key;

                      return (
                        <div
                          key={key}
                          className={`p-2.5 rounded-xl border flex items-center gap-2 ${
                            isCorrect
                              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300 font-semibold'
                              : 'bg-zinc-950/60 border-zinc-800 text-zinc-400'
                          }`}
                        >
                          <span
                            className={`w-5 h-5 rounded-md text-[11px] font-bold flex items-center justify-center shrink-0 ${
                              isCorrect ? 'bg-emerald-500 text-zinc-950' : 'bg-zinc-800 text-zinc-400'
                            }`}
                          >
                            {key}
                          </span>
                          <span className="truncate">{textMap[key]}</span>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="p-3 bg-purple-500/10 border border-purple-500/20 rounded-xl text-xs">
                    <span className="text-purple-400 font-medium">Accepted Answers: </span>
                    <strong className="text-zinc-100 font-mono">
                      {(q as FillInBlankQuestion).accepted_answers.join(' | ')}
                    </strong>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Add / Edit Question Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-zinc-900 border border-zinc-800 rounded-3xl max-w-lg w-full p-6 sm:p-7 shadow-2xl space-y-4 my-8 animate-in fade-in zoom-in-95">
            <h3 className="text-base font-bold text-zinc-100">
              {editingQuestion ? 'Edit Question' : 'Add New Question'}
            </h3>

            <form onSubmit={handleSaveQuestion} className="space-y-4 text-xs">
              {/* Type toggle */}
              <div>
                <label className="block font-semibold text-zinc-300 mb-1">Question Type</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setFormType('mcq')}
                    className={`py-2.5 px-3 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                      formType === 'mcq'
                        ? 'bg-blue-600 text-white border-blue-500 shadow-lg shadow-blue-600/25'
                        : 'bg-zinc-950/60 text-zinc-400 border-zinc-800'
                    }`}
                  >
                    Multiple Choice (MCQ)
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormType('fill_in_blank')}
                    className={`py-2.5 px-3 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                      formType === 'fill_in_blank'
                        ? 'bg-purple-600 text-white border-purple-500 shadow-lg shadow-purple-600/25'
                        : 'bg-zinc-950/60 text-zinc-400 border-zinc-800'
                    }`}
                  >
                    Fill in the Blank
                  </button>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-zinc-300 mb-1">Question Prompt *</label>
                <textarea
                  rows={3}
                  value={formQuestion}
                  onChange={(e) => setFormQuestion(e.target.value)}
                  placeholder="e.g. Choose the correct past participle form of write:"
                  required
                  className="w-full p-3 border border-zinc-800 rounded-xl bg-zinc-950 text-zinc-100 placeholder-zinc-500 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-zinc-300 mb-1">Topic / Section</label>
                  <input
                    type="text"
                    list="section-topics-list"
                    value={formTopic}
                    onChange={(e) => setFormTopic(e.target.value)}
                    placeholder="Select or type section..."
                    className="w-full p-3 border border-zinc-800 rounded-xl bg-zinc-950 text-zinc-100 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                  <datalist id="section-topics-list">
                    <option value="Gerunds, Participles, and Infinitives" />
                    <option value="Sentence Fragments" />
                    <option value="Parallelism" />
                  </datalist>
                </div>
                <div>
                  <label className="block font-semibold text-zinc-300 mb-1">Marks</label>
                  <input
                    type="number"
                    step="0.5"
                    min={0.1}
                    max={10}
                    value={formMarks}
                    onChange={(e) => setFormMarks(parseFloat(e.target.value) || 0.5)}
                    className="w-full p-3 border border-zinc-800 rounded-xl bg-zinc-950 text-zinc-100 focus:ring-2 focus:ring-blue-500 focus:outline-none font-mono"
                  />
                </div>
              </div>

              {/* Form type conditional fields */}
              {formType === 'mcq' ? (
                <div className="space-y-3 pt-2 border-t border-zinc-800">
                  <p className="font-semibold text-zinc-200">MCQ Options & Correct Answer:</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-medium text-zinc-400 mb-0.5">Option A *</label>
                      <input
                        type="text"
                        value={optA}
                        onChange={(e) => setOptA(e.target.value)}
                        placeholder="Option A text"
                        className="w-full p-2.5 border border-zinc-800 bg-zinc-950 text-zinc-100 rounded-xl"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-zinc-400 mb-0.5">Option B *</label>
                      <input
                        type="text"
                        value={optB}
                        onChange={(e) => setOptB(e.target.value)}
                        placeholder="Option B text"
                        className="w-full p-2.5 border border-zinc-800 bg-zinc-950 text-zinc-100 rounded-xl"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-zinc-400 mb-0.5">Option C *</label>
                      <input
                        type="text"
                        value={optC}
                        onChange={(e) => setOptC(e.target.value)}
                        placeholder="Option C text"
                        className="w-full p-2.5 border border-zinc-800 bg-zinc-950 text-zinc-100 rounded-xl"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-zinc-400 mb-0.5">Option D *</label>
                      <input
                        type="text"
                        value={optD}
                        onChange={(e) => setOptD(e.target.value)}
                        placeholder="Option D text"
                        className="w-full p-2.5 border border-zinc-800 bg-zinc-950 text-zinc-100 rounded-xl"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-zinc-300 mb-1">Select Correct Answer Key:</label>
                    <select
                      value={correctKey}
                      onChange={(e) => setCorrectKey(e.target.value as any)}
                      className="w-full p-3 border border-zinc-800 rounded-xl bg-zinc-950 font-semibold text-zinc-100 cursor-pointer"
                    >
                      <option value="A">Option A</option>
                      <option value="B">Option B</option>
                      <option value="C">Option C</option>
                      <option value="D">Option D</option>
                    </select>
                  </div>
                </div>
              ) : (
                <div className="pt-2 border-t border-zinc-800">
                  <label className="block font-semibold text-zinc-300 mb-1">
                    Accepted Answers (Comma-separated) *
                  </label>
                  <input
                    type="text"
                    value={acceptedAnswersStr}
                    onChange={(e) => setAcceptedAnswersStr(e.target.value)}
                    placeholder="e.g. learned, learnt"
                    className="w-full p-3 border border-zinc-800 rounded-xl bg-zinc-950 text-zinc-100 font-mono focus:ring-2 focus:ring-blue-500"
                  />
                  <p className="text-[11px] text-zinc-500 mt-1">
                    Example: <code className="bg-zinc-950 px-1.5 py-0.5 rounded border border-zinc-800">went, had gone</code> (Any match will be marked correct).
                  </p>
                </div>
              )}

              <div className="flex items-center gap-2 pt-4">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="flex-1 py-3 border border-zinc-800 text-zinc-300 font-semibold rounded-xl hover:bg-zinc-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-3 bg-blue-600 text-white font-bold rounded-xl hover:bg-blue-500 shadow-lg shadow-blue-600/30 cursor-pointer"
                >
                  Save Question
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Excel Upload Dialog Modal */}
      {showUploadModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-3xl max-w-md w-full p-6 sm:p-7 shadow-2xl space-y-4 animate-in fade-in zoom-in-95">
            <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center font-bold mx-auto">
              <FileSpreadsheet className="w-6 h-6" />
            </div>

            <div className="text-center">
              <h3 className="text-lg font-bold text-zinc-100">Upload Question Bank Excel</h3>
              <p className="text-xs text-zinc-400 mt-1">
                Upload a <code className="bg-zinc-950 px-1.5 py-0.5 rounded border border-zinc-800 text-zinc-300 font-mono">.xlsx</code> or{' '}
                <code className="bg-zinc-950 px-1.5 py-0.5 rounded border border-zinc-800 text-zinc-300 font-mono">.csv</code> file.
              </p>
            </div>

            <div className="border-2 border-dashed border-zinc-800 rounded-2xl p-6 text-center hover:border-emerald-500/50 transition-colors bg-zinc-950/60">
              <input
                type="file"
                accept=".xlsx, .xls, .csv"
                onChange={handleExcelQuestionUpload}
                disabled={isUploading}
                id="excel-question-input"
                className="hidden"
              />
              <label htmlFor="excel-question-input" className="cursor-pointer space-y-2 block">
                <Upload className="w-8 h-8 text-emerald-400 mx-auto" />
                <span className="text-xs font-semibold text-zinc-200 block">
                  {isUploading ? 'Processing Excel...' : 'Click to select Excel file'}
                </span>
                <span className="text-[11px] text-zinc-500 block">Supports MCQ & Fill-in-Blank formats</span>
              </label>
            </div>

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={downloadQuestionSampleExcel}
                className="text-xs text-blue-400 hover:underline flex items-center gap-1 font-semibold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> Download Template
              </button>
              <button
                type="button"
                onClick={() => setShowUploadModal(false)}
                className="py-2.5 px-4 border border-zinc-800 text-zinc-300 text-xs font-semibold rounded-xl hover:bg-zinc-800 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
      {/* AI Question Generator Modal (With Anti-Bot & Rate Limiting) */}
      {showAiModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl space-y-5 animate-in fade-in zoom-in-95 relative overflow-hidden">
            <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-purple-500 via-indigo-500 to-blue-500" />

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-purple-500/10 border border-purple-500/20 text-purple-400 flex items-center justify-center font-bold shadow-lg shadow-purple-500/10">
                  <Sparkles className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-zinc-100 flex items-center gap-2">
                    AI Question Generator
                  </h3>
                  <p className="text-xs text-zinc-400">Generate grammar questions with rate-limiting &amp; bot protection</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAiModal(false)}
                className="text-zinc-500 hover:text-zinc-300 p-1.5 rounded-xl hover:bg-zinc-800 transition-all cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleGenerateAi} className="space-y-4">
              {/* Anti-Bot Honeypot */}
              <div className="hidden" aria-hidden="true" style={{ display: 'none' }}>
                <input
                  type="text"
                  name="_ai_hp"
                  value={aiHoneypot}
                  onChange={(e) => setAiHoneypot(e.target.value)}
                  tabIndex={-1}
                  autoComplete="off"
                />
              </div>

              {/* Topic Selector */}
              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                  English Grammar Topic
                </label>
                <select
                  value={aiTopic}
                  onChange={(e) => setAiTopic(e.target.value)}
                  className="w-full bg-zinc-950/80 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs text-zinc-100 focus:outline-none focus:ring-2 focus:ring-purple-500"
                >
                  <option value="Gerunds, Participles, and Infinitives">Gerunds, Participles, and Infinitives</option>
                  <option value="Subject-Verb Agreement & Concord">Subject-Verb Agreement &amp; Concord</option>
                  <option value="Modal Auxiliaries & Conditionals">Modal Auxiliaries &amp; Conditionals</option>
                  <option value="Active & Passive Voice in Academic Context">Active &amp; Passive Voice in Academic Context</option>
                  <option value="Prepositions & Collocations">Prepositions &amp; Collocations</option>
                  <option value="Subjunctive Mood & Inversion">Subjunctive Mood &amp; Inversion</option>
                  <option value="Parallel Structure & Dangling Modifiers">Parallel Structure &amp; Dangling Modifiers</option>
                </select>
              </div>

              {/* Question Type & Marks */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1.5">Question Format</label>
                  <select
                    value={aiType}
                    onChange={(e) => setAiType(e.target.value as any)}
                    className="w-full bg-zinc-950/80 border border-zinc-800 rounded-xl px-3 py-2.5 text-xs text-zinc-100 focus:outline-none focus:ring-2 focus:ring-purple-500"
                  >
                    <option value="mcq">MCQ (4 Options)</option>
                    <option value="fill_in_blank">Fill in the Blank</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1.5">Marks Per Question</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.1"
                    max="10"
                    value={aiMarks}
                    onChange={(e) => setAiMarks(parseFloat(e.target.value) || 0.5)}
                    className="w-full bg-zinc-950/80 border border-zinc-800 rounded-xl px-3 py-2.5 text-xs text-zinc-100 font-mono focus:outline-none focus:ring-2 focus:ring-purple-500 font-bold"
                  />
                </div>
              </div>

              {/* Question Count Slider */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-zinc-300">Number of Questions to Generate</label>
                  <span className="text-xs font-mono font-bold text-purple-400 bg-purple-500/10 px-2 py-0.5 rounded-lg border border-purple-500/20">
                    {aiCount} Questions
                  </span>
                </div>
                <input
                  type="range"
                  min="1"
                  max="10"
                  value={aiCount}
                  onChange={(e) => setAiCount(parseInt(e.target.value, 10))}
                  className="w-full accent-purple-500 bg-zinc-800 rounded-lg cursor-pointer"
                />
              </div>

              {/* Abuse & Rate Limiting Notice */}
              <div className="bg-zinc-950/60 p-3 rounded-xl border border-zinc-800 text-[11px] text-zinc-400 flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <ShieldAlert className="w-3.5 h-3.5 text-purple-400" /> Rate Quota: Max 5 calls/min
                </span>
                <span className="text-emerald-400 font-mono text-[10px]">Protected by Anti-Abuse</span>
              </div>

              {/* Error / Cooldown Alert */}
              {aiError && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{aiError}</span>
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAiModal(false)}
                  className="flex-1 py-2.5 border border-zinc-800 text-zinc-300 text-xs font-semibold rounded-xl hover:bg-zinc-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isAiGenerating || aiCooldown > 0}
                  className="flex-1 py-2.5 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 disabled:from-zinc-800 disabled:to-zinc-800 disabled:text-zinc-500 disabled:cursor-not-allowed text-white font-bold text-xs rounded-xl shadow-lg shadow-purple-600/25 transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  {isAiGenerating ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-purple-200" /> Generating...
                    </>
                  ) : aiCooldown > 0 ? (
                    <>
                      <Clock className="w-4 h-4 text-amber-400 animate-spin" /> Cooldown ({aiCooldown}s)
                    </>
                  ) : (
                    <>
                      <Wand2 className="w-4 h-4" /> Generate &amp; Add to Bank
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Question Delete Modal */}
      {questionToDelete && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in-95">
            <div className="w-12 h-12 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-400 flex items-center justify-center font-bold mx-auto">
              <Trash2 className="w-6 h-6" />
            </div>

            <div className="text-center space-y-1">
              <h3 className="text-lg font-bold text-zinc-100">Delete Question?</h3>
              <p className="text-xs text-zinc-400 leading-relaxed line-clamp-3">
                Are you sure you want to delete <strong className="text-zinc-200">"{questionToDelete.question}"</strong>?
                This action cannot be undone.
              </p>
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setQuestionToDelete(null)}
                className="flex-1 py-2.5 border border-zinc-800 text-zinc-300 font-semibold text-xs rounded-xl hover:bg-zinc-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDeleteQuestion}
                className="flex-1 py-2.5 bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs rounded-xl shadow-lg shadow-rose-600/25 transition-all cursor-pointer"
              >
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
