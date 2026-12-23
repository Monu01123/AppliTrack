BEGIN;

CREATE TABLE "ApplicationStatusEvent" (
    "id" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "status" "Status" NOT NULL,
    "occurredAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ApplicationStatusEvent_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ApplicationStatusEvent_applicationId_fkey"
        FOREIGN KEY ("applicationId") REFERENCES "Application"("id")
        ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "ApplicationStatusEvent_applicationId_occurredAt_createdAt_idx"
    ON "ApplicationStatusEvent"("applicationId", "occurredAt", "createdAt");

-- Preserve the previous current status when its transition date was never recorded.
INSERT INTO "ApplicationStatusEvent" ("id", "applicationId", "status")
SELECT 'legacy-' || "id", "id", "status"
FROM "Application"
WHERE "status" <> 'APPLIED';

COMMIT;
