-- AlterTable
ALTER TABLE "Checklist" ADD COLUMN     "notifiedAt" TIMESTAMP(3),
ADD COLUMN     "notify" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "ChecklistMember" ADD COLUMN     "notifiedAt" TIMESTAMP(3),
ADD COLUMN     "notify" BOOLEAN NOT NULL DEFAULT true;
