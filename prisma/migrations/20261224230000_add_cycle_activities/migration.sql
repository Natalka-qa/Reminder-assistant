-- CreateEnum
CREATE TYPE "CycleActivityGroup" AS ENUM ('DOCTOR', 'WATER', 'BODY', 'EFFORT', 'PLANS');

-- AlterTable
ALTER TABLE "CycleSettings" ADD COLUMN     "activityGroups" "CycleActivityGroup"[] DEFAULT ARRAY['DOCTOR', 'WATER', 'BODY']::"CycleActivityGroup"[],
ADD COLUMN     "customWords" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- CreateTable
CREATE TABLE "CycleTaskAck" (
    "taskId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CycleTaskAck_pkey" PRIMARY KEY ("taskId")
);

-- CreateIndex
CREATE INDEX "CycleTaskAck_userId_idx" ON "CycleTaskAck"("userId");

-- AddForeignKey
ALTER TABLE "CycleTaskAck" ADD CONSTRAINT "CycleTaskAck_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CycleTaskAck" ADD CONSTRAINT "CycleTaskAck_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

