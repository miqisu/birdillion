-- CreateTable
CREATE TABLE "BirdAlias" (
    "aliasID" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "birdID" TEXT NOT NULL,
    CONSTRAINT "BirdAlias_birdID_fkey" FOREIGN KEY ("birdID") REFERENCES "Bird" ("birdID") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "BirdAlias_name_idx" ON "BirdAlias"("name");

-- CreateIndex
CREATE UNIQUE INDEX "BirdAlias_birdID_name_key" ON "BirdAlias"("birdID", "name");
