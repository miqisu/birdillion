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

export default function ResultsPage() {
    const router = useRouter();

    const [gameResults, setGameResults] = useState<GameResults | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        const gameID = new URLSearchParams(window.location.search).get("gameID");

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
                    throw new Error(data.error || "Failed to load results.");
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

    if (loading) {
        return (
            <main className="min-h-screen flex items-center justify-center p-6">
                <p className="text-gray-500">Loading results...</p>
            </main>
        );
    }

    if (error || !gameResults) {
        return (
            <main className="min-h-screen flex flex-col items-center justify-center p-6">
                <p className="text-red-500 mb-6">
                    {error || "Could not load results."}
                </p>

                <button
                    onClick={() => router.push("/")}
                    className="rounded-xl bg-black px-6 py-3 font-semibold text-white hover:bg-gray-800"
                >
                    Back to Home
                </button>
            </main>
        );
    }

    const percentage = Math.round(
        (gameResults.totalScore / gameResults.maxScore) * 100
    );

    return (
        <main className="min-h-screen flex flex-col items-center p-6 py-12">
            <div className="w-full max-w-2xl">

                {/* Header */}
                <header className="text-center mb-10">
                    <h1 className="text-3xl font-bold">
                        Birdillion
                    </h1>

                    <h2 className="text-2xl font-semibold mt-6">
                        Game Complete!
                    </h2>

                    <p className="text-gray-500 mt-2">
                        Here's how you did
                    </p>
                </header>

                {/* Final score */}
                <section className="rounded-2xl border p-8 text-center mb-8">
                    <p className="text-sm font-semibold text-gray-500 tracking-wider">
                        YOUR SCORE
                    </p>

                    <p className="text-6xl font-bold mt-3 tabular-nums">
                        {gameResults.totalScore}
                    </p>

                    <p className="text-gray-500 mt-2">
                        out of {gameResults.maxScore} possible points
                    </p>
                </section>

                {/* Questions */}
                <section>
                    <h2 className="text-xl font-bold mb-4">
                        Your Answers
                    </h2>

                    <div className="space-y-4">
                        {gameResults.results.map((result) => (
                            <article
                                key={result.position}
                                className="rounded-xl border p-5"
                            >
                                {/* Question heading */}
                                <div className="flex justify-between items-start gap-4 mb-4">
                                    <h3 className="font-semibold">
                                        Question {result.position + 1}
                                    </h3>

                                    <span className="font-bold whitespace-nowrap">
                                        +{result.pointsEarned} pts
                                    </span>
                                </div>

                                <p className="text-gray-600 mb-4">
                                    {result.questionString}
                                </p>

                                {/* Correct answer */}
                                {result.matchedBird ? (
                                    <div className="rounded-lg bg-green-50 p-4">
                                        <p className="text-sm font-semibold text-green-700">
                                            Correct!
                                        </p>

                                        <p className="font-semibold mt-1">
                                            {result.matchedBird.commonName}
                                        </p>

                                        <p className="text-sm italic text-gray-500">
                                            {result.matchedBird.scientificName}
                                        </p>

                                        <div className="flex justify-between items-center mt-3 text-sm">
                                            <span className="text-gray-600">
                                                Rarity: {result.rarityTier
                                                    ? RARITY_LABELS[result.rarityTier] || `Tier ${result.rarityTier}`
                                                    : "Unknown"}
                                            </span>

                                            <span className="font-semibold text-green-700">
                                                +{result.pointsEarned} points
                                            </span>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="rounded-lg bg-gray-100 p-4">
                                        <p className="font-semibold text-red-600">
                                            {result.timedOut
                                                ? "Time's up!"
                                                : "Incorrect"}
                                        </p>

                                        <p className="text-sm text-gray-600 mt-2">
                                            Your last guess:
                                        </p>

                                        <p className="font-medium">
                                            {result.submittedAnswer || "No answer"}
                                        </p>

                                        <p className="text-sm text-gray-500 mt-3">
                                            +0 points
                                        </p>
                                    </div>
                                )}
                            </article>
                        ))}
                    </div>
                </section>

                {/* Play again */}
                <button
                    onClick={() => router.push("/")}
                    className="w-full mt-10 rounded-xl bg-black p-4 font-semibold text-white hover:bg-gray-800"
                >
                    Play Again
                </button>

            </div>
        </main>
    );
}
