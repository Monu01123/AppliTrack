CREATE TABLE "AutofillProfile" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "fullName" TEXT NOT NULL DEFAULT '',
    "phone" TEXT NOT NULL DEFAULT '',
    "location" TEXT NOT NULL DEFAULT '',
    "linkedInUrl" TEXT NOT NULL DEFAULT '',
    "portfolioUrl" TEXT NOT NULL DEFAULT '',
    "summary" TEXT NOT NULL DEFAULT '',
    "skills" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "workAuthorization" TEXT NOT NULL DEFAULT '',
    "requiresSponsorship" BOOLEAN,
    "workExperience" JSONB NOT NULL DEFAULT '[]',
    "education" JSONB NOT NULL DEFAULT '[]',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AutofillProfile_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AutofillProfile_userId_key" ON "AutofillProfile"("userId");
CREATE INDEX "AutofillProfile_updatedAt_idx" ON "AutofillProfile"("updatedAt");

ALTER TABLE "AutofillProfile"
ADD CONSTRAINT "AutofillProfile_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
