"use client";

import GameScene from "@/components/game/GameScene";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

const TIME_LIMIT = 25;
const TOTAL_QUESTIONS = 7;

interface Feedback {
    isCorrect: boolean;
    timedOut: boolean;
    rarityTier: number | null;
    pointsEarned: number;
}

interface Suggestion {
    birdID: string;
    commonName: string;
    originalAnswer: string;
    matchType: "ALIAS" | "FUZZY";
}

export default function PlayPage() {
    const router = useRouter();

    const [gameID, setGameID] = useState("");
    const [question, setQuestion] = useState("");
    const [position, setPosition] = useState(0);
    const [deadlineAt, setDeadlineAt] = useState("");

    const [answer, setAnswer] = useState("");
    const [secondsLeft, setSecondsLeft] = useState(TIME_LIMIT);
    const [feedback, setFeedback] = useState<Feedback | null>(null);

    const [pendingSuggestion, setPendingSuggestion] =
        useState<Suggestion | null>(null);

    const [attemptError, setAttemptError] = useState("");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    // Prevent simultaneous submissions
    const submittedRef = useRef(false);
    
    const answerInputRef = useRef<HTMLInputElement>(null);

    // Read initial game information from the URL
    useEffect(() => {
        const params = new URLSearchParams(window.location.search);

        const id = params.get("gameID");
        const initialQuestion = params.get("question");
        const deadline = params.get("deadlineAt");

        if (!id || !initialQuestion || !deadline) {
            setError("Invalid game session.");
            return;
        }

        setGameID(id);
        setQuestion(initialQuestion);
        setDeadlineAt(deadline);
    }, []);

    // Focus the answer input
    useEffect(() => {
        if (!loading && !feedback && question) {
            const input = answerInputRef.current;

            input?.focus();

            if (attemptError) {
                input?.select();
            }
        }
    }, [loading, feedback, position, question, attemptError]);

    // Submit an answer, optionally confirming a suggestion
    const submitAnswer = useCallback(
        async (submittedAnswer: string, confirmBirdID?: string) => {
            if (!gameID || submittedRef.current || feedback) return;

            submittedRef.current = true;
            setLoading(true);
            setError("");

            try {
                const response = await fetch("/api/game/answer", {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({
                        gameID,
                        position,
                        answer: submittedAnswer,
                        ...(confirmBirdID
                            ? { confirmBirdID }
                            : {}),
                    }),
                });

                const data = await response.json();

                if (!response.ok) {
                    throw new Error(
                        data.error || "Failed to submit answer."
                    );
                }

                // Alias or fuzzy match: 
                // Ask user to confirm
                if (data.requiresConfirmation) {
                    setPendingSuggestion(data.suggestion);
                    setAttemptError("");
                    submittedRef.current = false;
                    return;
                }

                // Incorrect answer: 
                // Keep the question open
                if (!data.questionEnded) {
                    setPendingSuggestion(null);
                    setAttemptError("Incorrect! Try another bird.");

                    submittedRef.current = false;
                    return;
                }

                // Correct answer or timeout: 
                // Finish the question
                setPendingSuggestion(null);
                setAttemptError("");

                setFeedback({
                    isCorrect: data.isCorrect,
                    timedOut: data.timedOut,
                    rarityTier: data.rarityTier ?? null,
                    pointsEarned: data.pointsEarned ?? 0,
                });

            } catch (err) {
                submittedRef.current = false;

                setError(
                    err instanceof Error
                        ? err.message
                        : "Something went wrong."
                );
            } finally {
                setLoading(false);
            }
        },
        [gameID, position, feedback]
    );

    // Countdown based on deadline
    useEffect(() => {
        if (!deadlineAt || feedback || !gameID) return;

        const updateTimer = () => {
            const remaining = Math.max(
                0,
                Math.ceil(
                    (new Date(deadlineAt).getTime() - Date.now()) / 1000
                )
            );

            setSecondsLeft(remaining);

            if (remaining === 0) {
                submitAnswer("");
            }
        };

        updateTimer();

        const interval = setInterval(updateTimer, 200);

        return () => clearInterval(interval);
    }, [deadlineAt, feedback, gameID, submitAnswer]);

    // Move to the next question
    async function nextQuestion() {
        setLoading(true);
        setError("");

        try {
            const response = await fetch("/api/game/next", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({ gameID }),
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(
                    data.error || "Failed to advance game."
                );
            }

            if (data.completed) {
                router.push(
                    `/results?gameID=${encodeURIComponent(gameID)}`
                );
                return;
            }

            setQuestion(data.currentQuestion.questionString);
            setPosition(data.currentQuestion.position);
            setDeadlineAt(data.deadlineAt);

            setAnswer("");
            setFeedback(null);
            setPendingSuggestion(null);
            setAttemptError("");
            setSecondsLeft(TIME_LIMIT);

            submittedRef.current = false;

        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Something went wrong."
            );
        } finally {
            setLoading(false);
        }
    }

    function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();

        if (!answer.trim()) {
            setError("Please enter an answer.");
            return;
        }

        setAttemptError("");
        setError("");

        // If a suggestion is pending, confirm with second submission
        if (pendingSuggestion) {
            submitAnswer(
                pendingSuggestion.originalAnswer,
                pendingSuggestion.birdID
            );
        } else {
            submitAnswer(answer);
        }
    }

    // Editing the answer cancels any previous suggestion
    function handleAnswerChange(value: string) {
        setAnswer(value);

        if (
            pendingSuggestion &&
            value !== pendingSuggestion.originalAnswer
        ) {
            setPendingSuggestion(null);
        }

        setAttemptError("");
        setError("");
    }

    if (!gameID || !question) {
        return (
            <main className="min-h-screen flex items-center justify-center p-6">
                <p>{error || "Loading game..."}</p>
            </main>
        );
    }

    return (
        <main className="relative isolate min-h-dvh overflow-hidden text-slate-800">

            {/* Full-screen animated background */}
            <GameScene
                isFlying={feedback?.isCorrect ?? false}
                rarityTier={feedback?.rarityTier ?? null}
            />

            {/* Foreground game interface */}
            <div className="relative z-10 flex min-h-dvh flex-col justify-between p-4 sm:p-6 pointer-events-none">

                {/* ======================================
                    TOP HUD
                ====================================== */}

                <header className="grid grid-cols-3 items-start gap-2 sm:gap-4">

                    {/* Logo */}
                    <div className="justify-self-start rounded-2xl bg-white/75 px-4 py-3 shadow-sm backdrop-blur-md">
                        <h1 className="text-lg sm:text-2xl font-bold">
                            Birdillion
                        </h1>
                    </div>

                    {/* Timer */}
                    <div className="justify-self-center rounded-2xl bg-white/75 px-5 py-3 text-center shadow-sm backdrop-blur-md">

                        <p className="hidden sm:block text-xs font-semibold tracking-wider text-slate-500">
                            TIME REMAINING
                        </p>

                        <p
                            className={`text-3xl sm:text-4xl font-bold tabular-nums ${
                                secondsLeft <= 5 && !feedback
                                    ? "text-red-500"
                                    : "text-slate-800"
                            }`}
                        >
                            {secondsLeft}s
                        </p>

                    </div>

                    {/* Question progress */}
                    <div className="justify-self-end rounded-2xl bg-white/75 px-4 py-3 shadow-sm backdrop-blur-md">

                        <p className="text-xs sm:text-sm font-semibold text-center">
                            Question {position + 1} / {TOTAL_QUESTIONS}
                        </p>

                        <div className="mt-2 flex gap-1">
                            {Array.from(
                                { length: TOTAL_QUESTIONS },
                                (_, index) => (
                                    <div
                                        key={index}
                                        className={`h-1.5 w-2 sm:w-4 rounded-full transition-colors ${
                                            index <= position
                                                ? "bg-slate-700"
                                                : "bg-slate-300"
                                        }`}
                                    />
                                )
                            )}
                        </div>

                    </div>

                </header>

                {/* ======================================
                    BOTTOM GAME PANEL
                ====================================== */}

                <section className="pointer-events-auto mx-auto mt-32 w-full max-w-5xl rounded-3xl border border-white/40 bg-white/75 p-5 shadow-lg backdrop-blur-md sm:p-6">

                    <div className="grid grid-cols-1 items-center gap-5 md:grid-cols-2 md:gap-8">

                        {/* Question */}
                        <div>
                            <p className="mb-2 text-xs font-semibold tracking-widest text-slate-500">
                                QUESTION {position + 1}
                            </p>

                            <h2 className="text-xl font-bold leading-snug sm:text-2xl">
                                {question}
                            </h2>
                        </div>

                        {/* Answer form */}
                        {!feedback && (
                            <form onSubmit={handleSubmit}>

                                <div className="flex gap-2">

                                    <input
                                        type="text"
                                        value={answer}
                                        onChange={(e) =>
                                            handleAnswerChange(e.target.value)
                                        }
                                        disabled={loading}
                                        placeholder="Enter a bird species..."
                                        autoComplete="off"
                                        maxLength={100}
                                        ref={answerInputRef}
                                        autoFocus
                                        className="min-w-0 flex-1 rounded-xl border border-white/70 bg-white/90 px-4 py-3 text-base outline-none transition focus:border-slate-500"
                                    />

                                    <button
                                        type="submit"
                                        disabled={loading || !answer.trim()}
                                        className="rounded-xl bg-slate-800 px-5 py-3 font-semibold text-white transition hover:bg-slate-700 disabled:opacity-50"
                                    >
                                        {loading
                                            ? "Checking..."
                                            : pendingSuggestion
                                                ? "Confirm"
                                                : "Submit"}
                                    </button>

                                </div>

                                {/* Suggestion confirmation */}
                                {pendingSuggestion && (
                                    <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50/90 p-3">

                                        <p className="text-xs font-semibold text-amber-800">
                                            DID YOU MEAN?
                                        </p>

                                        <p className="mt-1 font-semibold">
                                            {pendingSuggestion.originalAnswer}
                                            {" → "}
                                            {pendingSuggestion.commonName}?
                                        </p>

                                        <p className="mt-1 text-xs text-slate-600">
                                            {pendingSuggestion.matchType === "ALIAS"
                                                ? "This is an alternative name for this bird."
                                                : "We think this might be a spelling mistake."}
                                        </p>

                                        <p className="mt-2 text-xs text-amber-800">
                                            Press Enter or Confirm to accept.
                                        </p>

                                    </div>
                                )}

                                {/* Incorrect attempt */}
                                {attemptError && (
                                    <p className="mt-2 text-sm font-medium text-red-600">
                                        {attemptError}
                                    </p>
                                )}

                            </form>
                        )}

                        {/* ======================================
                            FINAL QUESTION FEEDBACK
                        ====================================== */}

                        {feedback && (
                            <div>

                                {feedback.isCorrect ? (
                                    <div className="flex items-center justify-between gap-4">

                                        <div>
                                            <p className="text-sm font-semibold text-green-700">
                                                Correct!
                                            </p>

                                            <p className="text-3xl font-bold">
                                                +{feedback.pointsEarned}
                                                <span className="ml-1 text-sm font-medium text-slate-500">
                                                    pts
                                                </span>
                                            </p>

                                            <p className="text-sm text-slate-600">
                                                Rarity Tier {feedback.rarityTier}
                                            </p>
                                        </div>

                                        <button
                                            onClick={nextQuestion}
                                            disabled={loading}
                                            className="rounded-xl bg-slate-800 px-5 py-3 font-semibold text-white transition hover:bg-slate-700 disabled:opacity-50"
                                        >
                                            {loading
                                                ? "Loading..."
                                                : position === TOTAL_QUESTIONS - 1
                                                    ? "View Results"
                                                    : "Next Question"}
                                        </button>

                                    </div>
                                ) : (
                                    <div className="flex items-center justify-between gap-4">

                                        <div>
                                            <p className="font-bold text-red-600">
                                                Time&apos;s up!
                                            </p>

                                            <p className="text-2xl font-bold">
                                                +0 pts
                                            </p>
                                        </div>

                                        <button
                                            onClick={nextQuestion}
                                            disabled={loading}
                                            className="rounded-xl bg-slate-800 px-5 py-3 font-semibold text-white transition hover:bg-slate-700 disabled:opacity-50"
                                        >
                                            {loading
                                                ? "Loading..."
                                                : position === TOTAL_QUESTIONS - 1
                                                    ? "View Results"
                                                    : "Next Question"}
                                        </button>

                                    </div>
                                )}

                            </div>
                        )}

                    </div>

                    {/* General errors */}
                    {error && (
                        <p className="mt-3 text-sm font-medium text-red-600">
                            {error}
                        </p>
                    )}

                </section>

            </div>

        </main>
    );
}
