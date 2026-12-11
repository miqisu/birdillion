-- CreateTable
CREATE TABLE "Bird" (
    "birdID" TEXT NOT NULL,
    "commonName" TEXT NOT NULL,
    "scientificName" TEXT NOT NULL,
    "numberOfOccurrences" INTEGER NOT NULL,

    CONSTRAINT "Bird_pkey" PRIMARY KEY ("birdID")
);

-- CreateTable
CREATE TABLE "Question" (
    "questionID" TEXT NOT NULL,
    "questionString" TEXT NOT NULL,

    CONSTRAINT "Question_pkey" PRIMARY KEY ("questionID")
);

-- CreateTable
CREATE TABLE "Answer" (
    "questionID" TEXT NOT NULL,
    "birdID" TEXT NOT NULL,
    "rarityTier" INTEGER NOT NULL,

    CONSTRAINT "Answer_pkey" PRIMARY KEY ("questionID","birdID")
);

-- CreateTable
CREATE TABLE "GameSession" (
    "gameID" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    "currentQuestionIndex" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'IN_PROGRESS',

    CONSTRAINT "GameSession_pkey" PRIMARY KEY ("gameID")
);

-- CreateTable
CREATE TABLE "GameQuestion" (
    "gameID" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "questionID" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3),
    "deadlineAt" TIMESTAMP(3),
    "submittedAt" TIMESTAMP(3),
    "submittedAnswer" TEXT,
    "matchedBirdID" TEXT,
    "rarityTier" INTEGER,
    "pointsEarned" INTEGER NOT NULL DEFAULT 0,
    "attemptCount" INTEGER NOT NULL DEFAULT 0,
    "timedOut" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "GameQuestion_pkey" PRIMARY KEY ("gameID","position")
);

-- CreateTable
CREATE TABLE "BirdAlias" (
    "aliasID" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "birdID" TEXT NOT NULL,

    CONSTRAINT "BirdAlias_pkey" PRIMARY KEY ("aliasID")
);

-- CreateIndex
CREATE UNIQUE INDEX "Bird_scientificName_key" ON "Bird"("scientificName");

-- CreateIndex
CREATE INDEX "Answer_birdID_idx" ON "Answer"("birdID");

-- CreateIndex
CREATE INDEX "GameQuestion_questionID_idx" ON "GameQuestion"("questionID");

-- CreateIndex
CREATE UNIQUE INDEX "GameQuestion_gameID_questionID_key" ON "GameQuestion"("gameID", "questionID");

-- CreateIndex
CREATE INDEX "BirdAlias_name_idx" ON "BirdAlias"("name");

-- CreateIndex
CREATE UNIQUE INDEX "BirdAlias_birdID_name_key" ON "BirdAlias"("birdID", "name");

-- AddForeignKey
ALTER TABLE "Answer" ADD CONSTRAINT "Answer_questionID_fkey" FOREIGN KEY ("questionID") REFERENCES "Question"("questionID") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Answer" ADD CONSTRAINT "Answer_birdID_fkey" FOREIGN KEY ("birdID") REFERENCES "Bird"("birdID") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GameQuestion" ADD CONSTRAINT "GameQuestion_gameID_fkey" FOREIGN KEY ("gameID") REFERENCES "GameSession"("gameID") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GameQuestion" ADD CONSTRAINT "GameQuestion_questionID_fkey" FOREIGN KEY ("questionID") REFERENCES "Question"("questionID") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GameQuestion" ADD CONSTRAINT "GameQuestion_matchedBirdID_fkey" FOREIGN KEY ("matchedBirdID") REFERENCES "Bird"("birdID") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BirdAlias" ADD CONSTRAINT "BirdAlias_birdID_fkey" FOREIGN KEY ("birdID") REFERENCES "Bird"("birdID") ON DELETE CASCADE ON UPDATE CASCADE;
