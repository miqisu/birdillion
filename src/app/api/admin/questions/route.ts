import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isAdminEnabled } from "@/lib/admin";

export async function GET() {
    if (!isAdminEnabled()) {
        return NextResponse.json(
            { error: "Not found." },
            { status: 404 }
        );
    }

    try {
        // Retrieve all active questions
        const questions = await prisma.question.findMany({
            where: {
                isActive: true,
            },
            select: {
                questionID: true,
                questionKey: true,
                questionString: true,
            },
            orderBy: {
                questionString: "asc",
            },
        });

        // Count Tier 4 and Tier 5 answers per question
        const rarityCounts = await prisma.answer.groupBy({
            by: ["questionID", "rarityTier"],
            where: {
                question: {
                    isActive: true,
                },
                rarityTier: {
                    in: [3, 4, 5],
                },
            },
            _count: {
                _all: true,
            },
        });

        const countMap = new Map<string, number>();

        for (const count of rarityCounts) {
            countMap.set(
                `${count.questionID}:${count.rarityTier}`,
                count._count._all
            );
        }

        const result = questions.map((question) => ({
            ...question,
            tier3Count:
                countMap.get(`${question.questionID}:3`) ?? 0,
            tier4Count:
                countMap.get(`${question.questionID}:4`) ?? 0,
            tier5Count:
                countMap.get(`${question.questionID}:5`) ?? 0,
        }));

        return NextResponse.json({
            questions: result,
        });

    } catch (error) {
        console.error("Error retrieving admin questions:", error);

        return NextResponse.json(
            { error: "Failed to retrieve questions." },
            { status: 500 }
        );
    }
}