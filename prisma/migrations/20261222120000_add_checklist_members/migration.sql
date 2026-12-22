-- CreateEnum
CREATE TYPE "ChecklistMemberStatus" AS ENUM ('INVITED', 'ACTIVE');

-- CreateTable
CREATE TABLE "ChecklistMember" (
    "id" TEXT NOT NULL,
    "checklistId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "status" "ChecklistMemberStatus" NOT NULL DEFAULT 'INVITED',
    "pinned" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ChecklistMember_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ChecklistMember_userId_idx" ON "ChecklistMember"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "ChecklistMember_checklistId_userId_key" ON "ChecklistMember"("checklistId", "userId");

-- AddForeignKey
ALTER TABLE "ChecklistMember" ADD CONSTRAINT "ChecklistMember_checklistId_fkey" FOREIGN KEY ("checklistId") REFERENCES "Checklist"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChecklistMember" ADD CONSTRAINT "ChecklistMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
