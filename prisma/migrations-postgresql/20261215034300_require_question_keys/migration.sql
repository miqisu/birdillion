/*
  Warnings:

  - Made the column `questionKey` on table `Question` required. This step will fail if there are existing NULL values in that column.

*/
-- AlterTable
ALTER TABLE "Question" ALTER COLUMN "questionKey" SET NOT NULL;
