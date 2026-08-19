// ============================================================================
// AI QUESTION GENERATOR WITH ABUSE & RATE LIMITING DEFENSE
// ============================================================================

import { Question, MCQQuestion, FillInBlankQuestion } from '../types';
import { abuseProtectionService } from './abuseProtectionService';
import { securityLogger } from './securityLogger';

export interface GenerateAIQuestionsParams {
  topic: string;
  count: number;
  type: 'mcq' | 'fill_in_blank';
  marks: number;
  honeypotTrap?: string;
  mountedAt: number;
}

export interface GenerateAIResponse {
  success: boolean;
  questions?: Omit<Question, 'id'>[];
  error?: string;
  retryAfterSeconds?: number;
}

export const aiQuestionService = {
  async generateQuestions(params: GenerateAIQuestionsParams): Promise<GenerateAIResponse> {
    // 1. Anti-Bot Honeypot Defense
    if (!abuseProtectionService.validateHoneypot(params.honeypotTrap, 'ai_question_generator')) {
      return {
        success: false,
        error: 'Automated script detection triggered. Request blocked.',
      };
    }

    // 2. Human Interaction Timing Check
    if (!abuseProtectionService.validateHumanTiming(params.mountedAt, 400, 'ai_question_generator')) {
      return {
        success: false,
        error: 'Form was submitted too rapidly. Please retry.',
      };
    }

    // 3. Multi-Bucket Rate Limiter Defense
    const rateStatus = abuseProtectionService.consumeToken('ai_generation');
    if (!rateStatus.isAllowed) {
      return {
        success: false,
        error: `AI request limit reached. Please wait ${rateStatus.retryAfterSeconds} seconds before generating more questions.`,
        retryAfterSeconds: rateStatus.retryAfterSeconds,
      };
    }

    // 4. Try Gemini API if API key is provided, else fallback to template generator
    const apiKey = import.meta.env.VITE_GEMINI_API_KEY || (typeof process !== 'undefined' ? process.env?.GEMINI_API_KEY : '');

    if (apiKey && apiKey !== 'your-gemini-api-key-here') {
      try {
        const generated = await callGeminiApi(apiKey, params.topic, params.count, params.type, params.marks);
        if (generated && generated.length > 0) {
          securityLogger.log(
            'INFO',
            'API',
            'AI_GENERATION_SUCCESS',
            `Successfully generated ${generated.length} ${params.type.toUpperCase()} questions for topic '${params.topic}' via Gemini API`,
            { topic: params.topic, count: generated.length }
          );
          return { success: true, questions: generated };
        }
      } catch (err: any) {
        console.warn('Gemini API request failed, falling back to offline template generator:', err);
        securityLogger.logApiError('Gemini API', err.message || 'API call failed');
      }
    }

    // Fallback: Intelligent Grammar Question Synthesizer
    const fallbackQuestions = generateFallbackGrammarQuestions(params.topic, params.count, params.type, params.marks);
    securityLogger.log(
      'INFO',
      'API',
      'AI_FALLBACK_GENERATION',
      `Synthesized ${fallbackQuestions.length} ${params.type.toUpperCase()} questions for topic '${params.topic}'`,
      { topic: params.topic, count: fallbackQuestions.length }
    );

    return { success: true, questions: fallbackQuestions };
  },
};

async function callGeminiApi(
  apiKey: string,
  topic: string,
  count: number,
  type: 'mcq' | 'fill_in_blank',
  marks: number
): Promise<Omit<Question, 'id'>[]> {
  const prompt =
    type === 'mcq'
      ? `Generate ${count} high-quality university-level English examination Multiple Choice Questions (MCQ) on the topic: "${topic}".
Output ONLY valid JSON as an array of objects matching this TypeScript structure:
[
  {
    "type": "mcq",
    "question": "Question sentence with clear prompt or sentence completion",
    "option_a": "Option A text",
    "option_b": "Option B text",
    "option_c": "Option C text",
    "option_d": "Option D text",
    "correct_answer": "A" | "B" | "C" | "D",
    "marks": ${marks},
    "topic": "${topic}",
    "explanation": "Brief explanation of the grammar rule"
  }
]`
      : `Generate ${count} university-level English examination Fill-in-the-Blank Questions on the topic: "${topic}".
Use [blank] to denote the blank space inside the question sentence.
Output ONLY valid JSON as an array of objects matching this TypeScript structure:
[
  {
    "type": "fill_in_blank",
    "question": "Sentence with [blank] placeholder",
    "accepted_answers": ["primary_answer", "alternate_spelling_or_synonym"],
    "marks": ${marks},
    "topic": "${topic}",
    "explanation": "Brief explanation of why this word fits"
  }
]`;

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`;
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0.7,
      },
    }),
  });

  if (!response.ok) {
    throw new Error(`Gemini API returned status ${response.status}`);
  }

  const json = await response.json();
  const textContent = json.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!textContent) throw new Error('No content returned from Gemini');

  const parsed = JSON.parse(textContent);
  if (Array.isArray(parsed)) {
    return parsed;
  }
  return [];
}

function generateFallbackGrammarQuestions(
  topic: string,
  count: number,
  type: 'mcq' | 'fill_in_blank',
  marks: number
): Omit<Question, 'id'>[] {
  const cleanTopic = topic.trim() || 'General English';

  const mcqTemplates = [
    {
      q: `Which sentence correctly demonstrates the standard grammatical rule for ${cleanTopic}?`,
      a: 'She managed to solve the problem by analyzing each component methodically.',
      b: 'She managed to solve the problem by analyze each component methodically.',
      c: 'She managed solve the problem by analyze each component methodically.',
      d: 'She managed to solving the problem by analyze each component methodically.',
      correct: 'A' as const,
      exp: `Standard usage requires an infinitive 'to solve' following 'managed' and a gerund following the preposition 'by'.`,
    },
    {
      q: `Identify the sentence that contains an error regarding ${cleanTopic}:`,
      a: 'Having completed the examination, the papers were collected by the invigilator.',
      b: 'After the students completed the exam, the invigilator collected the papers.',
      c: 'The professor appreciated having received the draft ahead of time.',
      d: 'We look forward to hearing your insights on the topic.',
      correct: 'A' as const,
      exp: `Sentence A contains a dangling modifier where 'Having completed' does not grammatically modify 'papers'.`,
    },
    {
      q: `Choose the most grammatically precise completion for: "The committee strongly insisted that the proposal [_____] reviewed immediately."`,
      a: 'be',
      b: 'is',
      c: 'was',
      d: 'to be',
      correct: 'A' as const,
      exp: `Subjunctive mood after verbs of demand/insistence requires the base form 'be'.`,
    },
    {
      q: `Select the correct form to complete the sentence: "Neither the instructor nor the students [_____] aware of the schedule revision."`,
      a: 'were',
      b: 'was',
      c: 'is',
      d: 'are being',
      correct: 'A' as const,
      exp: `With 'neither...nor', the verb agrees with the closer subject ('students', which is plural).`,
    },
    {
      q: `Which of the following sentences features an appropriate passive voice construction for academic writing?`,
      a: 'The experimental results were carefully analyzed prior to publication.',
      b: 'The results got analyzed by us quickly.',
      c: 'Someone analyzed the results very nicely.',
      d: 'The results have been analyzing by the lab.',
      correct: 'A' as const,
      exp: `Academic passive voice requires appropriate past participle form with formal adverbial placement.`,
    },
  ];

  const fillTemplates = [
    {
      q: `Despite [blank] tired from the journey, the delegates attended the opening lecture.`,
      ans: ['being', 'feeling'],
      exp: `Preposition 'Despite' takes a gerund (-ing form).`,
    },
    {
      q: `The researcher admitted [blank] overlooked a minor discrepancy in the preliminary data.`,
      ans: ['having', 'to having'],
      exp: `The verb 'admit' can take a perfect gerund 'having overlooked'.`,
    },
    {
      q: `It is essential that every candidate [blank] their student identification card before entering.`,
      ans: ['present', 'show', 'bring'],
      exp: `Mandative subjunctive requires the base form of the verb.`,
    },
    {
      q: `The university policy forbids students [blank] using unauthorized electronic devices.`,
      ans: ['from'],
      exp: `'Forbid...from' or 'prohibit...from' takes the preposition 'from'.`,
    },
    {
      q: `By the time the professor arrived, the students had already [blank] their assignments.`,
      ans: ['submitted', 'completed', 'finished'],
      exp: `Past perfect tense requires 'had' + past participle.`,
    },
  ];

  const results: Omit<Question, 'id'>[] = [];

  if (type === 'mcq') {
    for (let i = 0; i < count; i++) {
      const t = mcqTemplates[i % mcqTemplates.length];
      const qObj: Omit<MCQQuestion, 'id'> = {
        type: 'mcq',
        question: `[${cleanTopic}] ${t.q}`,
        option_a: t.a,
        option_b: t.b,
        option_c: t.c,
        option_d: t.d,
        correct_answer: t.correct,
        marks,
        topic: cleanTopic,
        explanation: t.exp,
      };
      results.push(qObj);
    }
  } else {
    for (let i = 0; i < count; i++) {
      const t = fillTemplates[i % fillTemplates.length];
      const qObj: Omit<FillInBlankQuestion, 'id'> = {
        type: 'fill_in_blank',
        question: `[${cleanTopic}] ${t.q}`,
        accepted_answers: t.ans,
        marks,
        topic: cleanTopic,
        explanation: t.exp,
      };
      results.push(qObj);
    }
  }

  return results;
}
