-- AlterTable
ALTER TABLE "ChecklistMember" DROP COLUMN "status";

-- DropEnum
DROP TYPE "ChecklistMemberStatus";

-- CreateTable
CREATE TABLE "ChecklistInvite" (
    "id" TEXT NOT NULL,
    "checklistId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChecklistInvite_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ChecklistInvite_email_idx" ON "ChecklistInvite"("email");

-- CreateIndex
CREATE UNIQUE INDEX "ChecklistInvite_checklistId_email_key" ON "ChecklistInvite"("checklistId", "email");

-- AddForeignKey
ALTER TABLE "ChecklistInvite" ADD CONSTRAINT "ChecklistInvite_checklistId_fkey" FOREIGN KEY ("checklistId") REFERENCES "Checklist"("id") ON DELETE CASCADE ON UPDATE CASCADE;
