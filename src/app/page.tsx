
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import GameScene from "@/components/game/GameScene";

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
                throw new Error(
                    data.error || "Failed to start game."
                );
            }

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
        <main className="relative isolate h-dvh w-full overflow-hidden text-slate-800">

            {/* Full-screen animated background */}
            <GameScene
                isFlying={false}
                rarityTier={null}
                showTierMarkers={false}
            />

            {/* Homepage content */}
            <div className="pointer-events-none relative z-10 flex h-full flex-col items-center px-6 pt-[8vh] text-center">

                {/* ======================================
                    TITLE
                ====================================== */}

                <header className="mb-8">

                    <p className="mb-3 text-xs font-semibold uppercase tracking-[0.3em] text-slate-700">
                        A Daily Bird Trivia Game
                    </p>

                    <h1 className="text-5xl font-extrabold tracking-tight text-slate-800 sm:text-8xl">
                        Birdillion
                    </h1>

                    <p className="mt-4 text-lg font-medium text-slate-700 sm:text-xl">
                        How well do you know your birds?
                    </p>

                </header>

                {/* ======================================
                    HOW TO PLAY
                ====================================== */}

                <section className="w-full max-w-lg rounded-3xl border border-white/50 bg-white/70 p-4 shadow-lg sm:p-5">

                    <div className="space-y-2 text-lg leading-relaxed text-slate-700 text-m">

                        <p>
                            Name a bird that matches each question.
                        </p>

                        <p className="font-semibold">
                            The rarer your answer, the higher you fly!
                        </p>

                        <p>
                            Rarity is determined by eBird observation counts.
                        </p>

                    </div>

                </section>

                {/* ======================================
                    START GAME
                ====================================== */}

                <div className="absolute bottom-[5vh] left-1/2 flex w-full max-w-lg -translate-x-1/2 flex-col items-center px-6">

                    <button
                        onClick={startGame}
                        disabled={loading}
                        className="
                            pointer-events-auto
                            group
                            flex
                            items-center
                            justify-center
                            gap-4
                            rounded-2xl
                            bg-slate-800
                            px-12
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
                            disabled:opacity-50
                            disabled:hover:translate-y-0
                        "
                    >
                        {loading ? "Starting..." : "Start Game"}

                        {!loading && (
                            <span className="transition-transform group-hover:translate-x-1">
                                →
                            </span>
                        )}
                    </button>

                    {error && (
                        <div className="absolute bottom-full mb-4 rounded-xl border border-red-200 bg-red-50/90 px-5 py-3 text-sm font-medium text-red-600">
                            {error}
                        </div>
                    )}

                </div>

            </div>

        </main>
    );

}
