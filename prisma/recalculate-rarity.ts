import "dotenv/config";
import { PrismaClient } from "../generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";


// Configuration
const COMMON_THRESHOLD = 0.25;
const UNCOMMON_THRESHOLD = 0.60;
const RARE_THRESHOLD = 0.90;

const DRY_RUN = !process.argv.includes("--apply");


// Database connection
const connectionString = process.env.POSTGRES_DIRECT_URL;

if (!connectionString) {
    throw new Error("POSTGRES_DIRECT_URL is not configured.");
}

const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });


function calculateTier(percentile: number): number {
    if (percentile <= COMMON_THRESHOLD) {
        return 1;
    }

    if (percentile <= UNCOMMON_THRESHOLD) {
        return 2;
    }

    if (percentile <= RARE_THRESHOLD) {
        return 3;
    }

    return 4;
}


async function main() {
    console.log(
        DRY_RUN
            ? "DRY RUN: No database changes will be made."
            : "APPLY MODE: Updating database."
    );

    const questions = await prisma.question.findMany({
        include: {
            answers: {
                include: {
                    bird: true,
                },
            },
        },
    });

    console.log(`Found ${questions.length} questions.`);

    const updates: {
        questionID: string;
        birdID: string;
        rarityTier: number;
    }[] = [];

    const oldDistribution = [0, 0, 0, 0, 0];
    const newDistribution = [0, 0, 0, 0, 0];

    let totalAnswers = 0;

    for (const question of questions) {
        // Sort from most observed to least observed
        const sortedAnswers = [...question.answers].sort(
            (a, b) =>
                b.bird.numberOfOccurrences -
                a.bird.numberOfOccurrences
        );

        const distribution = [0, 0, 0, 0, 0];

        const n = sortedAnswers.length;

        totalAnswers += n;

        let start = 0;

        while (start < n) {
            let end = start + 1;

            // Group birds with identical observation counts
            while (
                end < n &&
                sortedAnswers[end].bird.numberOfOccurrences ===
                    sortedAnswers[start].bird.numberOfOccurrences
            ) {
                end++;
            }

            // Calculate the midpoint percentile of the tied group
            const percentile = (start + end) / (2 * n);

            const calculatedTier = calculateTier(percentile);

            for (let i = start; i < end; i++) {
                const answer = sortedAnswers[i];

                // Preserve manually assigned Tier 5 answers
                const newTier =
                    answer.rarityTier === 5
                        ? 5
                        : calculatedTier;

                oldDistribution[answer.rarityTier - 1]++;
                newDistribution[newTier - 1]++;
                distribution[newTier - 1]++;

                // Only update answers whose tier has changed
                if (answer.rarityTier !== newTier) {
                    updates.push({
                        questionID: question.questionID,
                        birdID: answer.birdID,
                        rarityTier: newTier,
                    });
                }
            }

            start = end;
        }

        console.log(`\n${question.questionString}`);
        console.log(`  Total answers: ${n}`);
        console.log(`  Common:       ${distribution[0]}`);
        console.log(`  Uncommon:     ${distribution[1]}`);
        console.log(`  Rare:         ${distribution[2]}`);
        console.log(`  Vagrant:      ${distribution[3]}`);
        console.log(`  Birdillion:   ${distribution[4]}`);
    }

    // Print overall summary
    console.log("\n" + "=".repeat(60));
    console.log("RARITY RECALCULATION SUMMARY");
    console.log("=".repeat(60));

    const tierNames = [
        "Common",
        "Uncommon",
        "Rare",
        "Vagrant",
        "One in a Birdillion",
    ];

    console.table(
        tierNames.map((name, index) => ({
            tier: index + 1,
            name,
            before: oldDistribution[index],
            after: newDistribution[index],
            percentage: totalAnswers
                ? (
                    (newDistribution[index] / totalAnswers) * 100
                ).toFixed(2) + "%"
                : "0%",
        }))
    );

    console.log(`Total questions: ${questions.length}`);
    console.log(`Total answers: ${totalAnswers}`);
    console.log(`Answers requiring updates: ${updates.length}`);

    if (DRY_RUN) {
        console.log("\nDry run complete. No changes were made.");
        console.log("Run with --apply to update the database.");
        return;
    }

    if (updates.length === 0) {
        console.log("\nAll rarity tiers are already up to date.");
        return;
    }

    // Group updates by question and target rarity tier
    const groupedUpdates = new Map<
        string,
        {
            questionID: string;
            rarityTier: number;
            birdIDs: string[];
        }
    >();

    for (const update of updates) {
        const key = `${update.questionID}:${update.rarityTier}`;

        if (!groupedUpdates.has(key)) {
            groupedUpdates.set(key, {
                questionID: update.questionID,
                rarityTier: update.rarityTier,
                birdIDs: [],
            });
        }

        groupedUpdates.get(key)!.birdIDs.push(update.birdID);
    }

    console.log("\nUpdating rarity tiers...");

    // Apply all changes in a single transaction
    await prisma.$transaction(
        async (tx) => {
            let updatedCount = 0;

            for (const group of groupedUpdates.values()) {
                const result = await tx.answer.updateMany({
                    where: {
                        questionID: group.questionID,
                        birdID: {
                            in: group.birdIDs,
                        },
                        rarityTier: {
                            not: 5,
                        },
                    },
                    data: {
                        rarityTier: group.rarityTier,
                    },
                });

                updatedCount += result.count;
            }

            if (updatedCount !== updates.length) {
                throw new Error(
                    `Expected ${updates.length} updates, ` +
                    `but updated ${updatedCount}.`
                );
            }
        },
        {
            maxWait: 30000,
            timeout: 300000,
        }
    );

    console.log("\nSuccessfully updated all rarity tiers.");
}


main()
    .catch((error) => {
        console.error("Rarity recalculation failed:", error);
        process.exitCode = 1;
    })
    .finally(async () => {
        await prisma.$disconnect();
    });