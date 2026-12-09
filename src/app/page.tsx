"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function Home() {
    const router = useRouter();
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    async function startGame() {
        try {
            setLoading(true);
            setError("");

            const response = await fetch("/api/game/start", {
                method: "POST",
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || "Failed to start game.");
            }

            // Navigate to game screen
            router.push(
                `/play?gameID=${encodeURIComponent(data.gameID)}` +
                `&question=${encodeURIComponent(data.currentQuestion.questionString)}` +
                `&deadlineAt=${encodeURIComponent(data.deadlineAt)}`
            );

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

    return (
        <main className="min-h-screen flex flex-col items-center justify-center p-6 text-center">
            <div className="max-w-xl">
                <h1 className="text-6xl font-bold tracking-tight">
                    Birdillion
                </h1>

                <div className="mt-4 text-xl text-gray-500">
                    <p>7 random bird questions</p>
                    <p>25 seconds per question</p>
                    <p>Rarer answers (by eBird observation count) score higher</p>
                </div>

                <button
                    onClick={startGame}
                    disabled={loading}
                    className="mt-10 rounded-xl bg-black px-10 py-4 text-lg font-semibold text-white transition hover:bg-gray-800 disabled:opacity-50"
                >
                    {loading ? "Starting..." : "Start Game"}
                </button>

                {error && (
                    <p className="mt-4 text-red-500">
                        {error}
                    </p>
                )}
            </div>
        </main>
    );
}
