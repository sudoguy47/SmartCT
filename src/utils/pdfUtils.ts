import jsPDF from 'jspdf';
import { ExamResult } from '../types';

/**
 * Draws a crisp vector red heart shape in jsPDF document at specified (centerX, centerY).
 */
function drawVectorHeart(doc: jsPDF, centerX: number, centerY: number, size = 2.6) {
  doc.setFillColor(244, 63, 94); // Rose Red (#f43f5e)
  const r = size / 2;
  doc.ellipse(centerX - r / 1.3, centerY - r / 2.2, r / 1.3, r / 1.3, 'F');
  doc.ellipse(centerX + r / 1.3, centerY - r / 2.2, r / 1.3, r / 1.3, 'F');
  doc.triangle(
    centerX - r * 1.4,
    centerY - r / 4,
    centerX + r * 1.4,
    centerY - r / 4,
    centerX,
    centerY + r * 1.25,
    'F'
  );
}

/**
 * Downloads a crisp, professionally formatted PDF result sheet for any student.
 */
export function downloadResultPDF(result: ExamResult, customCategoryTitle?: string) {
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 15;
  let y = 15;

  const checkPageBreak = (neededHeight: number) => {
    if (y + neededHeight > pageHeight - margin) {
      doc.addPage();
      y = 15;
      // Header line on new page
      doc.setDrawColor(226, 232, 240);
      doc.line(margin, y, pageWidth - margin, y);
      y += 8;
    }
  };

  // Header Banner (32mm tall)
  doc.setFillColor(30, 41, 59); // Dark Slate Blue
  doc.rect(0, 0, pageWidth, 32, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('SmartCT Examination System', margin, 15);

  if (customCategoryTitle) {
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(203, 213, 225);
    doc.text(customCategoryTitle, margin, 24);
  }

  // Credit Positioned at Bottom of Top Bar (y = 25) — Excluded for category reports (Highest, Average, Marginal) to keep them clean
  if (!customCategoryTitle) {
    const creditY = 25;
    const rightX = pageWidth - margin;

    doc.setFontSize(9);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(255, 255, 255);
    const shreyasText = 'Shreyas';
    const shreyasWidth = doc.getTextWidth(shreyasText);
    doc.text(shreyasText, rightX - shreyasWidth, creditY);

    const heartX = rightX - shreyasWidth - 2.8;
    drawVectorHeart(doc, heartX, creditY - 1.2, 2.6);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(203, 213, 225);
    const madeWithText = 'Made with';
    const madeWithWidth = doc.getTextWidth(madeWithText);
    doc.text(madeWithText, heartX - 2.8 - madeWithWidth, creditY);
  }





  const percentage = Math.round((result.score / (result.total_possible_score || 10)) * 100);
  const isPassed = percentage >= 50;

  y = 42;

  // Student Info Box
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, y, pageWidth - margin * 2, 34, 3, 3, 'FD');

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(result.student_name, margin + 6, y + 10);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text(`Student ID: ${result.student_id}   |   Batch: ${result.roll}   |   Course: ${result.course}`, margin + 6, y + 18);
  doc.text(`Submission Timestamp: ${new Date(result.submitted_at).toLocaleString()}`, margin + 6, y + 26);

  // Status Badge
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  if (isPassed) {
    doc.setFillColor(220, 252, 231);
    doc.setDrawColor(134, 239, 172);
    doc.setTextColor(22, 101, 52);
  } else {
    doc.setFillColor(254, 226, 226);
    doc.setDrawColor(252, 165, 165);
    doc.setTextColor(153, 27, 27);
  }
  const statusText = isPassed ? 'PASSED' : 'NEEDS IMPROVEMENT';
  doc.roundedRect(pageWidth - margin - 46, y + 7, 40, 10, 2, 2, 'FD');
  doc.text(statusText, pageWidth - margin - 26, y + 13.5, { align: 'center' });

  y += 42;

  // Metric Summary Cards
  const cardWidth = (pageWidth - margin * 2 - 15) / 4;
  const metrics = [
    { label: 'TOTAL SCORE', val: `${result.score} / ${result.total_possible_score}`, color: [37, 99, 235] },
    { label: 'PERCENTAGE', val: `${percentage}%`, color: isPassed ? [16, 185, 129] : [239, 68, 68] },
    { label: 'CORRECT', val: `${result.correct_count}`, color: [16, 185, 129] },
    { label: 'WRONG', val: `${result.wrong_count}`, color: [239, 68, 68] }
  ];

  metrics.forEach((m, idx) => {
    const x = margin + idx * (cardWidth + 5);
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(x, y, cardWidth, 20, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(m.label, x + cardWidth / 2, y + 6, { align: 'center' });

    doc.setFontSize(11);
    doc.setTextColor(m.color[0], m.color[1], m.color[2]);
    doc.text(String(m.val), x + cardWidth / 2, y + 15, { align: 'center' });
  });

  y += 28;

  // Question Breakdown Section Header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text('DETAILED QUESTION REVIEW & ANSWER SHEET', margin, y);

  doc.setDrawColor(203, 213, 225);
  doc.line(margin, y + 3, pageWidth - margin, y + 3);

  y += 10;

  const contentWidth = pageWidth - margin * 2 - 8; // Available width inside box (8mm padding)
  const qTitleWidth = contentWidth - 32; // Reserve 32mm for score badge at top right

  // Iterate over question responses
  result.answers.forEach((ans, idx) => {
    const q = result.questions[idx];
    const qText = q ? q.question : `Question ${idx + 1}`;
    const topic = q ? q.topic || 'Grammar' : 'Grammar';

    // 1. Format & wrap Question Title
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    const splitQText = doc.splitTextToSize(`Q${idx + 1}. [${topic}] ${qText}`, qTitleWidth);
    const qTextHeight = splitQText.length * 4.5;

    // 2. Format & wrap Student Answer
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    const studentAnsStr = `Student Answer: ${ans.student_answer || 'Not Answered'}`;
    const splitStudentAns = doc.splitTextToSize(studentAnsStr, contentWidth);
    const studentAnsHeight = splitStudentAns.length * 4;

    // 3. Format & wrap Correct Answer
    const correctAnsStr = `Correct Answer: ${ans.correct_answer}`;
    const splitCorrectAns = doc.splitTextToSize(correctAnsStr, contentWidth);
    const correctAnsHeight = splitCorrectAns.length * 4;

    // 4. Format & wrap Explanation
    const expStr = q?.explanation ? `Explanation: ${q.explanation}` : '';
    const splitExpText = expStr ? doc.splitTextToSize(expStr, contentWidth) : [];
    const expHeight = splitExpText.length > 0 ? splitExpText.length * 4 + 2 : 0;

    // Total Card Box Height
    const boxHeight = qTextHeight + studentAnsHeight + correctAnsHeight + expHeight + 12;

    checkPageBreak(boxHeight + 5);

    // Question Container Box
    doc.setFillColor(ans.is_correct ? 248 : 254, ans.is_correct ? 250 : 242, ans.is_correct ? 252 : 242);
    doc.setDrawColor(ans.is_correct ? 226 : 252, ans.is_correct ? 232 : 165, ans.is_correct ? 240 : 165);
    doc.roundedRect(margin, y, pageWidth - margin * 2, boxHeight, 2, 2, 'FD');

    // Score Badge Pill (Top Right)
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    if (ans.is_correct) {
      doc.setFillColor(220, 252, 231);
      doc.setDrawColor(134, 239, 172);
      doc.setTextColor(22, 101, 52);
      doc.roundedRect(pageWidth - margin - 26, y + 4, 22, 6, 1.5, 1.5, 'FD');
      doc.text(`+${ans.marks_obtained} Correct`, pageWidth - margin - 15, y + 8.2, { align: 'center' });
    } else {
      doc.setFillColor(254, 226, 226);
      doc.setDrawColor(252, 165, 165);
      doc.setTextColor(153, 27, 27);
      doc.roundedRect(pageWidth - margin - 26, y + 4, 22, 6, 1.5, 1.5, 'FD');
      doc.text(`0 Incorrect`, pageWidth - margin - 15, y + 8.2, { align: 'center' });
    }

    // Draw Question Title
    let currentY = y + 7;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(30, 41, 59);
    doc.text(splitQText, margin + 4, currentY);

    currentY += qTextHeight + 2;

    // Draw Student Answer
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(ans.is_correct ? 22 : 220, ans.is_correct ? 163 : 38, ans.is_correct ? 74 : 38);
    doc.text(splitStudentAns, margin + 4, currentY);

    currentY += studentAnsHeight + 2;

    // Draw Correct Answer
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(37, 99, 235);
    doc.text(splitCorrectAns, margin + 4, currentY);

    currentY += correctAnsHeight + 2;

    // Draw Explanation if present
    if (splitExpText.length > 0) {
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text(splitExpText, margin + 4, currentY);
    }

    y += boxHeight + 4;
  });

  // Page Numbers & Credit Footer
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    const footerText = `SmartCT Automated Assessment Engine   |   Page ${i} of ${totalPages}`;
    doc.text(footerText, pageWidth / 2, pageHeight - 8, { align: 'center' });
  }


  // File Download
  const sanitizeName = result.student_name.replace(/[^a-zA-Z0-9]/g, '_');
  const catPrefix = customCategoryTitle
    ? customCategoryTitle.replace(/[^a-zA-Z0-9]/g, '_').substring(0, 15)
    : 'Result_Sheet';
  doc.save(`${sanitizeName}_${catPrefix}.pdf`);
}

/**
 * Returns a random result among students who scored the HIGHEST score.
 */
export function getHighestResult(results: ExamResult[]): ExamResult | null {
  if (!results || results.length === 0) return null;
  const maxScore = Math.max(...results.map((r) => r.score));
  const topCandidates = results.filter((r) => r.score === maxScore);
  const randomIndex = Math.floor(Math.random() * topCandidates.length);
  return topCandidates[randomIndex];
}

/**
 * Returns a random result among students whose score is closest to AVERAGE.
 */
export function getAverageResult(results: ExamResult[]): ExamResult | null {
  if (!results || results.length === 0) return null;
  const avgPct =
    results.reduce((acc, r) => acc + (r.score / (r.total_possible_score || 10)) * 100, 0) / results.length;

  let minDiff = Infinity;
  results.forEach((r) => {
    const pct = (r.score / (r.total_possible_score || 10)) * 100;
    const diff = Math.abs(pct - avgPct);
    if (diff < minDiff) minDiff = diff;
  });

  const candidates = results.filter((r) => {
    const pct = (r.score / (r.total_possible_score || 10)) * 100;
    return Math.abs(pct - avgPct) <= minDiff + 0.001;
  });

  return candidates[Math.floor(Math.random() * candidates.length)];
}

/**
 * Returns a random result among MARGINAL students (Must have at least 41% score).
 * Picks from students with score percentage >= 41% (closest to 41%).
 */
export function getMarginalResult(results: ExamResult[]): ExamResult | null {
  if (!results || results.length === 0) return null;

  // Filter students with percentage >= 41% (must be at least 41%)
  const marginalPool = results.filter((r) => {
    const pct = (r.score / (r.total_possible_score || 10)) * 100;
    return pct >= 41;
  });

  const pool = marginalPool.length > 0 ? marginalPool : results;

  let minDiff = Infinity;
  pool.forEach((r) => {
    const pct = (r.score / (r.total_possible_score || 10)) * 100;
    const diff = Math.abs(pct - 41);
    if (diff < minDiff) minDiff = diff;
  });

  const candidates = pool.filter((r) => {
    const pct = (r.score / (r.total_possible_score || 10)) * 100;
    return Math.abs(pct - 41) <= minDiff + 0.001;
  });

  return candidates[Math.floor(Math.random() * candidates.length)];
}

