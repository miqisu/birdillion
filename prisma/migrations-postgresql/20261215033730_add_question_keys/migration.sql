/*
  Warnings:

  - A unique constraint covering the columns `[questionKey]` on the table `Question` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "Question" ADD COLUMN     "isActive" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "questionKey" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Question_questionKey_key" ON "Question"("questionKey");
