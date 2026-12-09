"use client";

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

    // Prevent simultaneous submissions.
    const submittedRef = useRef(false);

    // Read initial game information from the URL.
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

    // Submit an answer, optionally confirming a suggestion.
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

                // Alias or fuzzy match: ask the player to confirm.
                if (data.requiresConfirmation) {
                    setPendingSuggestion(data.suggestion);
                    setAttemptError("");
                    submittedRef.current = false;
                    return;
                }

                // Incorrect answer: keep the question open.
                if (!data.questionEnded) {
                    setPendingSuggestion(null);
                    setAttemptError("Incorrect! Try another bird.");
                    setAnswer("");

                    submittedRef.current = false;
                    return;
                }

                // Correct answer or timeout: finish the question.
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

    // Countdown based on the server-provided deadline.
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

    // Move to the next question.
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

        // If a suggestion is pending, the second submission confirms it.
        if (pendingSuggestion) {
            submitAnswer(
                pendingSuggestion.originalAnswer,
                pendingSuggestion.birdID
            );
        } else {
            submitAnswer(answer);
        }
    }

    // Editing the answer cancels any previous suggestion.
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
        <main className="min-h-screen flex flex-col items-center justify-center p-6">
            <div className="w-full max-w-xl">

                {/* Header */}
                <header className="flex justify-between items-center mb-8">
                    <h1 className="text-2xl font-bold">
                        Birdillion
                    </h1>

                    <span className="text-gray-500">
                        Question {position + 1} / {TOTAL_QUESTIONS}
                    </span>
                </header>

                {/* Progress bar */}
                <div className="w-full h-2 bg-gray-200 rounded-full mb-10 overflow-hidden">
                    <div
                        className="h-full bg-black transition-all"
                        style={{
                            width: `${((position + 1) / TOTAL_QUESTIONS) * 100}%`,
                        }}
                    />
                </div>

                {/* Timer */}
                <div className="text-center mb-8">
                    <p className="text-sm text-gray-500 mb-2">
                        TIME REMAINING
                    </p>

                    <p
                        className={`text-5xl font-bold tabular-nums ${
                            secondsLeft <= 5 ? "text-red-500" : ""
                        }`}
                    >
                        {secondsLeft}s
                    </p>
                </div>

                {/* Question */}
                <section className="text-center mb-10">
                    <h2 className="text-2xl sm:text-3xl font-semibold">
                        {question}
                    </h2>
                </section>

                {/* Answer form */}
                {!feedback && (
                    <form onSubmit={handleSubmit}>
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
                            className="w-full rounded-xl border border-gray-300 p-4 text-lg outline-none focus:border-black"
                        />

                        {/* Suggestion confirmation */}
                        {pendingSuggestion && (
                            <div className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-4 text-center">
                                <p className="text-sm text-amber-800 mb-2">
                                    Did you mean?
                                </p>

                                <p className="text-lg font-semibold text-gray-900">
                                    {pendingSuggestion.originalAnswer}
                                    {" → "}
                                    {pendingSuggestion.commonName}?
                                </p>

                                <p className="mt-2 text-sm text-gray-600">
                                    {pendingSuggestion.matchType === "ALIAS"
                                        ? "This is an alternative name for this bird."
                                        : "We think this might be a spelling mistake."}
                                </p>

                                <p className="mt-3 text-sm font-medium text-amber-800">
                                    Press Submit again to confirm, or edit your answer.
                                </p>
                            </div>
                        )}

                        <button
                            type="submit"
                            disabled={loading || !answer.trim()}
                            className="w-full mt-4 rounded-xl bg-black p-4 font-semibold text-white hover:bg-gray-800 disabled:opacity-50"
                        >
                            {loading
                                ? "Checking..."
                                : pendingSuggestion
                                    ? "Confirm Answer"
                                    : "Submit Answer"}
                        </button>

                        {/* Incorrect attempt feedback */}
                        {attemptError && (
                            <p className="mt-4 text-center text-red-500">
                                {attemptError}
                            </p>
                        )}
                    </form>
                )}

                {/* Final feedback */}
                {feedback && (
                    <section className="mt-8 rounded-xl border p-6 text-center">
                        {feedback.timedOut ? (
                            <h3 className="text-xl font-bold text-red-500">
                                Time's up!
                            </h3>
                        ) : (
                            <h3 className="text-xl font-bold text-green-600">
                                Correct!
                            </h3>
                        )}

                        {feedback.isCorrect && (
                            <div className="mt-4 space-y-2">
                                <p>
                                    Rarity Tier: {feedback.rarityTier}
                                </p>

                                <p className="text-2xl font-bold">
                                    +{feedback.pointsEarned} points
                                </p>
                            </div>
                        )}

                        {!feedback.isCorrect && (
                            <p className="mt-3 text-gray-500">
                                +0 points
                            </p>
                        )}

                        <button
                            onClick={nextQuestion}
                            disabled={loading}
                            className="w-full mt-6 rounded-xl bg-black p-4 font-semibold text-white hover:bg-gray-800 disabled:opacity-50"
                        >
                            {loading
                                ? "Loading..."
                                : position === TOTAL_QUESTIONS - 1
                                    ? "View Results"
                                    : "Next Question"}
                        </button>
                    </section>
                )}

                {error && (
                    <p className="mt-4 text-center text-red-500">
                        {error}
                    </p>
                )}
            </div>
        </main>
    );
}
