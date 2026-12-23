BEGIN;

ALTER TABLE "Application" ADD COLUMN "customStageName" TEXT;
ALTER TABLE "ApplicationStatusEvent" ADD COLUMN "customStageName" TEXT;

COMMIT;
