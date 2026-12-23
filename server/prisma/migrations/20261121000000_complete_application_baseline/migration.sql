BEGIN;

-- Earlier deployments added these models directly. Include them in the migration
-- history so a fresh database can also apply the later interview migrations.
ALTER TYPE "Status" ADD VALUE IF NOT EXISTS 'OA_RECEIVED' AFTER 'PHONE_SCREEN';

ALTER TABLE "User"
    ALTER COLUMN "password" DROP NOT NULL,
    ADD COLUMN IF NOT EXISTS "googleId" TEXT,
    ADD COLUMN IF NOT EXISTS "verificationToken" TEXT,
    ADD COLUMN IF NOT EXISTS "publicProfileEnabled" BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS "profileSlug" TEXT,
    ADD COLUMN IF NOT EXISTS "dailyTarget" INTEGER NOT NULL DEFAULT 3,
    ADD COLUMN IF NOT EXISTS "tokenVersion" INTEGER NOT NULL DEFAULT 0;

-- Accounts from before email verification existed could already sign in.
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "isVerified" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "User" ALTER COLUMN "isVerified" SET DEFAULT false;

CREATE UNIQUE INDEX IF NOT EXISTS "User_googleId_key" ON "User"("googleId");
CREATE UNIQUE INDEX IF NOT EXISTS "User_profileSlug_key" ON "User"("profileSlug");

CREATE TABLE IF NOT EXISTS "Resume" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "fileUrl" TEXT NOT NULL,
    "fileKey" TEXT NOT NULL,
    "extractedText" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL DEFAULT 'application/pdf',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Resume_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Resume_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id")
        ON DELETE RESTRICT ON UPDATE CASCADE
);

ALTER TABLE "Application"
    ADD COLUMN IF NOT EXISTS "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    ADD COLUMN IF NOT EXISTS "interviewDate" TIMESTAMP(3),
    ADD COLUMN IF NOT EXISTS "resumeId" TEXT;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = '"Application"'::regclass AND conname = 'Application_resumeId_fkey'
    ) THEN
        ALTER TABLE "Application" ADD CONSTRAINT "Application_resumeId_fkey"
            FOREIGN KEY ("resumeId") REFERENCES "Resume"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
END $$;

CREATE TABLE IF NOT EXISTS "ApplicationStage" (
    "id" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "stageName" TEXT NOT NULL,
    "interviewDate" TIMESTAMP(3),
    "interviewer" TEXT,
    "notes" TEXT,
    "passed" BOOLEAN,
    "roundOrder" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ApplicationStage_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ApplicationStage_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id")
        ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "Application_userId_deletedAt_idx" ON "Application"("userId", "deletedAt");
CREATE INDEX IF NOT EXISTS "Application_userId_status_idx" ON "Application"("userId", "status");
CREATE INDEX IF NOT EXISTS "Application_appliedAt_idx" ON "Application"("appliedAt");
CREATE INDEX IF NOT EXISTS "ApplicationStage_applicationId_roundOrder_idx" ON "ApplicationStage"("applicationId", "roundOrder");
CREATE INDEX IF NOT EXISTS "AiScore_applicationId_idx" ON "AiScore"("applicationId");
CREATE INDEX IF NOT EXISTS "Reminder_sent_sendAt_idx" ON "Reminder"("sent", "sendAt");
CREATE INDEX IF NOT EXISTS "Reminder_applicationId_sent_idx" ON "Reminder"("applicationId", "sent");
CREATE INDEX IF NOT EXISTS "Resume_userId_createdAt_idx" ON "Resume"("userId", "createdAt");

COMMIT;
