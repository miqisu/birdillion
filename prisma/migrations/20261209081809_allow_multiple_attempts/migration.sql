-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_GameQuestion" (
    "gameID" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "questionID" TEXT NOT NULL,
    "startedAt" DATETIME,
    "deadlineAt" DATETIME,
    "submittedAt" DATETIME,
    "submittedAnswer" TEXT,
    "matchedBirdID" TEXT,
    "rarityTier" INTEGER,
    "pointsEarned" INTEGER NOT NULL DEFAULT 0,
    "attemptCount" INTEGER NOT NULL DEFAULT 0,
    "timedOut" BOOLEAN NOT NULL DEFAULT false,

    PRIMARY KEY ("gameID", "position"),
    CONSTRAINT "GameQuestion_gameID_fkey" FOREIGN KEY ("gameID") REFERENCES "GameSession" ("gameID") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "GameQuestion_questionID_fkey" FOREIGN KEY ("questionID") REFERENCES "Question" ("questionID") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "GameQuestion_matchedBirdID_fkey" FOREIGN KEY ("matchedBirdID") REFERENCES "Bird" ("birdID") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_GameQuestion" ("deadlineAt", "gameID", "matchedBirdID", "pointsEarned", "position", "questionID", "rarityTier", "startedAt", "submittedAnswer", "submittedAt") SELECT "deadlineAt", "gameID", "matchedBirdID", "pointsEarned", "position", "questionID", "rarityTier", "startedAt", "submittedAnswer", "submittedAt" FROM "GameQuestion";
DROP TABLE "GameQuestion";
ALTER TABLE "new_GameQuestion" RENAME TO "GameQuestion";
CREATE INDEX "GameQuestion_questionID_idx" ON "GameQuestion"("questionID");
CREATE UNIQUE INDEX "GameQuestion_gameID_questionID_key" ON "GameQuestion"("gameID", "questionID");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
