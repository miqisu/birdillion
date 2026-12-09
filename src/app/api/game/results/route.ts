// Accept a gameID, and if the game is completed, calculate the total score

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(request: Request) {
    try {
        const { searchParams } = new URL(request.url);
        const gameID = searchParams.get("gameID");

        if (!gameID) {
            return NextResponse.json(
                { error: "Game ID is required." },
                { status: 400 }
            );
        }

        const game = await prisma.gameSession.findUnique({
            where: { gameID },
            include: {
                questions: {
                    orderBy: { position: "asc" },
                    include: {
                        question: {
                            select: {
                                questionString: true,
                            },
                        },
                        matchedBird: {
                            select: {
                                commonName: true,
                                scientificName: true,
                            },
                        },
                    },
                },
            },
        });

        if (!game) {
            return NextResponse.json(
                { error: "Game not found." },
                { status: 404 }
            );
        }

        if (game.status !== "COMPLETED") {
            return NextResponse.json(
                { error: "Game has not been completed." },
                { status: 409 }
            );
        }

        const results = game.questions.map(question => ({
            position: question.position,
            questionString: question.question.questionString,
            submittedAnswer: question.submittedAnswer,
            isCorrect: question.matchedBirdID !== null,
            matchedBird: question.matchedBird,
            rarityTier: question.rarityTier,
            pointsEarned: question.pointsEarned,
            timedOut:
                question.submittedAt !== null &&
                question.submittedAnswer === null &&
                question.matchedBirdID === null,
        }));

        const totalScore = results.reduce(
            (total, result) => total + result.pointsEarned,
            0
        );

        return NextResponse.json({
            gameID: game.gameID,
            status: game.status,
            totalScore,
            maxScore: results.length * 100,
            correctAnswers: results.filter(r => r.isCorrect).length,
            totalQuestions: results.length,
            results,
        });

    } catch (error) {
        console.error("Error retrieving game results:", error);

        return NextResponse.json(
            { error: "Failed to retrieve game results." },
            { status: 500 }
        );
    }
}
