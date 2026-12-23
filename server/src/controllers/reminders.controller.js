// src/controllers/reminders.controller.js
//
// Controllers for scheduling, listing, and cancelling automated follow-up reminders.

const prisma = require("../lib/prisma");
const { withPipelineStatus } = require("../lib/applications");

// ─── 1. CREATE REMINDER ───────────────────────────────────────────────────────
// POST /api/reminders
const createReminder = async (req, res, next) => {
  try {
    const { applicationId, daysFromNow } = req.body;

    const application = await prisma.application.findFirst({
      where: { id: applicationId, userId: req.userId, deletedAt: null },
    });
    if (!application) {
      return res.status(404).json({ error: "Application not found" });
    }

    const sendAt = new Date();
    sendAt.setDate(sendAt.getDate() + (daysFromNow || 7));

    const reminder = await prisma.reminder.create({
      data: { userId: req.userId, applicationId, sendAt },
    });

    res.status(201).json(reminder);
  } catch (err) {
    next(err);
  }
};

// ─── 2. LIST REMINDERS ────────────────────────────────────────────────────────
// GET /api/reminders
const getReminders = async (req, res, next) => {
  try {
    const reminders = await prisma.reminder.findMany({
      where: { userId: req.userId, application: { deletedAt: null } },
      include: {
        application: { select: { company: true, role: true, status: true } },
      },
      orderBy: { sendAt: "asc" },
    });

    res.json(reminders.map((reminder) => ({ ...reminder, application: withPipelineStatus(reminder.application) })));
  } catch (err) {
    next(err);
  }
};

const updateReminder = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { action } = req.body;
    const reminder = await prisma.reminder.findFirst({
      where: { id, userId: req.userId, application: { deletedAt: null } },
    });
    if (!reminder) return res.status(404).json({ error: "Reminder not found" });
    if (reminder.completedAt) {
      return action === "complete" ? res.json(reminder) : res.status(409).json({ error: "This follow-up is already complete." });
    }

    const now = new Date();
    const snoozedTo = new Date(Math.max(now.getTime(), reminder.sendAt.getTime()));
    snoozedTo.setDate(snoozedTo.getDate() + 1);
    const data = action === "complete" ? { completedAt: now } : { sendAt: snoozedTo, sent: false };
    const changed = await prisma.reminder.updateMany({
      where: { id, userId: req.userId, completedAt: null, sendAt: reminder.sendAt, application: { deletedAt: null } },
      data,
    });
    if (!changed.count) return res.status(409).json({ error: "This reminder changed. Refresh and try again." });
    res.json({ ...reminder, ...data });
  } catch (err) {
    next(err);
  }
};

// ─── 3. DELETE REMINDER ───────────────────────────────────────────────────────
// DELETE /api/reminders/:id
const deleteReminder = async (req, res, next) => {
  try {
    const { id } = req.params;

    const existing = await prisma.reminder.findFirst({
      where: { id, userId: req.userId },
    });
    if (!existing) {
      return res.status(404).json({ error: "Reminder not found" });
    }

    await prisma.reminder.delete({ where: { id } });

    res.json({ message: "Reminder cancelled successfully" });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  createReminder,
  getReminders,
  updateReminder,
  deleteReminder,
};
