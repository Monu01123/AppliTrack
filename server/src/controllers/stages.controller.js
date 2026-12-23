// src/controllers/stages.controller.js
//
// Controller for Interview Stage Timeline & Round-by-Round Notes.
// Handles adding, updating, and deleting individual interview rounds for an application.

const prisma = require("../lib/prisma");
const { interviewStageOrder, lockApplication } = require("../lib/applications");

const findRoundForUpdate = async (tx, id, userId) => {
  const round = await tx.applicationStage.findUnique({ where: { id }, select: { applicationId: true } });
  if (!round || !(await lockApplication(tx, round.applicationId, userId))) return null;
  return tx.applicationStage.findUnique({ where: { id } });
};

// GET /api/applications/:applicationId/stages
const getStages = async (req, res, next) => {
  try {
    const { applicationId } = req.params;

    // Verify application belongs to user
    const app = await prisma.application.findFirst({
      where: { id: applicationId, userId: req.userId, deletedAt: null },
    });
    if (!app) {
      return res.status(404).json({ error: "Application not found" });
    }

    const stages = await prisma.applicationStage.findMany({
      where: { applicationId },
      orderBy: interviewStageOrder,
    });

    res.json(stages);
  } catch (err) {
    next(err);
  }
};

// POST /api/applications/:applicationId/stages
const addStage = async (req, res, next) => {
  try {
    const { applicationId } = req.params;
    const { stageName, interviewDate, interviewer, notes, passed, roundOrder } = req.body;

    if (!stageName) {
      return res.status(400).json({ error: "stageName is required" });
    }

    const result = await prisma.$transaction(async (tx) => {
      if (!(await lockApplication(tx, applicationId, req.userId))) return null;

      let finalOrder = Number(roundOrder);
      if (!Number.isInteger(finalOrder) || finalOrder < 1) {
        const { _max } = await tx.applicationStage.aggregate({ where: { applicationId }, _max: { roundOrder: true } });
        finalOrder = (_max.roundOrder ?? 0) + 1;
      }

      const stage = await tx.applicationStage.create({
        data: {
          applicationId,
          stageName,
          interviewDate: interviewDate ? new Date(interviewDate) : null,
          interviewer: interviewer || null,
          notes: notes || null,
          passed: passed == null ? null : Boolean(passed),
          roundOrder: finalOrder,
        },
      });
      const earlierRounds = {
        OR: [
          { roundOrder: { lt: stage.roundOrder } },
          { roundOrder: stage.roundOrder, createdAt: { lt: stage.createdAt } },
          { roundOrder: stage.roundOrder, createdAt: stage.createdAt, id: { lt: stage.id } },
        ],
      };
      const passedRounds = await tx.applicationStage.updateMany({
        where: { applicationId, passed: null, ...earlierRounds },
        data: { passed: true },
      });
      if (passedRounds.count > 0) {
        await tx.application.updateMany({
          where: { id: applicationId, currentInterviewStage: { is: { passed: true, ...earlierRounds } } },
          data: { currentInterviewStageId: null },
        });
      }

      const stages = await tx.applicationStage.findMany({ where: { applicationId }, orderBy: interviewStageOrder });
      return { ...stage, stages };
    });
    if (!result) return res.status(404).json({ error: "Application not found" });
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
};

// PATCH /api/stages/:id
const updateStage = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { stageName, interviewDate, interviewer, notes, passed, roundOrder } = req.body;

    const updated = await prisma.$transaction(async (tx) => {
      const stage = await findRoundForUpdate(tx, id, req.userId);
      if (!stage) return null;

      const updatedStage = await tx.applicationStage.update({
        where: { id },
        data: {
          ...(stageName !== undefined && { stageName }),
          ...(interviewDate !== undefined && { interviewDate: interviewDate ? new Date(interviewDate) : null }),
          ...(interviewer !== undefined && { interviewer }),
          ...(notes !== undefined && { notes }),
          ...(passed !== undefined && { passed: passed === null ? null : Boolean(passed) }),
          ...(roundOrder !== undefined && { roundOrder: Number(roundOrder) }),
        },
      });

      if (passed !== undefined && updatedStage.passed !== null) {
        await tx.application.updateMany({
          where: { id: stage.applicationId, currentInterviewStageId: id },
          data: { currentInterviewStageId: null },
        });
      }
      return updatedStage;
    });

    if (!updated) return res.status(404).json({ error: "Stage not found" });
    res.json(updated);
  } catch (err) {
    next(err);
  }
};

// PUT /api/stages/:id/current
const setCurrentStage = async (req, res, next) => {
  try {
    const { id } = req.params;
    const result = await prisma.$transaction(async (tx) => {
      const stage = await findRoundForUpdate(tx, id, req.userId);
      if (!stage) return { httpStatus: 404, error: "Stage not found" };
      if (stage.passed !== null) return { httpStatus: 400, error: "Choose a pending interview round." };

      const application = await tx.application.update({
        where: { id: stage.applicationId },
        data: { currentInterviewStageId: id },
        select: { id: true, currentInterviewStageId: true },
      });
      return { application };
    });

    if (result.error) return res.status(result.httpStatus).json({ error: result.error });
    res.json(result.application);
  } catch (err) {
    next(err);
  }
};

// DELETE /api/stages/:id
const deleteStage = async (req, res, next) => {
  try {
    const { id } = req.params;

    const deleted = await prisma.$transaction(async (tx) => {
      const stage = await findRoundForUpdate(tx, id, req.userId);
      if (!stage) return false;
      await tx.applicationStage.delete({ where: { id } });
      return true;
    });
    if (!deleted) return res.status(404).json({ error: "Stage not found" });

    res.json({ success: true, message: "Stage deleted successfully" });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getStages,
  addStage,
  updateStage,
  deleteStage,
  setCurrentStage,
};
