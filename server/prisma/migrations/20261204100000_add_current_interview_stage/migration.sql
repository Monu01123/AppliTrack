BEGIN;

ALTER TABLE "Application" ADD COLUMN "currentInterviewStageId" TEXT;

CREATE UNIQUE INDEX "Application_currentInterviewStageId_key"
    ON "Application"("currentInterviewStageId");

ALTER TABLE "Application" ADD CONSTRAINT "Application_currentInterviewStageId_fkey"
    FOREIGN KEY ("currentInterviewStageId") REFERENCES "ApplicationStage"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;

COMMIT;
