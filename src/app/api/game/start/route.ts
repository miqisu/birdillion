// When a user sends a POST request to /api/game/start
// Get 7 random questions, make GameSession and GameQuestion
// Send first question to frontend

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

const QUESTIONS_PER_GAME = 7;
const TIME_LIMIT_SECONDS = 25;

// Randomly shuffle an array (Fisher-Yates algo)
function shuffle<T>(array: T[]): T[] {
    const shuffled = [...array];

    for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));

        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }

    return shuffled;
}

export async function POST() {
    try {
        // Retrieve active questions that have at least one accepted answer
        const availableQuestions = await prisma.question.findMany({
            where: {
                isActive: true,
                answers: {
                    some: {},
                },
            },
            select: {
                questionID: true,
                questionString: true,
            },
        });

        if (availableQuestions.length < QUESTIONS_PER_GAME) {
            return NextResponse.json(
                { error: "Not enough available questions." },
                { status: 500 }
            );
        }

        // Select 7 unique random questions
        const selectedQuestions = shuffle(availableQuestions)
            .slice(0, QUESTIONS_PER_GAME);

        // Start the first question's timer
        const now = new Date();
        const deadline = new Date(
            now.getTime() + TIME_LIMIT_SECONDS * 1000
        );

        // Create the game and its questions
        const game = await prisma.gameSession.create({
            data: {
                questions: {
                    create: selectedQuestions.map((question, index) => ({
                        position: index,
                        questionID: question.questionID,

                        // Only the first question starts immediately
                        ...(index === 0
                            ? {
                                  startedAt: now,
                                  deadlineAt: deadline,
                              }
                            : {}),
                    })),
                },
            },
            select: {
                gameID: true,
            },
        });

        // Return only the first question
        // Do not return its accepted answers, so players can't cheat
        return NextResponse.json({
            gameID: game.gameID,
            currentQuestion: {
                position: 0,
                questionString: selectedQuestions[0].questionString,
            },
            totalQuestions: QUESTIONS_PER_GAME,
            timeLimit: TIME_LIMIT_SECONDS,
            deadlineAt: deadline.toISOString(),
        });

    } catch (error) {
        console.error("Error starting game:", error);

        return NextResponse.json(
            { error: "Failed to start game." },
            { status: 500 }
        );
    }
}
