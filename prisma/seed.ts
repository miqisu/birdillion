import "dotenv/config";
import { PrismaClient } from "../generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { parse } from "csv-parse/sync";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";

// Configuration
const COMMON_THRESHOLD = 0.25;
const UNCOMMON_THRESHOLD = 0.60;
const RARE_THRESHOLD = 0.90;

const MIN_ANSWERS = 30;
const BATCH_SIZE = 500;

const DRY_RUN = !process.argv.includes("--apply");

// Database connection
const connectionString = process.env.POSTGRES_DIRECT_URL;

if (!connectionString) {
    throw new Error("POSTGRES_DIRECT_URL is not configured.");
}

const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });


// Types

type BirdCSVRow = {
    commonName: string;
    scientificName: string;
    numberOfOccurrences: string;
};

type QuestionCSVRow = {
    questionKey: string;
    questionString: string;
};

type AnswerCSVRow = {
    commonName: string;
    scientificName: string;
};

type BirdData = {
    commonName: string;
    scientificName: string;
    numberOfOccurrences: number;
};

type QuestionData = {
    questionKey: string;
    questionString: string;
    answers: {
        scientificName: string;
        rarityTier: number;
    }[];
};


// CSV reader

function readCSV<T>(filePath: string): T[] {
    if (!existsSync(filePath)) {
        throw new Error(`Missing CSV file: ${filePath}`);
    }

    return parse(readFileSync(filePath, "utf-8"), {
        columns: true,
        skip_empty_lines: true,
        trim: true,
        bom: true,
    }) as T[];
}


// Load and validate birds

function loadBirds(): Map<string, BirdData> {
    const csvPath = path.join(
        process.cwd(),
        "data",
        "birds.csv"
    );

    const rows = readCSV<BirdCSVRow>(csvPath);
    const birds = new Map<string, BirdData>();

    if (rows.length === 0) {
        throw new Error("birds.csv is empty.");
    }

    for (const row of rows) {
        const occurrences = Number(row.numberOfOccurrences);

        if (
            !row.commonName ||
            !row.scientificName ||
            !row.numberOfOccurrences?.trim() ||
            !Number.isSafeInteger(occurrences) ||
            occurrences < 0 ||
            occurrences > 2147483647
        ) {
            throw new Error(
                `Invalid bird record: ${JSON.stringify(row)}`
            );
        }

        if (birds.has(row.scientificName)) {
            throw new Error(
                `Duplicate bird: ${row.scientificName}`
            );
        }

        birds.set(row.scientificName, {
            commonName: row.commonName,
            scientificName: row.scientificName,
            numberOfOccurrences: occurrences,
        });
    }

    console.log(`Validated ${birds.size} birds.`);

    return birds;
}


// Rarity calculation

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


function assignRarityTiers(
    birds: BirdData[]
): Map<string, number> {
    const sorted = [...birds].sort(
        (a, b) =>
            b.numberOfOccurrences - a.numberOfOccurrences
    );

    const rarityMap = new Map<string, number>();

    let start = 0;

    while (start < sorted.length) {
        let end = start + 1;

        // Keep tied observation counts together
        while (
            end < sorted.length &&
            sorted[end].numberOfOccurrences ===
                sorted[start].numberOfOccurrences
        ) {
            end++;
        }

        const percentile =
            (start + end) / (2 * sorted.length);

        const rarityTier = calculateTier(percentile);

        for (let i = start; i < end; i++) {
            rarityMap.set(
                sorted[i].scientificName,
                rarityTier
            );
        }

        start = end;
    }

    return rarityMap;
}


// Load and validate questions

function loadQuestions(
    birds: Map<string, BirdData>
): QuestionData[] {
    const questionsDir = path.join(
        process.cwd(),
        "data",
        "generated_questions"
    );

    const answersDir = path.join(
        questionsDir,
        "answers"
    );

    const rows = readCSV<QuestionCSVRow>(
        path.join(questionsDir, "questions.csv")
    );

    if (rows.length < 7) {
        throw new Error(
            "At least seven questions are required."
        );
    }

    const questions: QuestionData[] = [];
    const usedKeys = new Set<string>();
    const usedStrings = new Set<string>();

    for (let i = 0; i < rows.length; i++) {
        const row = rows[i];

        if (!row.questionKey || !row.questionString) {
            throw new Error(
                `Invalid question at row ${i + 1}`
            );
        }

        if (!/^[a-z0-9_]+$/.test(row.questionKey)) {
            throw new Error(
                `Invalid question key: ${row.questionKey}`
            );
        }

        if (usedKeys.has(row.questionKey)) {
            throw new Error(
                `Duplicate question key: ${row.questionKey}`
            );
        }

        const normalisedString = row.questionString
            .trim()
            .toLowerCase()
            .replace(/\s+/g, " ");

        if (usedStrings.has(normalisedString)) {
            throw new Error(
                `Duplicate question string: ${row.questionString}`
            );
        }

        usedKeys.add(row.questionKey);
        usedStrings.add(normalisedString);

        const answerPath = path.join(
            answersDir,
            `q${i + 1}.csv`
        );

        const answerRows =
            readCSV<AnswerCSVRow>(answerPath);

        const resolvedBirds: BirdData[] = [];
        const usedBirds = new Set<string>();

        for (const answer of answerRows) {
            const scientificName = answer.scientificName;

            if (!scientificName) {
                throw new Error(
                    `Missing scientific name in ${answerPath}`
                );
            }

            if (usedBirds.has(scientificName)) {
                throw new Error(
                    `Duplicate answer in ${answerPath}: ` +
                    scientificName
                );
            }

            const bird = birds.get(scientificName);

            if (!bird) {
                throw new Error(
                    `Bird not found in birds.csv: ` +
                    scientificName
                );
            }

            usedBirds.add(scientificName);
            resolvedBirds.push(bird);
        }

        if (resolvedBirds.length <= MIN_ANSWERS) {
            throw new Error(
                `${row.questionKey} has insufficient answers.`
            );
        }

        const rarityMap = assignRarityTiers(
            resolvedBirds
        );

        questions.push({
            questionKey: row.questionKey,
            questionString: row.questionString,
            answers: resolvedBirds.map((bird) => ({
                scientificName: bird.scientificName,
                rarityTier: rarityMap.get(
                    bird.scientificName
                )!,
            })),
        });
    }

    console.log(
        `Validated ${questions.length} questions.`
    );

    return questions;
}


// Main synchronisation

async function main() {
    console.log(
        DRY_RUN
            ? "DRY RUN: No database changes will be made."
            : "APPLY MODE: Synchronising database."
    );

    // Validate every CSV before modifying the database
    const birds = loadBirds();
    const questions = loadQuestions(birds);

    const summary = await prisma.$transaction(
        async (tx) => {
            const stats = {
                birdsCreated: 0,
                birdsUpdated: 0,
                birdsUnchanged: 0,

                questionsCreated: 0,
                questionsUpdated: 0,
                questionsUnchanged: 0,
                questionsReactivated: 0,
                questionsRetired: 0,

                answersCreated: 0,
                answersUpdated: 0,
                answersRemoved: 0,
                answersUnchanged: 0,

                tierFivePreserved: 0,
            };

            // Load existing database birds
            const existingBirds =
                await tx.bird.findMany();

            const birdMap = new Map(
                existingBirds.map((bird) => [
                    bird.scientificName,
                    bird,
                ])
            );

            // Synchronise birds
            for (const bird of birds.values()) {
                const existing = birdMap.get(
                    bird.scientificName
                );

                if (!existing) {
                    stats.birdsCreated++;

                    if (!DRY_RUN) {
                        const created = await tx.bird.create({
                            data: bird,
                        });

                        birdMap.set(
                            bird.scientificName,
                            created
                        );
                    }

                    continue;
                }

                const changed =
                    existing.commonName !== bird.commonName ||
                    existing.numberOfOccurrences !==
                        bird.numberOfOccurrences;

                if (!changed) {
                    stats.birdsUnchanged++;
                    continue;
                }

                stats.birdsUpdated++;

                if (!DRY_RUN) {
                    await tx.bird.update({
                        where: {
                            birdID: existing.birdID,
                        },
                        data: {
                            commonName: bird.commonName,
                            numberOfOccurrences:
                                bird.numberOfOccurrences,
                        },
                    });
                }
            }

            // Load existing questions and accepted answers
            const existingQuestions =
                await tx.question.findMany({
                    include: {
                        answers: {
                            include: {
                                bird: {
                                    select: {
                                        scientificName: true,
                                    },
                                },
                            },
                        },
                    },
                });

            const questionMap = new Map(
                existingQuestions.map((question) => [
                    question.questionKey,
                    question,
                ])
            );

            const activeKeys = new Set(
                questions.map(
                    (question) => question.questionKey
                )
            );

            // Synchronise questions
            for (const question of questions) {
                const existing = questionMap.get(
                    question.questionKey
                );

                let questionID = existing?.questionID;

                if (!existing) {
                    stats.questionsCreated++;

                    console.log(
                        `NEW: ${question.questionKey}`
                    );

                    if (!DRY_RUN) {
                        const created =
                            await tx.question.create({
                                data: {
                                    questionKey:
                                        question.questionKey,
                                    questionString:
                                        question.questionString,
                                    isActive: true,
                                },
                            });

                        questionID = created.questionID;
                    }
                } else {
                    const wordingChanged =
                        existing.questionString !==
                        question.questionString;

                    const reactivated = !existing.isActive;

                    if (reactivated) {
                        stats.questionsReactivated++;
                    }

                    if (wordingChanged || reactivated) {
                        stats.questionsUpdated++;

                        if (!DRY_RUN) {
                            await tx.question.update({
                                where: {
                                    questionID,
                                },
                                data: {
                                    questionString:
                                        question.questionString,
                                    isActive: true,
                                },
                            });
                        }
                    } else {
                        stats.questionsUnchanged++;
                    }
                }

                // Index existing accepted answers
                const existingAnswers = new Map(
                    (existing?.answers ?? []).map(
                        (answer) => [
                            answer.bird.scientificName,
                            answer,
                        ]
                    )
                );

                const acceptedNames = new Set(
                    question.answers.map(
                        (answer) => answer.scientificName
                    )
                );

                const newAnswers: {
                    questionID: string;
                    birdID: string;
                    rarityTier: number;
                }[] = [];

                const removedBirdIDs: string[] = [];

                const tierUpdates = new Map<
                    number,
                    string[]
                >();

                // Add or update accepted answers
                for (const answer of question.answers) {
                    const previous = existingAnswers.get(
                        answer.scientificName
                    );

                    if (!previous) {
                        stats.answersCreated++;

                        if (!DRY_RUN) {
                            const bird = birdMap.get(
                                answer.scientificName
                            );

                            if (!bird || !questionID) {
                                throw new Error(
                                    "Failed to resolve answer."
                                );
                            }

                            newAnswers.push({
                                questionID,
                                birdID: bird.birdID,
                                rarityTier: answer.rarityTier,
                            });
                        }

                        continue;
                    }

                    // Preserve manually assigned Tier 5 answers
                    if (previous.rarityTier === 5) {
                        stats.tierFivePreserved++;
                        stats.answersUnchanged++;
                        continue;
                    }

                    if (
                        previous.rarityTier ===
                        answer.rarityTier
                    ) {
                        stats.answersUnchanged++;
                        continue;
                    }

                    stats.answersUpdated++;

                    if (!tierUpdates.has(answer.rarityTier)) {
                        tierUpdates.set(
                            answer.rarityTier,
                            []
                        );
                    }

                    tierUpdates
                        .get(answer.rarityTier)!
                        .push(previous.birdID);
                }

                // Identify answers no longer accepted
                for (const [name, answer] of existingAnswers) {
                    if (!acceptedNames.has(name)) {
                        stats.answersRemoved++;
                        removedBirdIDs.push(answer.birdID);
                    }
                }

                if (!DRY_RUN && questionID) {
                    // Insert new answers in batches
                    for (
                        let i = 0;
                        i < newAnswers.length;
                        i += BATCH_SIZE
                    ) {
                        await tx.answer.createMany({
                            data: newAnswers.slice(
                                i,
                                i + BATCH_SIZE
                            ),
                        });
                    }

                    // Update changed rarity tiers
                    for (const [tier, birdIDs] of tierUpdates) {
                        for (
                            let i = 0;
                            i < birdIDs.length;
                            i += BATCH_SIZE
                        ) {
                            await tx.answer.updateMany({
                                where: {
                                    questionID,
                                    birdID: {
                                        in: birdIDs.slice(
                                            i,
                                            i + BATCH_SIZE
                                        ),
                                    },
                                    rarityTier: {
                                        not: 5,
                                    },
                                },
                                data: {
                                    rarityTier: tier,
                                },
                            });
                        }
                    }

                    // Remove obsolete accepted answers
                    for (
                        let i = 0;
                        i < removedBirdIDs.length;
                        i += BATCH_SIZE
                    ) {
                        await tx.answer.deleteMany({
                            where: {
                                questionID,
                                birdID: {
                                    in: removedBirdIDs.slice(
                                        i,
                                        i + BATCH_SIZE
                                    ),
                                },
                            },
                        });
                    }
                }
            }

            // Retire questions no longer present in the CSV
            for (const question of existingQuestions) {
                if (
                    question.isActive &&
                    !activeKeys.has(question.questionKey)
                ) {
                    stats.questionsRetired++;

                    console.log(
                        `RETIRED: ${question.questionKey}`
                    );

                    if (!DRY_RUN) {
                        await tx.question.update({
                            where: {
                                questionID:
                                    question.questionID,
                            },
                            data: {
                                isActive: false,
                            },
                        });
                    }
                }
            }

            return stats;
        },
        {
            maxWait: 30000,
            timeout: 300000,
            isolationLevel: "Serializable",
        }
    );

    // Print summary
    console.log("\n" + "=".repeat(60));
    console.log("DATABASE SYNCHRONISATION SUMMARY");
    console.log("=".repeat(60));

    console.table([
        {
            entity: "Birds",
            created: summary.birdsCreated,
            updated: summary.birdsUpdated,
            unchanged: summary.birdsUnchanged,
            removed: 0,
        },
        {
            entity: "Questions",
            created: summary.questionsCreated,
            updated: summary.questionsUpdated,
            unchanged: summary.questionsUnchanged,
            removed: 0,
        },
        {
            entity: "Answers",
            created: summary.answersCreated,
            updated: summary.answersUpdated,
            unchanged: summary.answersUnchanged,
            removed: summary.answersRemoved,
        },
    ]);

    console.log(
        `Questions retired: ${summary.questionsRetired}`
    );

    console.log(
        `Questions reactivated: ${summary.questionsReactivated}`
    );

    console.log(
        `Tier 5 answers preserved: ${summary.tierFivePreserved}`
    );

    if (DRY_RUN) {
        console.log("\nDry run complete. No changes made.");
        console.log("Run with --apply to synchronise.");
    } else {
        console.log("\nDatabase synchronisation complete.");
    }
}


main()
    .catch((error) => {
        console.error("Synchronisation failed:", error);
        process.exitCode = 1;
    })
    .finally(async () => {
        await prisma.$disconnect();
    });