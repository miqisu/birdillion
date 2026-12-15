
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type Question = {
    questionID: string;
    questionKey: string;
    questionString: string;
    tier3Count: number;
    tier4Count: number;
    tier5Count: number;
};

type BirdAnswer = {
    birdID: string;
    commonName: string;
    scientificName: string;
    numberOfOccurrences: number;
    rarityTier: number;
};

type RarityResponse = {
    question: {
        questionID: string;
        questionKey: string;
        questionString: string;
        isActive: boolean;
    };
    tier3Count: number;
    tier4Count: number;
    tier5Count: number;
    answers: BirdAnswer[];
};

type Filter = "all" | "3" | "4" | "5";
type SortOrder = "asc" | "desc";

export default function RarityAdminPage() {
    const [questions, setQuestions] = useState<Question[]>([]);
    const [selectedQuestionID, setSelectedQuestionID] = useState("");
    const [rarityData, setRarityData] =
        useState<RarityResponse | null>(null);

    const [search, setSearch] = useState("");
    const [filter, setFilter] = useState<Filter>("all");
    const [sortOrder, setSortOrder] = useState<SortOrder>("asc");

    const [loadingQuestions, setLoadingQuestions] = useState(true);
    const [loadingAnswers, setLoadingAnswers] = useState(false);
    const [updatingBirdID, setUpdatingBirdID] =
        useState<string | null>(null);

    const [error, setError] = useState("");
    const [message, setMessage] = useState("");

    const router = useRouter();

    const [startingTest, setStartingTest] = useState(false);

    async function startTestGame() {
        if (
            !selectedQuestionID ||
            startingTest ||
            loadingQuestions ||
            loadingAnswers ||
            updatingBirdID !== null ||
            rarityData?.question.questionID !== selectedQuestionID
        ) {
            return;
        }

        setStartingTest(true);
        setError("");

        try {
            const response = await fetch("/api/game/start", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    testQuestionID: selectedQuestionID,
                }),
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(
                    data.error || "Failed to start test game."
                );
            }

            const params = new URLSearchParams({
                gameID: data.gameID,
                question: data.currentQuestion.questionString,
                deadlineAt: data.deadlineAt,
            });

            router.push(`/play?${params.toString()}`);

        } catch (error) {
            setError(
                error instanceof Error
                    ? error.message
                    : "Failed to start test game."
            );

            setStartingTest(false);
        }
    }

    // Retrieve all active questions
    async function loadQuestions(signal?: AbortSignal) {
        const response = await fetch("/api/admin/questions", {
            cache: "no-store",
            signal,
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(
                data.error || "Failed to retrieve questions."
            );
        }

        setQuestions(data.questions);

        setSelectedQuestionID((previous) => {
            if (
                data.questions.some(
                    (question: Question) =>
                        question.questionID === previous
                )
            ) {
                return previous;
            }

            return data.questions[0]?.questionID ?? "";
        });
    }

    // Retrieve rare answers for a selected question
    async function loadAnswers(
        questionID: string,
        signal?: AbortSignal
    ) {
        const response = await fetch(
            `/api/admin/rarity?questionID=${encodeURIComponent(
                questionID
            )}`,
            {
                cache: "no-store",
                signal,
            }
        );

        const data = await response.json();

        if (!response.ok) {
            throw new Error(
                data.error || "Failed to retrieve answers."
            );
        }

        if (!signal?.aborted) {
            setRarityData(data);
        }
    }

    // Load questions when the page opens
    useEffect(() => {
        const controller = new AbortController();

        loadQuestions(controller.signal)
            .catch((error) => {
                if (!controller.signal.aborted) {
                    setError(error.message);
                }
            })
            .finally(() => {
                if (!controller.signal.aborted) {
                    setLoadingQuestions(false);
                }
            });

        return () => controller.abort();
    }, []);

    // Reload answers whenever the selected question changes
    useEffect(() => {
        if (!selectedQuestionID) {
            setRarityData(null);
            setLoadingAnswers(false);
            return;
        }

        const controller = new AbortController();

        setLoadingAnswers(true);
        setRarityData(null);
        setError("");
        setMessage("");
        setSearch("");
        setFilter("all");

        loadAnswers(selectedQuestionID, controller.signal)
            .catch((error) => {
                if (!controller.signal.aborted) {
                    setError(error.message);
                }
            })
            .finally(() => {
                if (!controller.signal.aborted) {
                    setLoadingAnswers(false);
                }
            });

        return () => controller.abort();
    }, [selectedQuestionID]);

    // Promote or demote an answer
    async function updateRarity(
        bird: BirdAnswer,
        action: "promote" | "demote"
    ) {
        if (
            updatingBirdID ||
            startingTest ||
            loadingAnswers ||
            !selectedQuestionID ||
            rarityData?.question.questionID !== selectedQuestionID
        ) {
            return;
        }

        const existingTierFive = rarityData.answers.find(
            (answer) => answer.rarityTier === 5
        );

        let confirmation: string;

        if (action === "promote" && existingTierFive) {
            confirmation =
                `Replace ${existingTierFive.commonName} with ` +
                `${bird.commonName} as the Tier 5 answer?`;
        } else if (action === "promote") {
            confirmation =
                `Promote ${bird.commonName} to Tier 5?`;
        } else {
            confirmation =
                `Restore ${bird.commonName} to its natural rarity tier?`;
        }

        if (!window.confirm(confirmation)) {
            return;
        }

        setUpdatingBirdID(bird.birdID);
        setError("");
        setMessage("");

        try {
            const response = await fetch("/api/admin/rarity", {
                method: "PATCH",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    questionID: selectedQuestionID,
                    birdID: bird.birdID,
                    action,
                }),
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(
                    data.error || "Failed to update rarity."
                );
            }

            setMessage(data.message);

            // Refresh the table and question counts
            await Promise.all([
                loadAnswers(selectedQuestionID),
                loadQuestions(),
            ]);

        } catch (error) {
            setError(
                error instanceof Error
                    ? error.message
                    : "An unexpected error occurred."
            );
        } finally {
            setUpdatingBirdID(null);
        }
    }

    // Filter and sort the displayed birds
    const visibleAnswers = (rarityData?.answers ?? [])
        .filter((answer) => {
            if (
                filter !== "all" &&
                answer.rarityTier !== Number(filter)
            ) {
                return false;
            }

            const query = search.trim().toLowerCase();

            return (
                answer.commonName.toLowerCase().includes(query) ||
                answer.scientificName.toLowerCase().includes(query)
            );
        })
        .sort((a, b) => {
            // Always display Tier 5 first
            if (a.rarityTier !== b.rarityTier) {
                return b.rarityTier - a.rarityTier;
            }

            const difference =
                sortOrder === "asc"
                    ? a.numberOfOccurrences - b.numberOfOccurrences
                    : b.numberOfOccurrences - a.numberOfOccurrences;

            return (
                difference ||
                a.commonName.localeCompare(b.commonName)
            );
        });

    const tierFiveBird = rarityData?.answers.find(
        (answer) => answer.rarityTier === 5
    );

    return (
        <main className="min-h-screen bg-slate-950 text-slate-100">
            <div className="mx-auto max-w-7xl px-6 py-10">

                {/* Header */}
                <header className="mb-8">
                    <p className="mb-2 text-sm font-semibold uppercase tracking-widest text-amber-400">
                        Birdillion Administration
                    </p>

                    <h1 className="text-4xl font-bold">
                        Rarity Manager
                    </h1>

                    <p className="mt-2 text-slate-400">
                        Handpick One in a Birdillion answers.
                    </p>
                </header>

                {/* Notifications */}
                {error && (
                    <div className="mb-6 rounded-lg border border-red-800 bg-red-950 p-4 text-red-300">
                        {error}
                    </div>
                )}

                {message && (
                    <div className="mb-6 rounded-lg border border-emerald-800 bg-emerald-950 p-4 text-emerald-300">
                        {message}
                    </div>
                )}

                {/* Question selector */}
                <section className="mb-6 rounded-xl border border-slate-800 bg-slate-900 p-6">
                    <label
                        htmlFor="question"
                        className="mb-3 block text-sm font-semibold"
                    >
                        Select a question
                    </label>

                    <select
                        id="question"
                        value={selectedQuestionID}
                        disabled={
                            loadingQuestions ||
                            updatingBirdID !== null ||
                            startingTest
                        }
                        onChange={(event) =>
                            setSelectedQuestionID(event.target.value)
                        }
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 p-3 text-slate-100 disabled:opacity-50"
                    >
                        {loadingQuestions && (
                            <option value="">
                                Loading questions...
                            </option>
                        )}

                        {!loadingQuestions &&
                            questions.length === 0 && (
                                <option value="">
                                    No questions available
                                </option>
                            )}

                        {questions.map((question) => (
                            <option
                                key={question.questionID}
                                value={question.questionID}
                            >
                                {question.tier5Count > 0 ? "★ " : ""}
                                {question.questionString}
                                {" — "}
                                {question.tier3Count} T3 /{" "}
                                {question.tier4Count} T4 /{" "}
                                {question.tier5Count} T5
                            </option>
                        ))}
                    </select>

                    <button
                    type="button"
                    onClick={startTestGame}
                    disabled={
                        !selectedQuestionID ||
                        startingTest ||
                        loadingQuestions ||
                        loadingAnswers ||
                        updatingBirdID !== null
                    }
                    className="mt-4 rounded-lg bg-sky-500 px-5 py-3
                            font-semibold text-white transition
                            hover:bg-sky-400
                            disabled:cursor-not-allowed
                            disabled:opacity-40"
                >
                    {startingTest
                        ? "Starting test game..."
                        : "▶ Test this question"}
                </button>

                    <p className="mt-3 text-sm text-slate-400">
                        {
                            questions.filter(
                                (question) => question.tier5Count > 0
                            ).length
                        }{" "}
                        of {questions.length} questions have a
                        Tier 5 answer.
                    </p>
                </section>

                {loadingAnswers && (
                    <p className="py-10 text-center text-slate-400">
                        Loading rare answers...
                    </p>
                )}

                {!loadingAnswers &&
                    rarityData &&
                    rarityData.question.questionID ===
                        selectedQuestionID && (
                    <>
                        {/* Summary cards */}
                        <section className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                            <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
                                <p className="text-sm text-slate-400">
                                    Tier 3 — Rare
                                </p>

                                <p className="mt-2 text-3xl font-bold text-blue-400">
                                    {rarityData.tier3Count}
                                </p>
                            </div>

                            <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
                                <p className="text-sm text-slate-400">
                                    Tier 4 — Vagrant
                                </p>

                                <p className="mt-2 text-3xl font-bold">
                                    {rarityData.tier4Count}
                                </p>
                            </div>

                            <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
                                <p className="text-sm text-slate-400">
                                    Tier 5 — One in a Birdillion
                                </p>

                                <p className="mt-2 text-3xl font-bold text-amber-400">
                                    {rarityData.tier5Count}
                                </p>
                            </div>

                            <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
                                <p className="text-sm text-slate-400">
                                    Selected Tier 5 Bird
                                </p>

                                <p className="mt-2 text-xl font-bold text-amber-400">
                                    {tierFiveBird?.commonName ??
                                        "Not selected"}
                                </p>

                                {tierFiveBird && (
                                    <p className="mt-1 text-sm italic text-slate-400">
                                        {tierFiveBird.scientificName}
                                    </p>
                                )}
                            </div>
                        </section>

                        {/* Search and filters */}
                        <section className="mb-6 flex flex-wrap gap-3">
                            <input
                                type="text"
                                value={search}
                                onChange={(event) =>
                                    setSearch(event.target.value)
                                }
                                placeholder="Search common or scientific name..."
                                className="min-w-56 flex-1 rounded-lg border border-slate-700 bg-slate-900 p-3 outline-none focus:border-amber-400"
                            />

                            <select
                                value={filter}
                                onChange={(event) =>
                                    setFilter(
                                        event.target.value as Filter
                                    )
                                }
                                className="rounded-lg border border-slate-700 bg-slate-900 p-3"
                            >
                                <option value="all">
                                    All rare answers
                                </option>
                                <option value="3">
                                    Tier 3 only
                                </option>
                                <option value="4">
                                    Tier 4 only
                                </option>
                                <option value="5">
                                    Tier 5 only
                                </option>
                            </select>

                            <select
                                value={sortOrder}
                                onChange={(event) =>
                                    setSortOrder(
                                        event.target.value as SortOrder
                                    )
                                }
                                className="rounded-lg border border-slate-700 bg-slate-900 p-3"
                            >
                                <option value="asc">
                                    Least observed first
                                </option>
                                <option value="desc">
                                    Most observed first
                                </option>
                            </select>
                        </section>

                        <p className="mb-3 text-sm text-slate-400">
                            Showing {visibleAnswers.length} of{" "}
                            {rarityData.answers.length} rare answers
                        </p>

                        {/* Answer table */}
                        <section className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900">
                            <table className="w-full text-left">
                                <thead className="border-b border-slate-700 bg-slate-800 text-sm text-slate-300">
                                    <tr>
                                        <th className="px-5 py-4">
                                            Common name
                                        </th>
                                        <th className="px-5 py-4">
                                            Scientific name
                                        </th>
                                        <th className="px-5 py-4 text-right">
                                            Observations
                                        </th>
                                        <th className="px-5 py-4">
                                            Rarity
                                        </th>
                                        <th className="px-5 py-4 text-right">
                                            Action
                                        </th>
                                    </tr>
                                </thead>

                                <tbody>
                                    {visibleAnswers.map((bird) => (
                                        <tr
                                            key={bird.birdID}
                                            className={`border-b border-slate-800 last:border-0 ${
                                                bird.rarityTier === 5
                                                    ? "bg-amber-500/10"
                                                    : "hover:bg-slate-800/50"
                                            }`}
                                        >
                                            <td className="px-5 py-4 font-medium">
                                                {bird.commonName}
                                            </td>

                                            <td className="px-5 py-4 italic text-slate-400">
                                                {bird.scientificName}
                                            </td>

                                            <td className="px-5 py-4 text-right tabular-nums">
                                                {bird.numberOfOccurrences.toLocaleString()}
                                            </td>

                                            <td className="px-5 py-4">
                                                <span
                                                    className={`whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold ${
                                                        bird.rarityTier === 5
                                                            ? "bg-amber-400/20 text-amber-300"
                                                            : bird.rarityTier === 4
                                                                ? "bg-purple-400/15 text-purple-300"
                                                                : "bg-blue-400/15 text-blue-300"
                                                    }`}
                                                >
                                                    {bird.rarityTier === 5
                                                        ? "★ Tier 5"
                                                        : bird.rarityTier === 4
                                                            ? "Tier 4"
                                                            : "Tier 3"}
                                                </span>
                                            </td>

                                            <td className="px-5 py-4 text-right">
                                                <button
                                                    disabled={
                                                        updatingBirdID !== null ||
                                                        startingTest
                                                    }
                                                    onClick={() =>
                                                        updateRarity(
                                                            bird,
                                                            bird.rarityTier === 5
                                                                ? "demote"
                                                                : "promote"
                                                        )
                                                    }
                                                    className={`whitespace-nowrap rounded-lg px-4 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${
                                                        bird.rarityTier === 5
                                                            ? "bg-slate-700 text-slate-200 hover:bg-slate-600"
                                                            : "bg-amber-400 text-slate-950 hover:bg-amber-300"
                                                    }`}
                                                >
                                                    {updatingBirdID === bird.birdID
                                                        ? "Saving..."
                                                        : bird.rarityTier === 5
                                                          ? "Demote"
                                                          : tierFiveBird
                                                            ? "Replace Tier 5"
                                                            : "Promote to Tier 5"}
                                                </button>
                                            </td>
                                        </tr>
                                    ))}

                                    {visibleAnswers.length === 0 && (
                                        <tr>
                                            <td
                                                colSpan={5}
                                                className="px-5 py-12 text-center text-slate-400"
                                            >
                                                No matching birds found.
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </section>
                    </>
                )}

                <footer className="mt-8 text-sm text-slate-500">
                    Local administration tool. Changes are saved
                    directly to the connected database.
                </footer>
            </div>
        </main>
    );
}
