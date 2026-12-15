import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isAdminEnabled } from "@/lib/admin";
import { calculateNaturalRarityTiers } from "@/lib/rarity";

export async function GET(request: NextRequest) {
    if (!isAdminEnabled()) {
        return NextResponse.json(
            { error: "Not found." },
            { status: 404 }
        );
    }

    try {
        const questionID =
            request.nextUrl.searchParams.get("questionID");

        if (!questionID) {
            return NextResponse.json(
                { error: "Missing questionID." },
                { status: 400 }
            );
        }

        const question = await prisma.question.findUnique({
            where: {
                questionID,
            },
            select: {
                questionID: true,
                questionKey: true,
                questionString: true,
                isActive: true,
            },
        });

        if (!question) {
            return NextResponse.json(
                { error: "Question not found." },
                { status: 404 }
            );
        }

        // Retrieve only Tier 4 and Tier 5 answers
        const answers = await prisma.answer.findMany({
            where: {
                questionID,
                rarityTier: {
                    in: [3, 4, 5],
                },
            },
            select: {
                birdID: true,
                rarityTier: true,
                bird: {
                    select: {
                        commonName: true,
                        scientificName: true,
                        numberOfOccurrences: true,
                    },
                },
            },
            orderBy: [
                {
                    rarityTier: "desc",
                },
                {
                    bird: {
                        numberOfOccurrences: "asc",
                    },
                },
                {
                    bird: {
                        commonName: "asc",
                    },
                },
            ],
        });

        return NextResponse.json({
            question,
            tier3Count: answers.filter(
                (answer) => answer.rarityTier === 3
            ).length,
            tier4Count: answers.filter(
                (answer) => answer.rarityTier === 4
            ).length,
            tier5Count: answers.filter(
                (answer) => answer.rarityTier === 5
            ).length,
            answers: answers.map((answer) => ({
                birdID: answer.birdID,
                commonName: answer.bird.commonName,
                scientificName: answer.bird.scientificName,
                numberOfOccurrences:
                    answer.bird.numberOfOccurrences,
                rarityTier: answer.rarityTier,
            })),
        });

    } catch (error) {
        console.error("Error retrieving rarity answers:", error);

        return NextResponse.json(
            { error: "Failed to retrieve answers." },
            { status: 500 }
        );
    }
}

class AdminRarityError extends Error {
    constructor(
        message: string,
        public status: number
    ) {
        super(message);
    }
}

export async function PATCH(request: NextRequest) {
    if (!isAdminEnabled()) {
        return NextResponse.json(
            { error: "Not found." },
            { status: 404 }
        );
    }

    // Only allow requests from the local admin interface
    // or local command-line tools.
    const origin = request.headers.get("origin");

    if (
        origin !== null &&
        origin !== "http://localhost:3000" &&
        origin !== "http://127.0.0.1:3000"
    ) {
        return NextResponse.json(
            { error: "Forbidden origin." },
            { status: 403 }
        );
    }

    if (
        !request.headers
            .get("content-type")
            ?.toLowerCase()
            .startsWith("application/json")
    ) {
        return NextResponse.json(
            { error: "Expected application/json." },
            { status: 415 }
        );
    }

    try {
        const body = await request.json().catch(() => null);

        if (
            !body ||
            typeof body.questionID !== "string" ||
            typeof body.birdID !== "string" ||
            !body.questionID.trim() ||
            !body.birdID.trim() ||
            !["promote", "demote"].includes(body.action)
        ) {
            return NextResponse.json(
                { error: "Invalid request." },
                { status: 400 }
            );
        }

        const { questionID, birdID, action } = body;

        const result = await prisma.$transaction(
            async (tx) => {
                // Check that the question exists and is active
                const question = await tx.question.findUnique({
                    where: {
                        questionID,
                    },
                    select: {
                        questionID: true,
                        questionString: true,
                        isActive: true,
                    },
                });

                if (!question) {
                    throw new AdminRarityError(
                        "Question not found.",
                        404
                    );
                }

                if (!question.isActive) {
                    throw new AdminRarityError(
                        "Cannot modify an inactive question.",
                        400
                    );
                }

                // Retrieve every accepted answer for this question
                const answers = await tx.answer.findMany({
                    where: {
                        questionID,
                    },
                    select: {
                        birdID: true,
                        rarityTier: true,
                        bird: {
                            select: {
                                commonName: true,
                                numberOfOccurrences: true,
                            },
                        },
                    },
                });

                const target = answers.find(
                    (answer) => answer.birdID === birdID
                );

                if (!target) {
                    throw new AdminRarityError(
                        "Bird is not an accepted answer.",
                        404
                    );
                }

                // Calculate the natural rarity of every answer
                const naturalTiers =
                    calculateNaturalRarityTiers(
                        answers.map((answer) => ({
                            birdID: answer.birdID,
                            numberOfOccurrences:
                                answer.bird.numberOfOccurrences,
                        }))
                    );

                const changes: {
                    birdID: string;
                    commonName: string;
                    previousTier: number;
                    newTier: number;
                }[] = [];

                // PROMOTE
                if (action === "promote") {
                    if (target.rarityTier === 5) {
                        return {
                            message: "Bird is already Tier 5.",
                            changes,
                        };
                    }

                    if (![3, 4].includes(target.rarityTier)) {
                        throw new AdminRarityError(
                            "Only Tier 3 and 4 answers can be promoted to Tier 5.",
                            400
                        );
                    }

                    // Demote any existing Tier 5 answers
                    const existingTierFive = answers.filter(
                        (answer) => answer.rarityTier === 5
                    );

                    for (const previous of existingTierFive) {
                        const naturalTier = naturalTiers.get(
                            previous.birdID
                        )!;

                        await tx.answer.update({
                            where: {
                                questionID_birdID: {
                                    questionID,
                                    birdID: previous.birdID,
                                },
                            },
                            data: {
                                rarityTier: naturalTier,
                            },
                        });

                        changes.push({
                            birdID: previous.birdID,
                            commonName: previous.bird.commonName,
                            previousTier: target.rarityTier,
                            newTier: naturalTier,
                        });
                    }

                    // Promote the selected bird
                    await tx.answer.update({
                        where: {
                            questionID_birdID: {
                                questionID,
                                birdID,
                            },
                        },
                        data: {
                            rarityTier: 5,
                        },
                    });

                    changes.push({
                        birdID,
                        commonName: target.bird.commonName,
                        previousTier: 4,
                        newTier: 5,
                    });

                    return {
                        message:
                            `${target.bird.commonName} promoted to Tier 5.`,
                        changes,
                    };
                }

                // DEMOTE
                if (target.rarityTier !== 5) {
                    throw new AdminRarityError(
                        "Only Tier 5 answers can be demoted.",
                        400
                    );
                }

                const naturalTier = naturalTiers.get(birdID)!;

                await tx.answer.update({
                    where: {
                        questionID_birdID: {
                            questionID,
                            birdID,
                        },
                    },
                    data: {
                        rarityTier: naturalTier,
                    },
                });

                changes.push({
                    birdID,
                    commonName: target.bird.commonName,
                    previousTier: 5,
                    newTier: naturalTier,
                });

                return {
                    message:
                        `${target.bird.commonName} restored to Tier ${naturalTier}.`,
                    changes,
                };
            },
            {
                isolationLevel: "Serializable",
                maxWait: 10000,
                timeout: 30000,
            }
        );

        return NextResponse.json({
            success: true,
            ...result,
        });

    } catch (error) {
        if (error instanceof AdminRarityError) {
            return NextResponse.json(
                { error: error.message },
                { status: error.status }
            );
        }

        // Concurrent database updates may cause a transaction conflict
        if (
            typeof error === "object" &&
            error !== null &&
            "code" in error &&
            error.code === "P2034"
        ) {
            return NextResponse.json(
                { error: "Concurrent update. Please try again." },
                { status: 409 }
            );
        }

        console.error("Error updating rarity:", error);

        return NextResponse.json(
            { error: "Failed to update rarity." },
            { status: 500 }
        );
    }
}