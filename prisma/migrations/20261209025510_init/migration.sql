-- CreateTable
CREATE TABLE "Bird" (
    "birdID" TEXT NOT NULL PRIMARY KEY,
    "commonName" TEXT NOT NULL,
    "scientificName" TEXT NOT NULL,
    "numberOfOccurrences" INTEGER NOT NULL
);

-- CreateTable
CREATE TABLE "Question" (
    "questionID" TEXT NOT NULL PRIMARY KEY,
    "questionString" TEXT NOT NULL
);

-- CreateTable
CREATE TABLE "Answer" (
    "questionID" TEXT NOT NULL,
    "birdID" TEXT NOT NULL,
    "rarityTier" INTEGER NOT NULL,

    PRIMARY KEY ("questionID", "birdID"),
    CONSTRAINT "Answer_questionID_fkey" FOREIGN KEY ("questionID") REFERENCES "Question" ("questionID") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Answer_birdID_fkey" FOREIGN KEY ("birdID") REFERENCES "Bird" ("birdID") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "Bird_scientificName_key" ON "Bird"("scientificName");

-- CreateIndex
CREATE INDEX "Answer_birdID_idx" ON "Answer"("birdID");
