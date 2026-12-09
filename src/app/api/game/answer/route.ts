// Accept a game ID, the user answer, and the question position
// Matches user answer against the accepted answers, then calculate score


import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

const TIER_POINTS: Record<number, number> = {
    1: 15,
    2: 30,
    3: 50,
    4: 80,
    5: 100,
};

function normaliseAnswer(answer: string): string {
    return answer
        .trim()
        .toLowerCase()
        .replace(/\s+/g, " ");
}

export async function POST(request: NextRequest) {
    try {
        const body = await request.json();

        const { gameID, position, answer } = body;

        // Validate request
        if (
            typeof gameID !== "string" ||
            typeof position !== "number" ||
            !Number.isInteger(position) ||
            typeof answer !== "string"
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

        // Check game status
        if (gameQuestion.game.status !== "IN_PROGRESS") {
            return NextResponse.json(
                { error: "This game is no longer in progress." },
                { status: 400 }
            );
        }

        // Only allow answers for the current question
        if (gameQuestion.game.currentQuestionIndex !== position) {
            return NextResponse.json(
                { error: "This is not the current question." },
                { status: 400 }
            );
        }

        // Question has already ended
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
        const isExpired = now >= gameQuestion.deadlineAt;
        const trimmedAnswer = answer.trim();

        // If the deadline has passed, end the question.
        // Do not overwrite the last incorrect answer with an empty timeout request.
        if (isExpired) {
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
                timedOut: true,
                isCorrect: false,
                rarityTier: null,
                pointsEarned: 0,
            });
        }

        // An empty answer is only valid when the timer expires.
        if (!trimmedAnswer) {
            return NextResponse.json(
                { error: "Please enter a bird name." },
                { status: 400 }
            );
        }

        // Find accepted answers for this question.
        const acceptedAnswers = await prisma.answer.findMany({
            where: {
                questionID: gameQuestion.questionID,
            },
            include: {
                bird: true,
            },
        });

        const normalisedInput = normaliseAnswer(trimmedAnswer);

        const matchedAnswer = acceptedAnswers.find((accepted) => {
            return (
                normaliseAnswer(accepted.bird.commonName) === normalisedInput ||
                normaliseAnswer(accepted.bird.scientificName) === normalisedInput
            );
        });

        // Incorrect answer: save it, increment attempts, but keep the
        // question open so the player can try again.
        if (!matchedAnswer) {
            const result = await prisma.gameQuestion.updateMany({
                where: {
                    gameID,
                    position,
                    submittedAt: null,
                    deadlineAt: { gt: now },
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
                timedOut: false,
                isCorrect: false,
                rarityTier: null,
                pointsEarned: 0,
            });
        }

        // Correct answer: finish the question and award points.
        const rarityTier = matchedAnswer.rarityTier;
        const pointsEarned = TIER_POINTS[rarityTier] ?? 0;

        const result = await prisma.gameQuestion.updateMany({
            where: {
                gameID,
                position,
                submittedAt: null,
                deadlineAt: { gt: now },
            },
            data: {
                submittedAnswer: trimmedAnswer,
                matchedBirdID: matchedAnswer.birdID,
                rarityTier,
                pointsEarned,
                submittedAt: now,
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
            timedOut: false,
            isCorrect: true,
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