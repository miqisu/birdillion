import "dotenv/config";
import { PrismaClient } from "../generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { parse } from "csv-parse/sync";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";

// Rarity tier threshholds
const COMMON_THRESHOLD = 0.25;
const UNCOMMON_THRESHOLD = 0.60;
const RARE_THRESHOLD = 0.90;

const adapter = new PrismaPg({
    connectionString: process.env.POSTGRES_DIRECT_URL!,
});

const prisma = new PrismaClient({ adapter });

type BirdCSVRow = {
    commonName: string;
    scientificName: string;
    numberOfOccurrences: string;
};

async function main() {
    // Read the CSV file
    const csvPath = path.join(process.cwd(), "data", "birds.csv");
    const csvContent = readFileSync(csvPath, "utf-8");

    // Parse CSV into objects
    const birds: BirdCSVRow[] = parse(csvContent, {
        columns: true,
        skip_empty_lines: true,
        trim: true,
        bom: true,
    });

    console.log(`Found ${birds.length} birds in CSV.`);

    let imported = 0;

    for (const bird of birds) {
        const occurrences = Number(bird.numberOfOccurrences);

        if (
            !bird.commonName ||
            !bird.scientificName ||
            !Number.isSafeInteger(occurrences) ||
            occurrences < 0
        ) {
            throw new Error(
                `Invalid bird record: ${JSON.stringify(bird)}`
            );
        }

        await prisma.bird.upsert({
            where: {
                scientificName: bird.scientificName,
            },
            update: {
                commonName: bird.commonName,
                numberOfOccurrences: occurrences,
            },
            create: {
                commonName: bird.commonName,
                scientificName: bird.scientificName,
                numberOfOccurrences: occurrences,
            },
        });

        imported++;
    }

    console.log(`Successfully imported ${imported} birds.`);

    // Import questions and accepted answers
    await importQuestions();
}



// import questions
import { readdirSync } from "node:fs";

// Read all question CSV files and create the corresponding database records.
async function importQuestions() {
    const questionsDir = path.join(
        process.cwd(),
        "data",
        "generated_questions"
    );

    const answersDir = path.join(questionsDir, "answers");

    // Read questions.csv
    const questionsCSV = readFileSync(
        path.join(questionsDir, "questions.csv"),
        "utf-8"
    );

    const questions = parse(questionsCSV, {
        columns: true,
        skip_empty_lines: true,
        trim: true,
        bom: true,
    }) as { questionString: string }[];

    // Find all existing birds in the database.
    const birds = await prisma.bird.findMany({
        select: {
            birdID: true,
            scientificName: true,
            numberOfOccurrences: true,
        },
    });

    const birdMap = new Map(
        birds.map((bird) => [bird.scientificName, bird])
    );

    console.log(`Found ${questions.length} questions.`);
    console.log(`Found ${birds.length} birds in the database.`);

    // Validate all answer files before deleting existing questions.
    for (let i = 0; i < questions.length; i++) {
        const answerPath = path.join(
            answersDir,
            `q${i + 1}.csv`
        );

        if (!existsSync(answerPath)) {
            throw new Error(`Missing answer file: ${answerPath}`);
        }
    }

    // Clear previous game sessions, questions and answers.
    // Preserve birds and bird aliases.
    await prisma.$transaction([
        prisma.gameSession.deleteMany(),
        prisma.answer.deleteMany(),
        prisma.question.deleteMany(),
    ]);

    console.log("Cleared existing game sessions, questions and answers.");

    // Process each question.
    for (let i = 0; i < questions.length; i++) {
        const questionNumber = i + 1;
        const questionString = questions[i].questionString;

        const answerFilename = `q${questionNumber}.csv`;
        const answerPath = path.join(answersDir, answerFilename);

        if (!existsSync(answerPath)) {
            throw new Error(`Missing answer file: ${answerPath}`);
        }

        const answerCSV = readFileSync(answerPath, "utf-8");

        const answerRows = parse(answerCSV, {
            columns: true,
            skip_empty_lines: true,
            trim: true,
            bom: true,
        }) as {
            commonName: string;
            scientificName: string;
            numberOfOccurrences?: string;
            numberOfOccurences?: string;
        }[];

        // Resolve every answer to an existing Bird record.
        const resolvedAnswers = answerRows.map((row) => {
            const bird = birdMap.get(row.scientificName);

            if (!bird) {
                throw new Error(
                    `Bird not found in database: ${row.scientificName} ` +
                    `(question ${questionNumber})`
                );
            }

            return {
                birdID: bird.birdID,
                numberOfOccurrences: bird.numberOfOccurrences,
                scientificName: bird.scientificName,
            };
        });

        // Prevent duplicate answers within the same question.
        const uniqueNames = new Set(
            resolvedAnswers.map((answer) => answer.scientificName)
        );

        if (uniqueNames.size !== resolvedAnswers.length) {
            throw new Error(
                `Duplicate accepted answers in q${questionNumber}.csv`
            );
        }

        // Sort answers from most observed to least observed.
        const sortedAnswers = [...resolvedAnswers].sort(
            (a, b) => b.numberOfOccurrences - a.numberOfOccurrences
        );

        // Assign rarity tiers, keeping tied observation counts together.
        const rarityMap = new Map<string, number>();

        let start = 0;

        while (start < sortedAnswers.length) {
            let end = start + 1;

            while (
                end < sortedAnswers.length &&
                sortedAnswers[end].numberOfOccurrences ===
                    sortedAnswers[start].numberOfOccurrences
            ) {
                end++;
            }

            // Midpoint percentile of this tied group.
            const percentile =
                ((start + end) / 2) / sortedAnswers.length;

            let rarityTier: number;

            if (percentile <= COMMON_THRESHOLD) {
                rarityTier = 1;
            } else if (percentile <= UNCOMMON_THRESHOLD) {
                rarityTier = 2;
            } else if (percentile <= RARE_THRESHOLD) {
                rarityTier = 3;
            } else {
                rarityTier = 4;
            }

            for (let j = start; j < end; j++) {
                rarityMap.set(
                    sortedAnswers[j].scientificName,
                    rarityTier
                );
            }

            start = end;
        }

        // Create the question.
        const question = await prisma.question.create({
            data: {
                questionString,
            },
        });

        // Create its accepted answers in batches.
        const answerData = resolvedAnswers.map((answer) => ({
            questionID: question.questionID,
            birdID: answer.birdID,
            rarityTier: rarityMap.get(answer.scientificName)!,
        }));

        for (let j = 0; j < answerData.length; j += 500) {
            await prisma.answer.createMany({
                data: answerData.slice(j, j + 500),
            });
        }

        console.log(
            `Imported Q${questionNumber}: ${answerData.length} accepted answers.`
        );
    }

    console.log("Successfully imported all questions and answers.");
}



main()
    .catch((error) => {
        console.error("Error importing data:", error);
        process.exitCode = 1;
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
    