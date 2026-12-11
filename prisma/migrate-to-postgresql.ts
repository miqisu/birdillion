import "dotenv/config";
import Database from "better-sqlite3";
import { PrismaClient } from "../generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import path from "node:path";

// Configuration
const SQLITE_PATH = path.join(process.cwd(), "dev.db");
const BATCH_SIZE = 500;

const connectionString = process.env.POSTGRES_DIRECT_URL;

if (!connectionString) {
    throw new Error("POSTGRES_DIRECT_URL is not configured.");
}

// Open SQLite in read-only mode
const sqlite = new Database(SQLITE_PATH, {
    readonly: true,
    fileMustExist: true,
});

// Connect to PostgreSQL
const adapter = new PrismaPg({
    connectionString,
});

const prisma = new PrismaClient({ adapter });

type BirdRow = {
    birdID: string;
    commonName: string;
    scientificName: string;
    numberOfOccurrences: number;
};

type BirdAliasRow = {
    aliasID: string;
    name: string;
    birdID: string;
};

type QuestionRow = {
    questionID: string;
    questionString: string;
};

type AnswerRow = {
    questionID: string;
    birdID: string;
    rarityTier: number;
};

// Insert records in batches
async function insertBatches<T>(
    rows: T[],
    insert: (batch: T[]) => Promise<{ count: number }>,
    tableName: string
) {
    let imported = 0;

    for (let i = 0; i < rows.length; i += BATCH_SIZE) {
        const batch = rows.slice(i, i + BATCH_SIZE);
        const result = await insert(batch);

        imported += result.count;

        console.log(
            `${tableName}: ${imported}/${rows.length} imported`
        );
    }
}

async function main() {
    console.log("Reading records from SQLite...");

    const birds = sqlite
        .prepare('SELECT * FROM "Bird"')
        .all() as BirdRow[];

    const aliases = sqlite
        .prepare('SELECT * FROM "BirdAlias"')
        .all() as BirdAliasRow[];

    const questions = sqlite
        .prepare('SELECT * FROM "Question"')
        .all() as QuestionRow[];

    const answers = sqlite
        .prepare('SELECT * FROM "Answer"')
        .all() as AnswerRow[];

    console.log("\nSQLite records:");
    console.table({
        Bird: birds.length,
        BirdAlias: aliases.length,
        Question: questions.length,
        Answer: answers.length,
    });

    // Ensure the destination database is empty
    const existingCounts = {
        Bird: await prisma.bird.count(),
        BirdAlias: await prisma.birdAlias.count(),
        Question: await prisma.question.count(),
        Answer: await prisma.answer.count(),
        GameSession: await prisma.gameSession.count(),
        GameQuestion: await prisma.gameQuestion.count(),
    };

    if (Object.values(existingCounts).some(count => count > 0)) {
        console.table(existingCounts);

        throw new Error(
            "PostgreSQL database is not empty. Migration aborted."
        );
    }

    console.log("\nStarting PostgreSQL migration...");

    // Import everything in a single transaction
    await prisma.$transaction(
        async (tx) => {
            // 1. Birds
            await insertBatches(
                birds,
                batch => tx.bird.createMany({ data: batch }),
                "Bird"
            );

            // 2. Bird aliases
            await insertBatches(
                aliases,
                batch => tx.birdAlias.createMany({ data: batch }),
                "BirdAlias"
            );

            // 3. Questions
            await insertBatches(
                questions,
                batch => tx.question.createMany({ data: batch }),
                "Question"
            );

            // 4. Accepted answers
            await insertBatches(
                answers,
                batch => tx.answer.createMany({ data: batch }),
                "Answer"
            );
        },
        {
            maxWait: 30_000,
            timeout: 300_000,
        }
    );

    console.log("\nMigration completed successfully.");

    // Verify record counts
    const postgresCounts = {
        Bird: await prisma.bird.count(),
        BirdAlias: await prisma.birdAlias.count(),
        Question: await prisma.question.count(),
        Answer: await prisma.answer.count(),
    };

    const sqliteCounts = {
        Bird: birds.length,
        BirdAlias: aliases.length,
        Question: questions.length,
        Answer: answers.length,
    };

    console.log("\nMigration verification:");

    console.table(
        Object.keys(sqliteCounts).map(key => {
            const table = key as keyof typeof sqliteCounts;

            return {
                Table: table,
                SQLite: sqliteCounts[table],
                PostgreSQL: postgresCounts[table],
                Match:
                    sqliteCounts[table] === postgresCounts[table],
            };
        })
    );

    const successful = Object.keys(sqliteCounts).every(key => {
        const table = key as keyof typeof sqliteCounts;

        return sqliteCounts[table] === postgresCounts[table];
    });

    if (!successful) {
        throw new Error("Record counts do not match.");
    }

    console.log("\nAll record counts match successfully.");
}

main()
    .catch(error => {
        console.error("Migration failed:", error);
        process.exitCode = 1;
    })
    .finally(async () => {
        sqlite.close();
        await prisma.$disconnect();
    });