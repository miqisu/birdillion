-- CreateTable
CREATE TABLE "GameSession" (
    "gameID" TEXT NOT NULL PRIMARY KEY,
    "startedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" DATETIME,
    "currentQuestionIndex" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'IN_PROGRESS'
);

-- CreateTable
CREATE TABLE "GameQuestion" (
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

    PRIMARY KEY ("gameID", "position"),
    CONSTRAINT "GameQuestion_gameID_fkey" FOREIGN KEY ("gameID") REFERENCES "GameSession" ("gameID") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "GameQuestion_questionID_fkey" FOREIGN KEY ("questionID") REFERENCES "Question" ("questionID") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "GameQuestion_matchedBirdID_fkey" FOREIGN KEY ("matchedBirdID") REFERENCES "Bird" ("birdID") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "GameQuestion_questionID_idx" ON "GameQuestion"("questionID");

-- CreateIndex
CREATE UNIQUE INDEX "GameQuestion_gameID_questionID_key" ON "GameQuestion"("gameID", "questionID");
