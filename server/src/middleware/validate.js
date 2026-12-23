// src/middleware/validate.js
//
// Zod is a validation library. You define a "schema" (rules for your data),
// then call schema.parse(data) — if data breaks the rules, Zod throws an error.
//
// This file has two things:
//   1. The validation schemas (the rules)
//   2. A reusable middleware that runs Zod before a route handler executes

const { z } = require("zod");

// ─── AUTH SCHEMAS ─────────────────────────────────────────────────────────────

// Rules for POST /api/auth/register
const registerSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters"),
  email: z.string().email("Invalid email address"),
  password: z.string().min(6, "Password must be at least 6 characters"),
});

// Rules for POST /api/auth/login
const loginSchema = z.object({
  email: z.string().email("Invalid email address"),
  password: z.string().min(1, "Password is required"),
});

const applicationStatusSchema = z.enum(["APPLIED", "PHONE_SCREEN", "OA_RECEIVED", "INTERVIEW", "OFFER", "REJECTED", "GHOSTED"]);
const customStageNameSchema = z.string().trim().min(1, "Enter a custom stage name.").max(80);
const pastTimestampSchema = z.string().datetime({ offset: true }).refine(
  (value) => Date.parse(value) <= Date.now(),
  "Choose a valid date that is today or earlier."
);
const statusEventSchema = z.object({
  status: applicationStatusSchema,
  customStageName: customStageNameSchema.optional(),
  occurredAt: pastTimestampSchema,
}).refine(({ status, customStageName }) => status !== "APPLIED" || customStageName, {
  path: ["status"],
  message: "Choose a stage after Applied or enter a custom stage name.",
});

// Rules for POST /api/applications
// .optional() means the field can be missing from req.body entirely
const applicationSchema = z.object({
  company: z.string().min(1, "Company is required"),
  role: z.string().min(1, "Role is required"),
  source: z.string().trim().max(120).nullable().optional(),
  status: applicationStatusSchema.optional(),
  customStageName: customStageNameSchema.nullable().optional(),
  appliedAt: pastTimestampSchema.optional(),
  statusChangedAt: pastTimestampSchema.optional(),
  jdUrl: z.string().url("Invalid URL").optional().or(z.literal("")),
  jdText: z.string().optional(),
  notes: z.string().optional(),
  tags: z.array(z.string()).optional(),
  interviewDate: z.string().optional().nullable(),
  resumeId: z.string().optional().nullable(),
});

// Rules for PATCH /api/applications/:id
// .partial() makes all fields optional so you can update just one field (e.g. status) without sending company/role again!
const updateApplicationSchema = applicationSchema.partial();

// Rules for POST /api/ai/score/:id
// Resume text can be omitted when the application has a linked resume.
const scoreSchema = z.object({
  resumeText: z.string().trim().min(20, "Please provide at least 20 characters of resume text or skills").max(15000, "Resume text exceeds 15,000 character limit").optional(),
  jdText: z.string().trim().max(15000, "Job description exceeds 15,000 character limit").optional(),
});
const applicationIdParamsSchema = z.object({
  id: z.string().cuid("Invalid application ID"),
});
const aiScoreResponseSchema = z.object({
  score: z.number().int().min(0).max(100),
  matched: z.array(z.string().trim().min(1).max(200)).max(20),
  missing: z.array(z.string().trim().min(1).max(200)).max(20),
  suggestions: z.array(z.string().trim().min(1).max(500)).max(20),
}).strict();

// Rules for POST /api/reminders
const reminderSchema = z.object({
  applicationId: z.string().min(1, "Application ID is required"),
  daysFromNow: z.number().int().min(1, "Days must be at least 1").optional().default(7),
});

const reminderActionSchema = z.object({ action: z.enum(["complete", "snooze"]) }).strict();

const workExperienceSchema = z.object({
  jobTitle: z.string().trim().max(120),
  company: z.string().trim().max(120),
  location: z.string().trim().max(120),
  startDate: z.string().trim().max(40),
  endDate: z.string().trim().max(40),
  description: z.string().trim().max(2000),
}).strict();

const educationSchema = z.object({
  school: z.string().trim().max(160),
  degree: z.string().trim().max(120),
  fieldOfStudy: z.string().trim().max(120),
  location: z.string().trim().max(120),
  graduationDate: z.string().trim().max(40),
}).strict();

const autofillProfileSchema = z.object({
  fullName: z.string().trim().max(120),
  phone: z.string().trim().max(40),
  location: z.string().trim().max(120),
  linkedInUrl: z.string().trim().max(300).url("Enter a valid LinkedIn URL").or(z.literal("")),
  portfolioUrl: z.string().trim().max(300).url("Enter a valid portfolio URL").or(z.literal("")),
  summary: z.string().trim().max(2000),
  skills: z.array(z.string().trim().min(1).max(80)).max(40),
  workAuthorization: z.string().trim().max(120),
  requiresSponsorship: z.boolean().nullable(),
  workExperience: z.array(workExperienceSchema).max(10),
  education: z.array(educationSchema).max(10),
}).strict();

// ─── VALIDATE MIDDLEWARE ──────────────────────────────────────────────────────
//
// This is a "middleware factory" — a function that RETURNS a middleware.
// Usage in routes: router.post("/register", validate(registerSchema), controller)
//
// How it works:
//   1. schema.safeParse(req[source]) — tries to validate without throwing
//   2. If it fails → send 400 with the error messages
//   3. If it passes → call next() to run the actual route handler

const validate = (schema, source = "body") => (req, res, next) => {
  const result = schema.safeParse(req[source]);

  if (!result.success) {
    // result.error.errors is an array of issues, e.g.:
    // [{ path: ["email"], message: "Invalid email address" }]
    const errors = result.error.errors.map((e) => ({
      field: e.path.join(".") || "_body",
      message: e.message, // what went wrong
    }));

    return res.status(400).json({ error: "Validation failed", errors });
  }

  // Use the parsed value so sanitized data is used downstream.
  req[source] = result.data;
  next();
};

module.exports = {
  validate,
  registerSchema,
  loginSchema,
  applicationSchema,
  updateApplicationSchema,
  statusEventSchema,
  scoreSchema,
  applicationIdParamsSchema,
  aiScoreResponseSchema,
  reminderSchema,
  reminderActionSchema,
  autofillProfileSchema,
};
