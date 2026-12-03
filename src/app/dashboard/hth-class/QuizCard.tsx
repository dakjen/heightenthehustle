"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { submitQuiz, type QuizOutcome, type QuizView } from "./course-actions";
import { FormError, primaryButtonClass, secondaryButtonClass } from "@/app/components/form";

/** The short quiz at the end of a lesson. Passing it completes the lesson. */
export default function QuizCard({ lessonId, quiz }: { lessonId: number; quiz: QuizView }) {
  const router = useRouter();
  const [picks, setPicks] = useState<(number | null)[]>(() => quiz.questions.map(() => null));
  const [outcome, setOutcome] = useState<QuizOutcome | null>(null);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const [retaking, setRetaking] = useState(false);
  const alreadyPassed = Boolean(quiz.result?.passed);
  const total = quiz.questions.length;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (picks.some((p) => p === null)) return setError("Answer every question first.");
    startTransition(async () => {
      const res = await submitQuiz(lessonId, picks as number[]);
      if (res.error) return setError(res.error);
      setOutcome(res);
      router.refresh();
    });
  }

  function again() {
    setOutcome(null);
    setPicks(quiz.questions.map(() => null));
    setRetaking(true);
    setError("");
  }

  // Passed earlier and not retaking: a short confirmation, with the option to go again.
  if (alreadyPassed && !outcome && !retaking) {
    return (
      <section className="mt-6 hth-card p-6 sm:p-8" aria-labelledby="quiz-heading">
        <h2 id="quiz-heading" className="text-3xl text-gray-900">Quick quiz</h2>
        <p className="mt-2 flex items-center gap-2 font-semibold text-green-800">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-green-600 text-xs text-white" aria-hidden="true">✓</span>
          Passed: {quiz.result!.score} of {quiz.result!.total}
        </p>
        <button type="button" onClick={again} className="mt-4 text-sm font-semibold text-[#910000] underline underline-offset-2">Take it again</button>
      </section>
    );
  }

  return (
    <section className="mt-6 hth-card p-6 sm:p-8" aria-labelledby="quiz-heading">
      <h2 id="quiz-heading" className="text-3xl text-gray-900">Quick quiz</h2>
      <p className="mt-1 text-gray-600">
        {total} questions on what you&apos;d do with this lesson. Get {quiz.passMark} of {total} right to complete it. You can retake it as many times as you like.
      </p>

      <form onSubmit={submit} className="mt-6 space-y-8">
        {quiz.questions.map((question, i) => {
          const review = outcome?.review[i];
          return (
            <fieldset key={i} disabled={Boolean(outcome) || pending}>
              <legend className="text-lg font-semibold text-gray-900">{i + 1}. {question.q}</legend>
              <div className="mt-3 space-y-2">
                {question.options.map((option, j) => {
                  const picked = picks[i] === j;
                  const isRight = review && review.correct === j;
                  const isWrongPick = review && review.picked === j && review.correct !== j;
                  return (
                    <label key={j} className={`flex cursor-pointer items-start gap-3 rounded-lg border px-4 py-3 text-gray-900 ${
                      isRight ? "border-green-600 bg-green-50" : isWrongPick ? "border-[#910000] bg-[#f6e9e9]" : picked ? "border-[#910000] bg-white" : "border-gray-300 bg-white hover:border-gray-400"}`}>
                      <input type="radio" name={`q${i}`} checked={picked} onChange={() => setPicks((p) => p.map((v, k) => (k === i ? j : v)))} className="mt-1 h-4 w-4 text-[#910000] focus:ring-[#910000]/30" />
                      <span className="flex-1">{option}</span>
                      {isRight && <span className="shrink-0 text-sm font-semibold text-green-800">Right answer</span>}
                      {isWrongPick && <span className="shrink-0 text-sm font-semibold text-[#910000]">Your answer</span>}
                    </label>
                  );
                })}
              </div>
              {review && <p className="mt-3 rounded-lg bg-[#f6f6f6] px-4 py-3 text-sm text-gray-800"><strong>{review.picked === review.correct ? "Correct. " : "Not quite. "}</strong>{review.why}</p>}
            </fieldset>
          );
        })}

        <div aria-live="polite">
          {outcome && (
            <div className={`rounded-xl border px-5 py-4 ${outcome.passed ? "border-green-200 bg-green-50 text-green-900" : "border-amber-200 bg-amber-50 text-amber-900"}`}>
              <p className="text-lg font-semibold">{outcome.score} of {outcome.total} right. {outcome.passed ? "Passed. This lesson is complete." : `You need ${quiz.passMark}. Look over the notes above and try again.`}</p>
            </div>
          )}
        </div>
        <FormError message={error} />
        {outcome
          ? <button type="button" onClick={again} className={secondaryButtonClass}>{outcome.passed ? "Take it again" : "Try again"}</button>
          : <button type="submit" disabled={pending} className={primaryButtonClass}>{pending ? "Checking…" : "Check my answers"}</button>}
      </form>
    </section>
  );
}
