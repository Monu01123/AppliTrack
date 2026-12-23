const interviewStageOrder = [{ roundOrder: "asc" }, { createdAt: "asc" }, { id: "asc" }];
const interviewPipelineStatuses = ["INTERVIEW", "PHONE_SCREEN"];

const pipelineStatus = (status) => status === "PHONE_SCREEN" ? "INTERVIEW" : status;
const withPipelineStatus = (application) => ({ ...application, status: pipelineStatus(application.status) });

// Serialize changes to an application's status and interview rounds.
const lockApplication = async (tx, id, userId) => {
  const [application] = await tx.$queryRaw`
    SELECT "id", "status"::text AS "status", "customStageName", "appliedAt" FROM "Application"
    WHERE "id" = ${id} AND "userId" = ${userId} AND "deletedAt" IS NULL
    FOR UPDATE
  `;
  return application;
};

module.exports = { interviewStageOrder, interviewPipelineStatuses, pipelineStatus, withPipelineStatus, lockApplication };
