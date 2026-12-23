// src/routes/reminders.js
//
// Routes for managing automated follow-up reminders.
// Protected by verifyToken so users only manage their own reminders.

const express = require("express");
const router = express.Router();

const verifyToken = require("../middleware/verifyToken.js")

const { validate, reminderSchema, reminderActionSchema } = require("../middleware/validate.js")


const { createReminder, getReminders, updateReminder, deleteReminder } = require("../controllers/reminders.controller.js");

router.post("/", verifyToken, validate(reminderSchema), createReminder);
router.get("/", verifyToken, getReminders);
router.patch("/:id", verifyToken, validate(reminderActionSchema), updateReminder);
router.delete("/:id", verifyToken, deleteReminder);

module.exports = router;
