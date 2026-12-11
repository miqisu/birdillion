// Accept a game ID, the user answer, and the question position
// Matches user answer against the accepted answers, then calculate score


import { NextRequest, NextResponse } from "next/server";
import Fuse from "fuse.js";
import { prisma } from "@/lib/prisma";

const TIER_POINTS: Record<number, number> = {
    1: 15,
    2: 30,
    3: 50,
    4: 80,
    5: 100,
};

// Tested 0.35 but it's too forgiving
const FUZZY_THRESHOLD = 0.15;

// Maximum difference in similarity scores where observation counts
// can be used to determine the preferred match
// e.g. kestrel -> American Kestrel, 
// as Amercan Kestrel has the most observations out of all "kestrel"s
const FUZZY_SCORE_TOLERANCE = 0.03;

function normaliseAnswer(answer: string): string {
    return answer
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/['’‘ʼ`´]/g, "")
        .replace(/[^a-z0-9\s]/g, " ")
        .replace(/\s+/g, " ")
        .trim();
}

type AcceptedAnswer = Awaited<
    ReturnType<typeof prisma.answer.findMany<{
        include: {
            bird: {
                include: {
                    aliases: true;
                };
            };
        };
    }>>
>[number];

type MatchResult =
    | {
          type: "CANONICAL";
          birdID: string;
          commonName: string;
      }
    | {
          type: "ALIAS" | "FUZZY";
          birdID: string;
          commonName: string;
      }
    | null;

function findMatch(
    input: string,
    acceptedAnswers: AcceptedAnswer[]
): MatchResult {
    const normalisedInput = normaliseAnswer(input);

    if (!normalisedInput) {
        return null;
    }

    // Sort by popularity and tie-break
    const sortedAnswers = [...acceptedAnswers].sort(
        (a, b) =>
            b.bird.numberOfOccurrences -
            a.bird.numberOfOccurrences ||
            a.bird.scientificName.localeCompare(
                b.bird.scientificName
            ) ||
            a.birdID.localeCompare(b.birdID)
    );

    // Case 1. Exact match against common or scientific name
    const canonicalMatch = sortedAnswers.find(({ bird }) => {
        return (
            normaliseAnswer(bird.commonName) === normalisedInput ||
            normaliseAnswer(bird.scientificName) === normalisedInput
        );
    });

    if (canonicalMatch) {
        return {
            type: "CANONICAL",
            birdID: canonicalMatch.birdID,
            commonName: canonicalMatch.bird.commonName,
        };
    }

    // Case 2. Exact match against an alias
    // Prefer the most observed bird if multiple birds share an alias
    for (const accepted of sortedAnswers) {
        const aliasMatch = accepted.bird.aliases.some(
            (alias) =>
                normaliseAnswer(alias.name) === normalisedInput
        );

        if (aliasMatch) {
            return {
                type: "ALIAS",
                birdID: accepted.birdID,
                commonName: accepted.bird.commonName,
            };
        }
    }

    // Avoid partial and fuzzy matching for very short answers
    if (normalisedInput.length < 4) {
        return null;
    }

    // Case 3. Partial match against common names
    // Match complete words (kestrel -> American Kestrel)
    const partialMatch = sortedAnswers.find(({ bird }) => {
        const name = normaliseAnswer(bird.commonName);

        return ` ${name} `.includes(` ${normalisedInput} `);
    });

    if (partialMatch) {
        return {
            type: "FUZZY",
            birdID: partialMatch.birdID,
            commonName: partialMatch.bird.commonName,
        };
    }

    // Case 4. Fuzzy match against common names, scientific names and aliases
    const candidates: {
        searchName: string;
        birdID: string;
        commonName: string;
        numberOfOccurrences: number;
    }[] = [];

    for (const accepted of sortedAnswers) {
        const { bird } = accepted;

        const names = [
            bird.commonName,
            bird.scientificName,
            ...bird.aliases.map((alias) => alias.name),
        ];

        // Normalise every searchable name and remove duplicates
        const uniqueNames = new Set(
            names.map(normaliseAnswer).filter(Boolean)
        );

        for (const name of uniqueNames) {
            candidates.push({
                searchName: name,
                birdID: accepted.birdID,
                commonName: bird.commonName,
                numberOfOccurrences: bird.numberOfOccurrences,
            });
        }
    }

    const fuse = new Fuse(candidates, {
        keys: ["searchName"],
        threshold: FUZZY_THRESHOLD,
        ignoreLocation: true,
        includeScore: true,
        minMatchCharLength: 4,
        ignoreFieldNorm: true,
    });

    // Search using the normalised input
    const results = fuse.search(normalisedInput);

    // Reject matches outside the strict similarity threshold
    const validResults = results.filter(
        (result) =>
            result.score !== undefined &&
            result.score <= FUZZY_THRESHOLD
    );

    if (validResults.length === 0) {
        return null;
    }

    const bestScore = validResults[0].score!;

    // Only consider birds whose similarity scores are
    // sufficiently close to the best match
    const closeMatches = validResults.filter(
        (result) =>
            result.score! <= bestScore + FUZZY_SCORE_TOLERANCE
    );

    // Among similarly accurate matches, prefer popular birds
    closeMatches.sort(
        (a, b) =>
            b.item.numberOfOccurrences -
            a.item.numberOfOccurrences ||
            a.score! - b.score! ||
            a.item.birdID.localeCompare(b.item.birdID)
    );

    const bestMatch = closeMatches[0].item;

    return {
        type: "FUZZY",
        birdID: bestMatch.birdID,
        commonName: bestMatch.commonName,
    };
}

export async function POST(request: NextRequest) {
    try {
        const body = await request.json();

        const { gameID, position, answer, confirmBirdID } = body;

        if (
            typeof gameID !== "string" ||
            typeof position !== "number" ||
            !Number.isInteger(position) ||
            typeof answer !== "string" ||
            (confirmBirdID !== undefined &&
                typeof confirmBirdID !== "string")
        ) {
            return NextResponse.json(
                { error: "Invalid request." },
                { status: 400 }
            );
        }

        const gameQuestion = await prisma.gameQuestion.findUnique({
            where: {
                gameID_position: {
                    gameID,
                    position,
                },
            },
            include: {
                game: true,
            },
        });

        if (!gameQuestion) {
            return NextResponse.json(
                { error: "Question not found." },
                { status: 404 }
            );
        }

        if (gameQuestion.game.status !== "IN_PROGRESS") {
            return NextResponse.json(
                { error: "This game is no longer in progress." },
                { status: 400 }
            );
        }

        if (gameQuestion.game.currentQuestionIndex !== position) {
            return NextResponse.json(
                { error: "This is not the current question." },
                { status: 400 }
            );
        }

        if (gameQuestion.submittedAt !== null) {
            return NextResponse.json(
                { error: "This question has already ended." },
                { status: 400 }
            );
        }

        if (!gameQuestion.deadlineAt) {
            return NextResponse.json(
                { error: "Question timer has not started." },
                { status: 400 }
            );
        }

        const now = new Date();

        // End the question if time has run out
        if (now >= gameQuestion.deadlineAt) {
            const result = await prisma.gameQuestion.updateMany({
                where: {
                    gameID,
                    position,
                    submittedAt: null,
                    deadlineAt: { lte: now },
                },
                data: {
                    submittedAt: now,
                    timedOut: true,
                    pointsEarned: 0,
                },
            });

            if (result.count === 0) {
                return NextResponse.json(
                    { error: "This question has already ended." },
                    { status: 409 }
                );
            }

            return NextResponse.json({
                submitted: true,
                questionEnded: true,
                status: "TIMED_OUT",
                timedOut: true,
                isCorrect: false,
                pointsEarned: 0,
            });
        }

        const trimmedAnswer = answer.trim();

        if (!trimmedAnswer) {
            return NextResponse.json(
                { error: "Please enter a bird name." },
                { status: 400 }
            );
        }

        // Load only answers accepted for this question
        const acceptedAnswers = await prisma.answer.findMany({
            where: {
                questionID: gameQuestion.questionID,
            },
            include: {
                bird: {
                    include: {
                        aliases: true,
                    },
                },
            },
        });

        const match = findMatch(trimmedAnswer, acceptedAnswers);

        // No match 
        // Record an incorrect attempt and keep the question open
        if (!match) {
            const submissionTime = new Date();

            const result = await prisma.gameQuestion.updateMany({
                where: {
                    gameID,
                    position,
                    submittedAt: null,
                    deadlineAt: { gt: submissionTime },
                },
                data: {
                    submittedAnswer: trimmedAnswer,
                    attemptCount: { increment: 1 },
                },
            });

            if (result.count === 0) {
                return NextResponse.json(
                    { error: "The question has already ended or timed out." },
                    { status: 409 }
                );
            }

            return NextResponse.json({
                submitted: true,
                questionEnded: false,
                status: "INCORRECT",
                requiresConfirmation: false,
                timedOut: false,
                isCorrect: false,
                pointsEarned: 0,
            });
        }

        // Alias or fuzzy match
        // Ask user to confirm
        if (match.type !== "CANONICAL" && !confirmBirdID) {
            const submissionTime = new Date();

            const result = await prisma.gameQuestion.updateMany({
                where: {
                    gameID,
                    position,
                    submittedAt: null,
                    deadlineAt: { gt: submissionTime },
                },
                data: {
                    // Preserve the latest input in case the timer expires.
                    submittedAnswer: trimmedAnswer,
                },
            });

            if (result.count === 0) {
                return NextResponse.json(
                    { error: "The question has already ended or timed out." },
                    { status: 409 }
                );
            }

            return NextResponse.json({
                submitted: true,
                questionEnded: false,
                status: "SUGGESTION",
                requiresConfirmation: true,
                timedOut: false,
                isCorrect: false,
                suggestion: {
                    birdID: match.birdID,
                    commonName: match.commonName,
                    originalAnswer: trimmedAnswer,
                    matchType: match.type,
                },
            });
        }

        // If confirming, verify that the submitted suggestion is still valid
        if (
            confirmBirdID &&
            (
                match.type === "CANONICAL" ||
                match.birdID !== confirmBirdID
            )
        ) {
            return NextResponse.json(
                { error: "This confirmation is invalid. Please submit your answer again." },
                { status: 400 }
            );
        }

        // Exact answer, or a valid confirmed suggestion
        const acceptedMatch = acceptedAnswers.find(
            (accepted) => accepted.birdID === match.birdID
        );

        if (!acceptedMatch) {
            return NextResponse.json(
                { error: "The matched bird is not accepted for this question." },
                { status: 400 }
            );
        }

        const rarityTier = acceptedMatch.rarityTier;
        const pointsEarned = TIER_POINTS[rarityTier] ?? 0;
        const submissionTime = new Date();

        const result = await prisma.gameQuestion.updateMany({
            where: {
                gameID,
                position,
                submittedAt: null,
                deadlineAt: { gt: submissionTime },
            },
            data: {
                submittedAnswer: trimmedAnswer,
                matchedBirdID: acceptedMatch.birdID,
                rarityTier,
                pointsEarned,
                submittedAt: submissionTime,
                attemptCount: { increment: 1 },
                timedOut: false,
            },
        });

        if (result.count === 0) {
            return NextResponse.json(
                { error: "The question has already ended or timed out." },
                { status: 409 }
            );
        }

        return NextResponse.json({
            submitted: true,
            questionEnded: true,
            status: "CORRECT",
            timedOut: false,
            isCorrect: true,
            matchedBird: acceptedMatch.bird.commonName,
            rarityTier,
            pointsEarned,
        });

    } catch (error) {
        console.error("Error submitting answer:", error);

        return NextResponse.json(
            { error: "An unexpected error occurred." },
            { status: 500 }
        );
    }
}
