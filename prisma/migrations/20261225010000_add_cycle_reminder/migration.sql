-- AlterTable
ALTER TABLE "CycleSettings" ADD COLUMN     "remindAhead" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "remindFailures" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "remindedFor" TEXT;

