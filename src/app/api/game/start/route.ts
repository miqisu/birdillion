// When a user sends a POST request to /api/game/start
// Get 7 random questions, make GameSession and GameQuestion
// Send first question to frontend

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isAdminEnabled } from "@/lib/admin";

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

export async function POST(request: NextRequest) {
    try {
        let testQuestionID: string | undefined;

        // Normal games do not need a request body
        const rawBody = await request.text();

        if (rawBody.trim()) {
            let body;

            try {
                body = JSON.parse(rawBody);
            } catch {
                return NextResponse.json(
                    { error: "Invalid JSON body." },
                    { status: 400 }
                );
            }

            if (
                !body ||
                typeof body !== "object" ||
                Array.isArray(body)
            ) {
                return NextResponse.json(
                    { error: "Invalid request body." },
                    { status: 400 }
                );
            }

            if (body.testQuestionID !== undefined) {
                // Test games are only available locally
                if (!isAdminEnabled()) {
                    return NextResponse.json(
                        { error: "Test games are not available." },
                        { status: 403 }
                    );
                }

                if (
                    typeof body.testQuestionID !== "string" ||
                    !body.testQuestionID.trim()
                ) {
                    return NextResponse.json(
                        { error: "Invalid testQuestionID." },
                        { status: 400 }
                    );
                }

                testQuestionID = body.testQuestionID.trim();
            }
        }
        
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

        // Select 7 unique random questions, or test question
        let selectedQuestions: typeof availableQuestions;

        if (testQuestionID) {
            // Find the requested test question
            const testQuestion = availableQuestions.find(
                (question) =>
                    question.questionID === testQuestionID
            );

            if (!testQuestion) {
                return NextResponse.json(
                    { error: "Test question is not available." },
                    { status: 404 }
                );
            }

            // Exclude the test question from the random selection
            const remainingQuestions = availableQuestions.filter(
                (question) =>
                    question.questionID !== testQuestionID
            );

            // Selected question first, followed by six random questions
            selectedQuestions = [
                testQuestion,
                ...shuffle(remainingQuestions).slice(
                    0,
                    QUESTIONS_PER_GAME - 1
                ),
            ];
        } else {
            // Normal game: select seven unique random questions
            selectedQuestions = shuffle(availableQuestions)
                .slice(0, QUESTIONS_PER_GAME);
        }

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
