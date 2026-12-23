// src/controllers/applications.controller.js

const prisma = require("../lib/prisma");
const { delCache } = require("../lib/redis");
const { interviewStageOrder, interviewPipelineStatuses, withPipelineStatus, lockApplication } = require("../lib/applications");

// ─── GET ALL APPLICATIONS ─────────────────────────────────────────────────────
// GET /api/applications?status=APPLIED&sort=appliedAt&order=desc&page=1&limit=10

const getApplications = async (req, res, next) => {
  try {
    // Destructure query params — provide defaults if the user doesn't send them
    // req.query values are always strings, so we convert page/limit to Number later
    const {
      status,               // optional filter e.g. "APPLIED"
      sort = "appliedAt",   // which column to sort by
      order = "desc",       // sort direction
      page = 1,             // current page
      limit = 500,          // items per page (default to a high number for the Kanban board)
      tag,                  // optional tag filter
    } = req.query;

    // Build the WHERE clause for Prisma
    // userId: req.userId       → only show THIS user's applications
    // deletedAt: null          → only show NOT soft-deleted applications
    // status                   → add filter only if the query param exists
    const where = {
      userId: req.userId,
      deletedAt: null,
      ...(status && { status: status === "INTERVIEW" ? { in: interviewPipelineStatuses } : status }),
      ...(tag && { tags: { has: tag } }),
      // 💡 { ...( condition && { key: value } ) } is a common JS pattern
      //    if condition is falsy, it spreads nothing; if truthy, adds the key
    };

    // Run BOTH queries in parallel using Promise.all for better performance
    // Instead of: await query1, then await query2 (sequential — slower)
    const ALLOWED_SORT_COLUMNS = ["appliedAt", "company", "role", "status", "updatedAt"];
    const safeSort = ALLOWED_SORT_COLUMNS.includes(sort) ? sort : "appliedAt";
    const safeOrder = order?.toString().toLowerCase() === "asc" ? "asc" : "desc";
    const safeLimit = Math.min(Math.max(1, Number(limit) || 500), 500); // Max 500 per page
    const safePage = Math.max(1, Number(page) || 1);

    const [applications, total] = await Promise.all([
      prisma.application.findMany({
        where,
        orderBy: { [safeSort]: safeOrder },
        skip: (safePage - 1) * safeLimit,
        take: safeLimit,
        include: {
          stages: {
            orderBy: interviewStageOrder,
          },
          // Only return id + label — NOT extractedText (performance!)
          resume: { select: { id: true, label: true } },
        },
      }),
      prisma.application.count({ where }),
    ]);

    res.json({
      data: applications.map(withPipelineStatus),
      total,
      page: safePage,
      limit: safeLimit,
      totalPages: Math.ceil(total / safeLimit),
    });
  } catch (err) {
    next(err);
  }
};

const getApplicationAgenda = async (req, res, next) => {
  try {
    const applications = await prisma.application.findMany({
      where: { userId: req.userId, deletedAt: null },
      select: {
        id: true, company: true, role: true, status: true, customStageName: true, appliedAt: true, interviewDate: true,
        stages: {
          where: { interviewDate: { not: null } },
          select: { id: true, stageName: true, interviewDate: true, passed: true },
          orderBy: interviewStageOrder,
        },
        statusHistory: {
          where: { occurredAt: { not: null } },
          select: { occurredAt: true },
          orderBy: { occurredAt: "desc" },
          take: 1,
        },
      },
    });
    res.json(applications.map(({ statusHistory, ...application }) => ({
      ...withPipelineStatus(application),
      lastStageAt: statusHistory[0]?.occurredAt ?? application.appliedAt,
    })));
  } catch (err) {
    next(err);
  }
};

const getRecentApplicationActivity = async (req, res, next) => {
  try {
    const limit = 5;
    const activeApplication = { userId: req.userId, deletedAt: null };
    const jobFields = { id: true, company: true, role: true };
    const [applications, stageEvents] = await Promise.all([
      prisma.application.findMany({
        where: activeApplication,
        select: { ...jobFields, appliedAt: true, status: true, customStageName: true },
        orderBy: [{ appliedAt: "desc" }, { id: "desc" }],
        take: limit,
      }),
      prisma.applicationStatusEvent.findMany({
        where: { application: activeApplication, occurredAt: { not: null } },
        select: { id: true, occurredAt: true, status: true, customStageName: true, application: { select: jobFields } },
        orderBy: [{ occurredAt: "desc" }, { createdAt: "desc" }, { id: "desc" }],
        take: limit,
      }),
    ]);

    const activity = [
      ...stageEvents.map(({ application, ...event }) => ({ ...event, application, type: "stage" })),
      ...applications.map(({ appliedAt, status, customStageName, ...application }) => ({
        id: `applied-${application.id}`,
        application,
        type: "applied",
        occurredAt: appliedAt,
        status,
        customStageName,
      })),
    ];
    res.json(activity.sort((a, b) => b.occurredAt - a.occurredAt).slice(0, limit).map(withPipelineStatus));
  } catch (err) {
    next(err);
  }
};

// ─── CREATE APPLICATION ───────────────────────────────────────────────────────
// POST /api/applications

const createApplication = async (req, res, next) => {
  try {
    // Zod already validated req.body, so we trust these values
    const {
      company, role, source, status = "APPLIED", customStageName = null, jdUrl, jdText, notes, tags, interviewDate, resumeId,
      appliedAt: appliedAtInput, statusChangedAt,
    } = req.body;
    const now = new Date();
    const appliedAt = appliedAtInput ? new Date(appliedAtInput) : now;
    const occurredAt = statusChangedAt ? new Date(statusChangedAt) : now;
    const hasStage = status !== "APPLIED" || customStageName !== null;
    if (hasStage && occurredAt < appliedAt) {
      return res.status(400).json({ error: "The stage date must be on or after the applied date." });
    }

    if (resumeId) {
      const resume = await prisma.resume.findFirst({
        where: { id: resumeId, userId: req.userId },
        select: { id: true },
      });
      if (!resume) {
        return res.status(404).json({ error: "Resume not found." });
      }
    }

    const application = await prisma.application.create({
      data: {
        userId: req.userId,
        company,
        role,
        source: source || null,
        status,
        customStageName,
        appliedAt,
        ...(hasStage && { statusHistory: { create: { status, customStageName, occurredAt } } }),
        jdUrl,
        jdText,
        notes,
        tags: tags || [],
        interviewDate: interviewDate ? new Date(interviewDate) : null,
        // Only link resume if resumeId was provided (it's optional)
        ...(resumeId ? { resumeId } : {}),
      },
      include: {
        resume: { select: { id: true, label: true } },
      },
    });

    // Invalidate analytics cache
    await delCache(`analytics:summary:${req.userId}`);

    res.status(201).json(withPipelineStatus(application)); // 201 Created
  } catch (err) {
    next(err);
  }
};

// ─── GET SINGLE APPLICATION ───────────────────────────────────────────────────
// GET /api/applications/:id

const getApplication = async (req, res, next) => {
  try {
    const { id } = req.params; // :id from the URL

    // findFirst (not findUnique) lets us filter by BOTH id AND userId
    // This prevents user A from reading user B's application by guessing an ID
    const application = await prisma.application.findFirst({
      where: { id, userId: req.userId, deletedAt: null },
      include: {
        aiScores: {
          orderBy: { createdAt: "desc" },
        },
        stages: {
          orderBy: interviewStageOrder,
        },
        statusHistory: {
          select: { id: true, status: true, customStageName: true, occurredAt: true },
          orderBy: [{ occurredAt: { sort: "asc", nulls: "last" } }, { createdAt: "asc" }, { id: "asc" }],
        },
        resume: { select: { id: true, label: true } },
      },
    });

    if (!application) {
      return res.status(404).json({ error: "Application not found" });
    }

    res.json(withPipelineStatus(application));
  } catch (err) {
    next(err);
  }
};

// ─── UPDATE APPLICATION ───────────────────────────────────────────────────────
// PATCH /api/applications/:id
// PATCH = partial update (only send the fields you want to change)
// PUT   = full replacement (send ALL fields) — we use PATCH for flexibility

const updateApplication = async (req, res, next) => {
  try {
    const { id } = req.params;

    const { statusChangedAt, appliedAt: appliedAtInput, status: requestedStatus, customStageName: requestedStageName, ...updateData } = req.body;
    if (updateData.interviewDate !== undefined) {
      updateData.interviewDate = updateData.interviewDate
        ? new Date(updateData.interviewDate)
        : null;
    }
    // Allow explicitly unlinking a resume by passing resumeId: null
    if (updateData.resumeId === "") updateData.resumeId = null;
    if (updateData.source === "") updateData.source = null;
    const result = await prisma.$transaction(async (tx) => {
      const existing = await lockApplication(tx, id, req.userId);
      if (!existing) return { httpStatus: 404, error: "Application not found" };

      if (updateData.resumeId) {
        const resume = await tx.resume.findFirst({
          where: { id: updateData.resumeId, userId: req.userId },
          select: { id: true },
        });
        if (!resume) return { httpStatus: 404, error: "Resume not found." };
      }

      const status = requestedStatus ?? existing.status;
      const customStageName = requestedStageName === undefined
        ? (status === existing.status ? existing.customStageName : null)
        : requestedStageName;
      const stageChanged = status !== existing.status || customStageName !== existing.customStageName;
      const appliedAt = appliedAtInput ? new Date(appliedAtInput) : existing.appliedAt;
      const occurredAt = statusChangedAt ? new Date(statusChangedAt) : new Date();

      if (appliedAtInput || stageChanged) {
        const { _min, _max } = await tx.applicationStatusEvent.aggregate({
          where: { applicationId: id },
          _min: { occurredAt: true },
          _max: { occurredAt: true },
        });
        if (appliedAtInput && _min.occurredAt && appliedAt > _min.occurredAt) {
          return { httpStatus: 400, error: "The applied date must be on or before the first recorded stage." };
        }
        if (stageChanged && (occurredAt < appliedAt || (_max.occurredAt && occurredAt < _max.occurredAt))) {
          return { httpStatus: 400, error: "Choose a stage date on or after the applied date and the latest recorded stage." };
        }
      }

      const application = await tx.application.update({
        where: { id },
        data: {
          ...updateData,
          ...(appliedAtInput && { appliedAt }),
          ...(stageChanged && {
            status,
            customStageName,
            statusHistory: { create: { status, customStageName, occurredAt } },
          }),
        },
        include: { resume: { select: { id: true, label: true } } },
      });
      return { application };
    });
    if (result.error) return res.status(result.httpStatus).json({ error: result.error });

    // Invalidate analytics cache
    await delCache(`analytics:summary:${req.userId}`);

    res.json(withPipelineStatus(result.application));
  } catch (err) {
    next(err);
  }
};

const recordPastStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status, customStageName = null, occurredAt: occurredAtInput } = req.body;
    const occurredAt = new Date(occurredAtInput);
    const result = await prisma.$transaction(async (tx) => {
      const application = await lockApplication(tx, id, req.userId);
      if (!application) return { httpStatus: 404, error: "Application not found" };
      if (occurredAt < application.appliedAt) {
        return { httpStatus: 400, error: "The stage date must be on or after the applied date." };
      }

      const matchingStage = await tx.applicationStatusEvent.findFirst({
        where: { applicationId: id, status, customStageName, occurredAt },
      });
      if (matchingStage) return { event: matchingStage, httpStatus: 200 };

      const undatedStage = await tx.applicationStatusEvent.findFirst({
        where: { applicationId: id, status, customStageName, occurredAt: null },
      });
      if (undatedStage) {
        const event = await tx.applicationStatusEvent.update({ where: { id: undatedStage.id }, data: { occurredAt } });
        return { event, httpStatus: 200 };
      }

      const event = await tx.applicationStatusEvent.create({ data: { applicationId: id, status, customStageName, occurredAt } });
      return { event, httpStatus: 201 };
    });
    if (result.error) return res.status(result.httpStatus).json({ error: result.error });
    res.status(result.httpStatus).json(result.event);
  } catch (err) {
    next(err);
  }
};

// Soft delete application by setting deletedAt timestamp

const deleteApplication = async (req, res, next) => {
  try {
    const { id } = req.params;

    const existing = await prisma.application.findFirst({
      where: { id, userId: req.userId, deletedAt: null },
    });

    if (!existing) {
      return res.status(404).json({ error: "Application not found" });
    }

    // Set deletedAt = now — this "hides" the application from all queries
    await prisma.application.update({
      where: { id },
      data: { deletedAt: new Date() },
    });

    // Invalidate analytics cache
    await delCache(`analytics:summary:${req.userId}`);

    res.json({ message: "Application deleted successfully" });
  } catch (err) {
    next(err);
  }
};

// ─── EXPORT APPLICATIONS (CSV / JSON) ─────────────────────────────────────────
// GET /api/applications/export?format=csv|json
const exportApplications = async (req, res, next) => {
  try {
    const { format = "csv" } = req.query;

    const applications = await prisma.application.findMany({
      where: { userId: req.userId, deletedAt: null },
      orderBy: { appliedAt: "desc" },
    });

    if (format.toLowerCase() === "json") {
      res.setHeader("Content-Type", "application/json");
      res.setHeader("Content-Disposition", `attachment; filename="hireiq-applications-${new Date().toISOString().slice(0, 10)}.json"`);
      return res.send(JSON.stringify(applications, null, 2));
    }

    // CSV format
    const headers = ["ID", "Company", "Role", "Status", "Applied At", "Interview Date", "Tags", "Notes", "Job Description URL", "Custom Stage", "Source"];
    const escapeCsv = (val) => {
      if (val === null || val === undefined) return '""';
      const str = Array.isArray(val) ? val.join("; ") : String(val);
      return `"${str.replace(/"/g, '""')}"`;
    };

    const rows = applications.map((app) => [
      escapeCsv(app.id),
      escapeCsv(app.company),
      escapeCsv(app.role),
      escapeCsv(app.status),
      escapeCsv(app.appliedAt ? new Date(app.appliedAt).toISOString().slice(0, 10) : ""),
      escapeCsv(app.interviewDate ? new Date(app.interviewDate).toISOString() : ""),
      escapeCsv(app.tags),
      escapeCsv(app.notes),
      escapeCsv(app.jdUrl),
      escapeCsv(app.customStageName && /^[=+\-@\t\r\n]/.test(app.customStageName) ? `'${app.customStageName}` : app.customStageName),
      escapeCsv(app.source && /^[=+\-@\t\r\n]/.test(app.source) ? `'${app.source}` : app.source),
    ].join(","));

    const csvContent = [headers.join(","), ...rows].join("\n");

    res.setHeader("Content-Type", "text/csv");
    res.setHeader("Content-Disposition", `attachment; filename="hireiq-applications-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.send(csvContent);
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getApplications,
  getApplicationAgenda,
  getRecentApplicationActivity,
  createApplication,
  getApplication,
  updateApplication,
  recordPastStatus,
  deleteApplication,
  exportApplications,
};
