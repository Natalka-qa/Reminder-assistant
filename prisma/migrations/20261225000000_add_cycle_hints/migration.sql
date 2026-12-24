-- CreateTable
CREATE TABLE "CycleHintDismissal" (
    "userId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "until" TEXT,

    CONSTRAINT "CycleHintDismissal_pkey" PRIMARY KEY ("userId","key")
);

-- AddForeignKey
ALTER TABLE "CycleHintDismissal" ADD CONSTRAINT "CycleHintDismissal_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

