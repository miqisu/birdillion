// Accept a game ID, the user answer, and the question position
// Matches user answer against the accepted answers, then calculate score

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

const TIER_POINTS: Record<number, number> = {
    1: 15,
    2: 30,
    3: 50,
    4: 80,
    5: 100,
};

function normaliseAnswer(answer: string): string {
    return answer.trim().toLowerCase().replace(/\s+/g, " ");
}

export async function POST(request: Request) {
    try {
        const body = await request.json();

        const { gameID, position, answer } = body;

        // Validate request data.
        if (
            typeof gameID !== "string" ||
            typeof position !== "number" ||
            !Number.isInteger(position) ||
            position < 0 ||
            typeof answer !== "string" ||
            answer.length > 100
        ) {
            return NextResponse.json(
                { error: "Invalid request data." },
                { status: 400 }
            );
        }

        // Find the requested question in this game session
        const gameQuestion = await prisma.gameQuestion.findFirst({
            where: {
                gameID,
                position,
            },
            include: {
                game: true,
            },
        });

        if (!gameQuestion) {
            return NextResponse.json(
                { error: "Game question not found." },
                { status: 404 }
            );
        }

        // Check that the game is still active
        if (gameQuestion.game.status !== "IN_PROGRESS") {
            return NextResponse.json(
                { error: "This game is no longer active." },
                { status: 409 }
            );
        }

        // Only the current question can receive an answer
        if (gameQuestion.game.currentQuestionIndex !== position) {
            return NextResponse.json(
                { error: "This is not the current question." },
                { status: 409 }
            );
        }

        // Only one attempt per question
        if (gameQuestion.submittedAt !== null) {
            return NextResponse.json(
                { error: "An answer has already been submitted." },
                { status: 409 }
            );
        }

        if (!gameQuestion.deadlineAt) {
            return NextResponse.json(
                { error: "The question timer has not started." },
                { status: 409 }
            );
        }

        const now = new Date();
        const timedOut = now >= gameQuestion.deadlineAt;
        const submittedAnswer = answer.trim();

        // An empty answer is only allowed when time has expired
        if (!timedOut && submittedAnswer.length === 0) {
            return NextResponse.json(
                { error: "Please enter an answer." },
                { status: 400 }
            );
        }

        let matchedBird: {
            birdID: string;
            rarityTier: number;
        } | null = null;

        if (!timedOut) {
            // Retrieve accepted answers for this question
            const acceptedAnswers = await prisma.answer.findMany({
                where: {
                    questionID: gameQuestion.questionID,
                },
                select: {
                    rarityTier: true,
                    bird: {
                        select: {
                            birdID: true,
                            commonName: true,
                            scientificName: true,
                        },
                    },
                },
            });

            const normalisedInput = normaliseAnswer(submittedAnswer);

            // Match against common or scientific name
            const match = acceptedAnswers.find(({ bird }) =>
                normaliseAnswer(bird.commonName) === normalisedInput ||
                normaliseAnswer(bird.scientificName) === normalisedInput
            );

            if (match) {
                matchedBird = {
                    birdID: match.bird.birdID,
                    rarityTier: match.rarityTier,
                };
            }
        }

        const pointsEarned = matchedBird
            ? TIER_POINTS[matchedBird.rarityTier] ?? 0
            : 0;

        // Conditional update prevents two simultaneous submissions
        const updateResult = await prisma.gameQuestion.updateMany({
            where: {
                gameID,
                position,
                submittedAt: null,
            },
            data: {
                submittedAt: now,
                submittedAnswer: timedOut ? null : submittedAnswer,
                matchedBirdID: matchedBird?.birdID ?? null,
                rarityTier: matchedBird?.rarityTier ?? null,
                pointsEarned,
            },
        });

        if (updateResult.count !== 1) {
            return NextResponse.json(
                { error: "An answer has already been submitted." },
                { status: 409 }
            );
        }

        return NextResponse.json({
            submitted: true,
            timedOut,
            isCorrect: matchedBird !== null,
            rarityTier: matchedBird?.rarityTier ?? null,
            pointsEarned,
        });

    } catch (error) {
        console.error("Error submitting answer:", error);

        return NextResponse.json(
            { error: "Failed to submit answer." },
            { status: 500 }
        );
    }
}
