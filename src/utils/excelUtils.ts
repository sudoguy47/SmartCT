import * as XLSX from 'xlsx';
import { Question, Student, ExamResult, MCQQuestion, FillInBlankQuestion } from '../types';
import { isDemoStudent } from './demoUtils';
import { inputValidator } from '../services/inputValidator';

/**
 * Parses an uploaded Excel/CSV file into Student objects with strict validation and sanitization
 */
export async function parseStudentsExcel(file: File): Promise<Omit<Student, 'id'>[]> {
  return new Promise((resolve, reject) => {
    // 1. Validate File Metadata (Size, MIME, Extension)
    const fileValidation = inputValidator.validateUploadedFile(file);
    if (!fileValidation.isValid) {
      return reject(new Error(fileValidation.error || 'Invalid file format.'));
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];
        const jsonRows: Record<string, any>[] = XLSX.utils.sheet_to_json(worksheet, { defval: '' });

        const students: Omit<Student, 'id'>[] = [];

        jsonRows.forEach((row) => {
          // Normalize key names
          const keys = Object.keys(row);
          const getVal = (possibleNames: string[]) => {
            const foundKey = keys.find((k) =>
              possibleNames.some(
                (p) =>
                  k.trim().toLowerCase().replace(/[^a-z0-9]/g, '') ===
                  p.toLowerCase().replace(/[^a-z0-9]/g, '')
              )
            );
            return foundKey ? String(row[foundKey]).trim() : '';
          };

          const rawId = getVal(['student_id', 'studentid', 'student id', 'id']);
          const rawName = getVal(['name', 'student name', 'studentname']);
          const rawRoll = getVal(['batch', 'roll', 'roll no', 'roll number', 'rollno', 'roll_no']);
          const rawCourse = getVal(['program', 'course', 'degree', 'department']);

          if (rawId && rawName) {
            const studentValidation = inputValidator.validateStudent({
              student_id: rawId,
              name: rawName,
              roll: rawRoll || 'N/A',
              course: rawCourse || 'General English',
            });

            if (studentValidation.isValid && studentValidation.sanitizedValue) {
              students.push(studentValidation.sanitizedValue);
            }
          }
        });

        resolve(students);
      } catch (err: any) {
        reject(new Error('Failed to parse Excel file. Please ensure it is a valid, uncorrupted .xlsx or .csv file.'));
      }
    };
    reader.onerror = () => reject(new Error('Error reading file.'));
    reader.readAsArrayBuffer(file);
  });
}

/**
 * Parses an uploaded Excel/CSV file into Question objects with strict validation and sanitization
 */
export async function parseQuestionsExcel(file: File): Promise<Omit<Question, 'id'>[]> {
  return new Promise((resolve, reject) => {
    // 1. Validate File Metadata
    const fileValidation = inputValidator.validateUploadedFile(file);
    if (!fileValidation.isValid) {
      return reject(new Error(fileValidation.error || 'Invalid file format.'));
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];
        const jsonRows: Record<string, any>[] = XLSX.utils.sheet_to_json(worksheet, { defval: '' });

        const questions: Omit<Question, 'id'>[] = [];

        jsonRows.forEach((row) => {
          const keys = Object.keys(row);
          const getVal = (possibleNames: string[]) => {
            const foundKey = keys.find((k) =>
              possibleNames.some(
                (p) =>
                  k.trim().toLowerCase().replace(/[^a-z0-9]/g, '') ===
                  p.toLowerCase().replace(/[^a-z0-9]/g, '')
              )
            );
            return foundKey ? String(row[foundKey]).trim() : '';
          };

          const typeRaw = getVal(['type', 'question type', 'questiontype']).toLowerCase();
          const questionText = getVal(['question', 'question text', 'questiontext']);
          const topic = getVal(['topic', 'category', 'section']) || 'General';
          const marksNum = parseFloat(getVal(['marks', 'points', 'mark'])) || 0.5;

          if (!questionText) return;

          const isMCQ = typeRaw.includes('mcq') || getVal(['option a', 'optiona', 'a']) !== '';

          if (isMCQ) {
            const optA = getVal(['option a', 'optiona', 'a']);
            const optB = getVal(['option b', 'optionb', 'b']);
            const optC = getVal(['option c', 'optionc', 'c']);
            const optD = getVal(['option d', 'optiond', 'd']);
            let rawCorrect = getVal(['correct answer', 'correctanswer', 'answer', 'correct']).toUpperCase();

            let correct_answer: 'A' | 'B' | 'C' | 'D' = 'A';
            if (['A', 'B', 'C', 'D'].includes(rawCorrect)) {
              correct_answer = rawCorrect as 'A' | 'B' | 'C' | 'D';
            } else if (rawCorrect.toLowerCase() === optB.toLowerCase()) {
              correct_answer = 'B';
            } else if (rawCorrect.toLowerCase() === optC.toLowerCase()) {
              correct_answer = 'C';
            } else if (rawCorrect.toLowerCase() === optD.toLowerCase()) {
              correct_answer = 'D';
            }

            const qValidation = inputValidator.validateQuestion({
              type: 'mcq',
              question: questionText,
              option_a: optA || 'Option A',
              option_b: optB || 'Option B',
              option_c: optC || 'Option C',
              option_d: optD || 'Option D',
              correct_answer,
              marks: marksNum,
              topic,
            });

            if (qValidation.isValid && qValidation.sanitizedValue) {
              questions.push(qValidation.sanitizedValue);
            }
          } else {
            // Fill in the blank
            const rawAccepted = getVal(['accepted answers', 'acceptedanswers', 'answers', 'answer']);
            const accepted_answers = rawAccepted
              ? rawAccepted
                  .split(/[,;/|]+/)
                  .map((a) => a.trim())
                  .filter(Boolean)
              : ['correct'];

            const qValidation = inputValidator.validateQuestion({
              type: 'fill_in_blank',
              question: questionText,
              accepted_answers,
              marks: marksNum,
              topic,
            });

            if (qValidation.isValid && qValidation.sanitizedValue) {
              questions.push(qValidation.sanitizedValue);
            }
          }
        });

        resolve(questions);
      } catch (err: any) {
        reject(new Error('Failed to parse Excel file. Please ensure it is a valid .xlsx or .csv file.'));
      }
    };
    reader.onerror = () => reject(new Error('Error reading file.'));
    reader.readAsArrayBuffer(file);
  });
}

/**
 * Generates and downloads Sample Excel template for Students
 */
export function downloadStudentSampleExcel() {
  const sampleData = [
    {
      'Student ID': '2025200000117',
      Name: 'Sarah Connor',
      Batch: '101',
      Program: 'B.A. English Literature',
    },
    {
      'Student ID': '2025200000118',
      Name: 'Michael Scott',
      Batch: '102',
      Program: 'B.Com. Management',
    },
    {
      'Student ID': '2025200000119',
      Name: 'Pam Beesly',
      Batch: '103',
      Program: 'B.A. Fine Arts',
    },
  ];

  const worksheet = XLSX.utils.json_to_sheet(sampleData);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Students');
  XLSX.writeFile(workbook, 'Students_Import_Template.xlsx');
}

/**
 * Generates and downloads Sample Excel template for Question Bank
 */
export function downloadQuestionSampleExcel() {
  const sampleData = [
    {
      Type: 'MCQ',
      Question: 'Choose the correct synonym for "Benevolent":',
      'Option A': 'Kind',
      'Option B': 'Cruel',
      'Option C': 'Selfish',
      'Option D': 'Greedy',
      'Correct Answer': 'A',
      Marks: 1,
      Topic: 'Vocabulary',
    },
    {
      Type: 'Fill in the Blank',
      Question: 'Write the simple past tense of "learn":',
      'Option A': '',
      'Option B': '',
      'Option C': '',
      'Option D': '',
      'Accepted Answers': 'learned, learnt',
      Marks: 1,
      Topic: 'Tenses',
    },
  ];

  const worksheet = XLSX.utils.json_to_sheet(sampleData);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Question Bank');
  XLSX.writeFile(workbook, 'Question_Bank_Import_Template.xlsx');
}

/**
 * Exports exam results to Excel file with CSV / Spreadsheet Formula Injection Protection
 */
export function exportResultsToExcel(results: ExamResult[], filenamePrefix = 'Exam_Results') {
  const exportData = results.map((r) => {
    const isDemo = isDemoStudent(r.student_id, r.student_name);
    return {
      'Exam Mode': isDemo ? 'Demo Mode' : 'Actual Student',
      'Student ID': inputValidator.sanitizeForSpreadsheet(r.student_id),
      Name: inputValidator.sanitizeForSpreadsheet(r.student_name),
      Roll: inputValidator.sanitizeForSpreadsheet(r.roll),
      Course: inputValidator.sanitizeForSpreadsheet(r.course),
      Score: `${r.score} / ${r.total_possible_score}`,
      Percentage: `${Math.round((r.score / (r.total_possible_score || 10)) * 100)}%`,
      'Correct Answers': r.correct_count,
      'Wrong Answers': r.wrong_count,
      'Submitted At': new Date(r.submitted_at).toLocaleString(),
    };
  });

  const worksheet = XLSX.utils.json_to_sheet(exportData);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Exam Results');
  XLSX.writeFile(workbook, `${filenamePrefix}_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

/**
 * Exports complete student roster with exam completion status and scores
 */
export function exportStudentRosterWithResultsToExcel(students: Student[], results: ExamResult[]) {
  const resultsMap = new Map<string, ExamResult>();
  results.forEach((r) => resultsMap.set(r.student_id.trim().toLowerCase(), r));

  const exportData = students.map((s) => {
    const isDemo = isDemoStudent(s.student_id, s.name);
    const res = resultsMap.get(s.student_id.trim().toLowerCase());
    if (res) {
      const pct = Math.round((res.score / (res.total_possible_score || 10)) * 100);
      return {
        'Account Type': isDemo ? 'Demo Mode' : 'Actual Student',
        'Student ID': inputValidator.sanitizeForSpreadsheet(s.student_id),
        Name: inputValidator.sanitizeForSpreadsheet(s.name),
        Batch: inputValidator.sanitizeForSpreadsheet(s.roll),
        Program: inputValidator.sanitizeForSpreadsheet(s.course),
        'Exam Status': 'Completed',
        'Score Obtained': `${res.score} / ${res.total_possible_score}`,
        Percentage: `${pct}%`,
        'Correct Answers': res.correct_count,
        'Wrong Answers': res.wrong_count,
        'Submission Time': new Date(res.submitted_at).toLocaleString(),
      };
    }
    return {
      'Account Type': isDemo ? 'Demo Mode' : 'Actual Student',
      'Student ID': inputValidator.sanitizeForSpreadsheet(s.student_id),
      Name: inputValidator.sanitizeForSpreadsheet(s.name),
      Batch: inputValidator.sanitizeForSpreadsheet(s.roll),
      Program: inputValidator.sanitizeForSpreadsheet(s.course),
      'Exam Status': 'Pending',
      'Score Obtained': 'N/A',
      Percentage: 'N/A',
      'Correct Answers': 'N/A',
      'Wrong Answers': 'N/A',
      'Submission Time': 'N/A',
    };
  });

  const worksheet = XLSX.utils.json_to_sheet(exportData);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Students Directory');
  XLSX.writeFile(workbook, `Student_Directory_Full_Report_${new Date().toISOString().slice(0, 10)}.xlsx`);
}
