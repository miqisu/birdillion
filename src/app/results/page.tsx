
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

interface Bird {
    commonName: string;
    scientificName: string;
}

interface QuestionResult {
    position: number;
    questionString: string;
    submittedAnswer: string | null;
    matchedBird: Bird | null;
    rarityTier: number | null;
    pointsEarned: number;
    timedOut: boolean;
}

interface GameResults {
    gameID: string;
    status: string;
    totalScore: number;
    maxScore: number;
    correctAnswers: number;
    totalQuestions: number;
    results: QuestionResult[];
}

const RARITY_LABELS: Record<number, string> = {
    1: "Common",
    2: "Uncommon",
    3: "Rare",
    4: "Vagrant",
    5: "One in a Birdillion",
};

const RARITY_STYLES: Record<number, string> = {
    1: "bg-slate-200/80 text-slate-700",
    2: "bg-green-100/80 text-green-800",
    3: "bg-blue-100/80 text-blue-800",
    4: "bg-purple-100/80 text-purple-800",
    5: "bg-amber-100/80 text-amber-800",
};

export default function ResultsPage() {
    const router = useRouter();

    const [gameResults, setGameResults] =
        useState<GameResults | null>(null);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        const gameID = new URLSearchParams(
            window.location.search
        ).get("gameID");

        if (!gameID) {
            setError("No game ID provided.");
            setLoading(false);
            return;
        }

        async function fetchResults() {
            try {
                const response = await fetch(
                    `/api/game/results?gameID=${encodeURIComponent(gameID!)}`
                );

                const data = await response.json();

                if (!response.ok) {
                    throw new Error(
                        data.error || "Failed to load results."
                    );
                }

                setGameResults(data);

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

        fetchResults();
    }, []);

    const percentage =
        gameResults && gameResults.maxScore > 0
            ? Math.round(
                (gameResults.totalScore / gameResults.maxScore) * 100
            )
            : 0;

    return (
        <main className="relative isolate min-h-dvh overflow-hidden text-slate-800">

            {/* ======================================
                SCROLALBLE BACKGROUND
            ====================================== */}
            <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-0 bg-[#c5e7f4] bg-no-repeat"
                style={{
                    backgroundImage: "url('/images/game/background.png')",
                    backgroundSize: "cover",
                    backgroundPosition: "center",
                }}
            />

            {/* ======================================
                LOADING SCREEN
            ====================================== */}

            {loading ? (
                <div className="relative z-10 flex min-h-dvh items-center justify-center p-6">

                    <div className="rounded-2xl bg-white/75 px-8 py-5 shadow-lg backdrop-blur-md">
                        <p className="font-medium text-slate-700">
                            Loading results...
                        </p>
                    </div>

                </div>

            ) : error || !gameResults ? (

                /* ======================================
                    ERROR SCREEN
                ====================================== */

                <div className="relative z-10 flex min-h-dvh items-center justify-center p-6">

                    <div className="w-full max-w-md rounded-3xl bg-white/75 p-8 text-center shadow-lg backdrop-blur-md">

                        <p className="mb-6 font-medium text-red-600">
                            {error || "Could not load results."}
                        </p>

                        <button
                            onClick={() => router.push("/")}
                            className="rounded-xl bg-slate-800 px-6 py-3 font-semibold text-white transition hover:bg-slate-700"
                        >
                            Back to Home
                        </button>

                    </div>

                </div>

            ) : (

                /* ======================================
                    RESULTS CONTENT
                ====================================== */

                <div className="relative z-10 px-4 py-6 sm:px-6">

                    {/* Logo */}
                    <header className="mx-auto flex max-w-5xl items-center justify-between">

                        <div className="rounded-2xl bg-white/75 px-4 py-3 shadow-sm backdrop-blur-md">
                            <h1 className="text-xl font-bold sm:text-2xl">
                                Birdillion
                            </h1>
                        </div>

                    </header>

                    <div className="mx-auto mt-8 w-full max-w-3xl">

                        {/* ======================================
                            GAME COMPLETE
                        ====================================== */}

                        <div className="mb-8 text-center">

                            <h2 className="text-4xl font-extrabold tracking-tight sm:text-5xl">
                                Game Complete!
                            </h2>

                            <p className="mt-3 text-lg text-slate-700">
                                Here&apos;s how you did
                            </p>

                        </div>

                        {/* ======================================
                            FINAL SCORE
                        ====================================== */}

                        <section className="mb-10 rounded-3xl border border-white/40 bg-white/75 p-6 text-center shadow-lg backdrop-blur-md sm:p-8">

                            <p className="text-xs font-bold uppercase tracking-[0.2em] text-slate-500">
                                Your Score
                            </p>

                            <div className="mt-4 flex items-baseline justify-center gap-3">

                                <span className="text-7xl font-extrabold tracking-tight tabular-nums sm:text-8xl">
                                    {gameResults.totalScore}
                                </span>

                                <span className="text-2xl font-medium text-slate-500 sm:text-3xl">
                                    / {gameResults.maxScore}
                                </span>

                            </div>

                            {/* Score progress bar */}
                            <div className="mx-auto mt-6 max-w-lg">

                                <div className="h-3 w-full overflow-hidden rounded-full bg-slate-300/70">

                                    <div
                                        className="h-full rounded-full bg-slate-800 transition-all duration-1000"
                                        style={{
                                            width: `${Math.min(100, Math.max(0, percentage))}%`,
                                        }}
                                    />

                                </div>

                                <p className="mt-2 text-sm text-slate-600">
                                    {percentage}% of maximum score
                                </p>

                            </div>


                        </section>

                        {/* ======================================
                            QUESTION RESULTS
                        ====================================== */}

                        <section>

                            <h2 className="mb-4 text-2xl font-bold">
                                Your Answers
                            </h2>

                            <div className="space-y-3">

                                {gameResults.results.map((result) => (

                                    <article
                                        key={result.position}
                                        className="rounded-2xl border border-white/40 bg-white/75 p-5 shadow-sm backdrop-blur-md sm:p-6"
                                    >

                                        {/* Question heading */}
                                        <div className="mb-3 flex items-start justify-between gap-4">

                                            <div>

                                                <p className="mb-1 text-xs font-bold uppercase tracking-wider text-slate-500">
                                                    Question {result.position + 1}
                                                </p>

                                                <h3 className="text-lg font-semibold leading-snug">
                                                    {result.questionString}
                                                </h3>

                                            </div>

                                            <span
                                                className={`whitespace-nowrap text-xl font-bold tabular-nums ${
                                                    result.matchedBird
                                                        ? "text-green-700"
                                                        : "text-slate-500"
                                                }`}
                                            >
                                                +{result.pointsEarned} pts
                                            </span>

                                        </div>

                                        <div className="my-3 h-px bg-slate-300/50" />

                                        {/* Correct answer */}
                                        {result.matchedBird ? (

                                            <div className="flex flex-wrap items-center justify-between gap-4">

                                                <div className="flex min-w-0 items-center gap-3">

                                                    {/* Correct indicator */}
                                                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-green-100/90 text-xl font-bold text-green-700">
                                                        ✓
                                                    </div>

                                                    <div className="min-w-0">

                                                        <p className="text-xs font-semibold text-green-700">
                                                            Correct!
                                                        </p>

                                                        <p className="mt-0.5 text-lg font-semibold">
                                                            {result.matchedBird.commonName}
                                                        </p>

                                                        <p className="text-sm italic text-slate-500">
                                                            {result.matchedBird.scientificName}
                                                        </p>

                                                    </div>

                                                </div>

                                                {/* Rarity label */}
                                                <div
                                                    className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${
                                                        result.rarityTier
                                                            ? RARITY_STYLES[result.rarityTier] ||
                                                              "bg-slate-200/80 text-slate-700"
                                                            : "bg-slate-200/80 text-slate-700"
                                                    }`}
                                                >
                                                    {result.rarityTier
                                                        ? RARITY_LABELS[result.rarityTier] ||
                                                          `Tier ${result.rarityTier}`
                                                        : "Unknown rarity"}
                                                </div>

                                            </div>

                                        ) : (

                                            /* Incorrect answer */
                                            <div className="flex items-center gap-3">

                                                {/* Incorrect indicator */}
                                                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-100/90 text-xl font-bold text-red-600">
                                                    ×
                                                </div>

                                                <div className="min-w-0">

                                                    <p className="text-xs font-semibold text-red-600">
                                                        {result.timedOut
                                                            ? "Time's up!"
                                                            : "Incorrect"}
                                                    </p>

                                                    <p className="mt-1 text-sm text-slate-500">
                                                        Your last guess:
                                                    </p>

                                                    <p className="text-lg font-medium">
                                                        {result.submittedAnswer ||
                                                            "No answer"}
                                                    </p>

                                                </div>

                                            </div>

                                        )}

                                    </article>

                                ))}

                            </div>

                        </section>

                        {/* ======================================
                            PLAY AGAIN
                        ====================================== */}

                        <button
                            onClick={() => router.push("/")}
                            className="
                                group
                                mt-8
                                mb-6
                                flex
                                w-full
                                items-center
                                justify-center
                                gap-4
                                rounded-2xl
                                bg-slate-800
                                px-8
                                py-4
                                text-lg
                                font-semibold
                                text-white
                                shadow-lg
                                transition-all
                                duration-200
                                hover:-translate-y-1
                                hover:bg-slate-700
                                hover:shadow-xl
                                active:translate-y-0
                            "
                        >
                            Play Again

                            <span className="transition-transform group-hover:translate-x-1">
                                →
                            </span>

                        </button>

                    </div>

                </div>

            )}

        </main>
    );
}
