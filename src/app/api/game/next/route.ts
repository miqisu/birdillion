// Move through all 7 questions

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

const TOTAL_QUESTIONS = 7;
const TIME_LIMIT_SECONDS = 25;

export async function POST(request: Request) {
    try {
        const body = await request.json();
        const { gameID } = body;

        if (typeof gameID !== "string") {
            return NextResponse.json(
                { error: "Invalid game ID." },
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

        if (game.status !== "IN_PROGRESS") {
            return NextResponse.json(
                { error: "Game is already completed." },
                { status: 409 }
            );
        }

        const currentPosition = game.currentQuestionIndex;

        const currentQuestion = game.questions.find(
            q => q.position === currentPosition
        );

        if (!currentQuestion) {
            return NextResponse.json(
                { error: "Current question not found." },
                { status: 500 }
            );
        }

        if (!currentQuestion.submittedAt) {
            return NextResponse.json(
                { error: "You must submit an answer first." },
                { status: 409 }
            );
        }

        // All questions answered
        if (currentPosition === TOTAL_QUESTIONS - 1) {
            const completedAt = new Date();

            const result = await prisma.gameSession.updateMany({
                where: {
                    gameID,
                    status: "IN_PROGRESS",
                    currentQuestionIndex: currentPosition,
                },
                data: {
                    status: "COMPLETED",
                    completedAt,
                },
            });

            if (result.count !== 1) {
                return NextResponse.json(
                    { error: "Game state changed. Please try again." },
                    { status: 409 }
                );
            }

            return NextResponse.json({
                completed: true,
                gameID,
            });
        }

        const nextPosition = currentPosition + 1;
        const now = new Date();
        const deadline = new Date(
            now.getTime() + TIME_LIMIT_SECONDS * 1000
        );

        const nextQuestion = game.questions.find(
            q => q.position === nextPosition
        );

        if (!nextQuestion) {
            return NextResponse.json(
                { error: "Next question not found." },
                { status: 500 }
            );
        }

        // Start the next question
        const result = await prisma.$transaction(async tx => {
            const update = await tx.gameSession.updateMany({
                where: {
                    gameID,
                    status: "IN_PROGRESS",
                    currentQuestionIndex: currentPosition,
                },
                data: {
                    currentQuestionIndex: nextPosition,
                },
            });

            if (update.count !== 1) {
                throw new Error("Game state changed.");
            }

            await tx.gameQuestion.update({
                where: {
                    gameID_position: {
                        gameID,
                        position: nextPosition,
                    },
                },
                data: {
                    startedAt: now,
                    deadlineAt: deadline,
                },
            });

            return true;
        });

        return NextResponse.json({
            completed: false,
            currentQuestion: {
                position: nextPosition,
                questionString: nextQuestion.question.questionString,
            },
            totalQuestions: TOTAL_QUESTIONS,
            timeLimit: TIME_LIMIT_SECONDS,
            deadlineAt: deadline.toISOString(),
        });

    } catch (error) {
        console.error("Error advancing game:", error);

        return NextResponse.json(
            { error: "Failed to advance game." },
            { status: 500 }
        );
    }
}
