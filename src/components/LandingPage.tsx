import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { UserCheck, ShieldCheck, BookOpen, Quote, ChevronLeft, ChevronRight, ArrowRight, Sparkles } from 'lucide-react';
import { storageService, subscribeStorage } from '../services/storageService';


const EDUCATIONAL_QUOTES = [
  {
    quote: "The limits of my language mean the limits of my world.",
    author: "Ludwig Wittgenstein",
    category: "Linguistics"
  },
  {
    quote: "Knowledge of language is the doorway to wisdom.",
    author: "Roger Bacon",
    category: "Wisdom"
  },
  {
    quote: "Grammar is the logic of speech, even as logic is the grammar of reason.",
    author: "Richard Trench",
    category: "Grammar & Logic"
  },
  {
    quote: "Education is not the learning of facts, but the training of the mind to think.",
    author: "Albert Einstein",
    category: "Education"
  },
  {
    quote: "To have another language is to possess a second soul.",
    author: "Charlemagne",
    category: "Languages"
  },
  {
    quote: "Language is the blood of the soul into which thoughts run and out of which they grow.",
    author: "Oliver Wendell Holmes Sr.",
    category: "Mastery"
  },
  {
    quote: "By learning you will teach, by teaching you will learn.",
    author: "Latin Proverb",
    category: "Learning"
  }
];

const QuoteCarousel: React.FC = () => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [touchStart, setTouchStart] = useState<number | null>(null);
  const [touchEnd, setTouchEnd] = useState<number | null>(null);
  const [isPaused, setIsPaused] = useState(false);

  const minSwipeDistance = 40;

  const handleNext = useCallback(() => {
    setCurrentIndex((prev) => (prev + 1) % EDUCATIONAL_QUOTES.length);
  }, []);

  const handlePrev = useCallback(() => {
    setCurrentIndex((prev) => (prev - 1 + EDUCATIONAL_QUOTES.length) % EDUCATIONAL_QUOTES.length);
  }, []);

  useEffect(() => {
    if (isPaused) return;
    const timer = setInterval(() => {
      handleNext();
    }, 5000);
    return () => clearInterval(timer);
  }, [isPaused, handleNext]);

  const onTouchStart = (e: React.TouchEvent) => {
    setTouchEnd(null);
    setTouchStart(e.targetTouches[0].clientX);
    setIsPaused(true);
  };

  const onTouchMove = (e: React.TouchEvent) => {
    setTouchEnd(e.targetTouches[0].clientX);
  };

  const onTouchEnd = () => {
    if (!touchStart || !touchEnd) return;
    const distance = touchStart - touchEnd;
    const isLeftSwipe = distance > minSwipeDistance;
    const isRightSwipe = distance < -minSwipeDistance;

    if (isLeftSwipe) {
      handleNext();
    } else if (isRightSwipe) {
      handlePrev();
    }
    setIsPaused(false);
  };

  const currentQuote = EDUCATIONAL_QUOTES[currentIndex];

  return (
    <div
      className="mt-6 sm:mt-10 bg-zinc-900/60 backdrop-blur-xl border border-zinc-800/80 rounded-2xl sm:rounded-3xl p-5 sm:p-8 shadow-2xl relative overflow-hidden group select-none"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
    >
      <div className="absolute -top-12 -left-12 w-40 h-40 bg-blue-600/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-12 -right-12 w-40 h-40 bg-indigo-600/10 rounded-full blur-3xl pointer-events-none" />

      <div className="relative z-10 flex flex-col items-center text-center space-y-3">
        <div className="flex items-center gap-2">
          <span className="w-7 h-7 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-400 flex items-center justify-center">
            <Quote className="w-3.5 h-3.5" />
          </span>
          <span className="text-[11px] font-bold tracking-wider uppercase text-blue-400/90 bg-blue-500/10 px-3 py-1 rounded-full border border-blue-500/20">
            {currentQuote.category}
          </span>
        </div>

        <div className="min-h-[80px] flex flex-col justify-center max-w-2xl mx-auto px-2">
          <p key={currentIndex} className="text-sm sm:text-lg font-medium text-zinc-100 italic leading-relaxed animate-in fade-in zoom-in-95 duration-300">
            &ldquo;{currentQuote.quote}&rdquo;
          </p>
          <p key={`author-${currentIndex}`} className="text-xs font-semibold text-zinc-400 mt-2 animate-in fade-in duration-500">
            &mdash; {currentQuote.author}
          </p>
        </div>

        <div className="flex items-center justify-between w-full pt-1">
          <button
            onClick={handlePrev}
            aria-label="Previous Quote"
            className="w-9 h-9 flex items-center justify-center rounded-xl bg-zinc-800/80 hover:bg-zinc-700 text-zinc-300 hover:text-white border border-zinc-700/60 transition-all cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-1.5">
            {EDUCATIONAL_QUOTES.map((_, idx) => (
              <button
                key={idx}
                onClick={() => setCurrentIndex(idx)}
                aria-label={`Go to quote ${idx + 1}`}
                className={`h-2 rounded-full transition-all cursor-pointer ${
                  idx === currentIndex
                    ? 'w-5 bg-blue-500'
                    : 'w-2 bg-zinc-700 hover:bg-zinc-600'
                }`}
              />
            ))}
          </div>

          <button
            onClick={handleNext}
            aria-label="Next Quote"
            className="w-9 h-9 flex items-center justify-center rounded-xl bg-zinc-800/80 hover:bg-zinc-700 text-zinc-300 hover:text-white border border-zinc-700/60 transition-all cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

interface LandingPageProps {
  adminLoggedIn?: boolean;
  studentCount?: number;
  questionCount?: number;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  adminLoggedIn = false,
}) => {
  const [demoExamOpen, setDemoExamOpen] = useState<boolean>(() => storageService.getDemoExamOpen());

  useEffect(() => {
    const update = () => setDemoExamOpen(storageService.getDemoExamOpen());
    const unsub = subscribeStorage(update);
    return () => unsub();
  }, []);

  return (
    <div className="max-w-2xl mx-auto px-4 py-6 sm:py-14">
      {/* Hero Header */}
      <div className="text-center space-y-3 mb-7 sm:mb-12">
        <h1 className="text-3xl sm:text-5xl font-black text-zinc-100 tracking-tight leading-tight">
          Advanced Classtest{' '}
          <span className="bg-gradient-to-r from-blue-400 to-indigo-400 bg-clip-text text-transparent">
            Examination System
          </span>
        </h1>
        <p className="text-zinc-400 max-w-sm mx-auto text-sm sm:text-base leading-relaxed">
          Fast, modern online evaluation with automated grading and randomized question sets.
        </p>
      </div>

      {/* Main Action Card — Student Portal */}
      <div className="bg-zinc-900/60 backdrop-blur-xl rounded-2xl sm:rounded-3xl border border-zinc-800/80 p-5 sm:p-8 shadow-2xl hover:border-blue-500/40 transition-all relative overflow-hidden group">
        <div className="absolute top-0 right-0 w-40 h-40 bg-blue-500/10 rounded-full blur-2xl pointer-events-none group-hover:bg-blue-500/20 transition-all" />

        <div className="flex items-start gap-4">
          <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl sm:rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center font-bold shadow-lg shadow-blue-600/30 shrink-0">
            <UserCheck className="w-6 h-6 sm:w-7 sm:h-7" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-xl sm:text-2xl font-bold text-zinc-100 tracking-tight">Student Exam Portal</h2>
            <p className="text-zinc-400 text-sm mt-1 leading-relaxed">
              {demoExamOpen
                ? 'Enter your Student ID to verify enrollment, begin your exam, or launch instant demo mode.'
                : 'Enter your Student ID to verify enrollment and begin your examination.'}
            </p>
          </div>
        </div>

        <div className="mt-6 space-y-3">
          <div className={demoExamOpen ? 'grid grid-cols-1 sm:grid-cols-2 gap-3' : ''}>
            <Link
              to="/student"
              id="student-portal-btn"
              className="w-full bg-blue-600 hover:bg-blue-500 active:bg-blue-700 text-white font-bold py-3.5 px-4 rounded-xl sm:rounded-2xl text-sm transition-all shadow-lg shadow-blue-600/30 flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98]"
            >
              Take Student Exam <ArrowRight className="w-4 h-4" />
            </Link>

            {demoExamOpen && (
              <Link
                to="/student?demo=true"
                id="try-demo-btn"
                className="w-full bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 active:from-amber-700 active:to-amber-600 text-zinc-950 font-black py-3.5 px-4 rounded-xl sm:rounded-2xl text-sm transition-all shadow-lg shadow-amber-500/25 flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98]"
              >
                <Sparkles className="w-4 h-4 text-zinc-950 fill-zinc-950" />
                <span>Try Demo (Random Data)</span>
              </Link>
            )}
          </div>

          <p className="text-center text-xs text-zinc-500 pt-1">
            Sample Student ID: <code className="bg-zinc-800/80 border border-zinc-700/50 px-1.5 py-0.5 rounded-md text-zinc-300 font-mono text-[11px]">2025200000117</code>
            {demoExamOpen && (
              <>
                <span className="mx-1 text-zinc-600">•</span>
                <span className="text-amber-400 font-medium">Try Demo</span> requires no ID!
              </>
            )}
          </p>
        </div>
      </div>



      {/* Interactive Quote Carousel */}
      <QuoteCarousel />
    </div>
  );
};
