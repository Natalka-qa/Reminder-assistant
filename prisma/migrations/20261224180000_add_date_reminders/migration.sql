-- AlterTable
ALTER TABLE "ImportantDate" ADD COLUMN     "remindFailures" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "remindedOn" TEXT;
