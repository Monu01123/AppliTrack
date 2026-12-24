// src/controllers/ai.controller.js
//
// Uses the official @google/genai SDK to score a user's resume against a job description.
// Returns structured JSON (score 0-100, matched keywords, missing keywords, suggestions)
// and saves the result in the database linked to the application.

const { GoogleGenAI, Type } = require("@google/genai");
const prisma = require("../lib/prisma");
const { aiScoreResponseSchema } = require("../middleware/validate");
const { consumeDailyAiScoreAttempt, AI_SCORE_DAILY_LIMIT } = require("../lib/redis");

const ai = process.env.GEMINI_API_KEY ? new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY }) : null;

const scoreResume = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { jdText, resumeText: requestedResumeText } = req.body;

    const application = await prisma.application.findFirst({
      where: { id, userId: req.userId, deletedAt: null },
      include: { resume: { select: { extractedText: true, label: true } } },
    });
    if (!application) {
      return res.status(404).json({ error: "Application not found" });
    }

    const jobDescription = (jdText || application.jdText || "").trim();
    if (!jobDescription) {
      return res.status(400).json({ error: "Job description is required to score resume" });
    }
    if (jobDescription.length > 15000) {
      return res.status(400).json({ error: "Job description exceeds 15,000 character limit" });
    }

    // Auto-use the linked resume's extracted text.
    // If the user manually passed resumeText in the request body, use that as an override.
    const resumeText = (requestedResumeText || application.resume?.extractedText || "").trim();
    if (!requestedResumeText && application.resume && (!resumeText || /^\[Attached file:.*Text extraction unavailable or visual PDF\]$/s.test(resumeText))) {
      return res.status(400).json({ error: "This resume has no readable text. Upload a text-based PDF or DOCX to score it." });
    }
    if (!resumeText) {
      return res.status(400).json({
        error: "Please edit this application and attach a resume first.",
      });
    }
    if (resumeText.length < 20) {
      return res.status(400).json({
        error: "Please provide at least 20 characters of resume text or skills",
      });
    }
    if (resumeText.length > 15000) {
      return res.status(400).json({ error: "Resume text exceeds 15,000 character limit" });
    }

    if (!ai) return res.status(503).json({ error: "AI scoring is currently unavailable." });

    // Reserve an attempt atomically before calling Gemini. The quota uses the
    // Asia/Kolkata calendar day and includes provider failures.
    const quota = await consumeDailyAiScoreAttempt(req.userId);
    if (!quota.allowed) {
      return res.status(429).json({
        error: `Daily AI scoring attempt limit reached (${AI_SCORE_DAILY_LIMIT} per Asia/Kolkata calendar day). Please try again tomorrow.`,
      });
    }

    const prompt = `
      Compare the following resume against the job description.
      Evaluate keyword alignment, skills match, and experience relevance.
      
      Resume:
      ${resumeText}
      
      Job Description:
      ${jobDescription}
    `;


    let response;
    try {
      response = await ai.models.generateContent({
        model: process.env.GEMINI_MODEL || "gemini-2.5-flash",
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              score: {
                type: Type.INTEGER,
                description: "Overall match score from 0 to 100",
              },
              matched: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: "List of top matching skills and keywords found in both",
              },
              missing: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: "Important keywords or requirements from JD missing from the resume",
              },
              suggestions: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: "List of actionable bullet-point suggestions on how to improve the resume for this specific role",
              },
            },
            required: ["score", "matched", "missing", "suggestions"],
          },
        },
      });
    } catch (error) {
      const providerStatus = Number(error?.status || error?.statusCode);
      const errorCode = error?.code || error?.cause?.code;
      const timeoutNames = ["AbortError", "TimeoutError"];
      const timeoutCodes = ["ETIMEDOUT", "ESOCKETTIMEDOUT", "UND_ERR_CONNECT_TIMEOUT", "UND_ERR_HEADERS_TIMEOUT", "UND_ERR_BODY_TIMEOUT"];
      const unavailableCodes = ["ECONNREFUSED", "ECONNRESET", "ENOTFOUND", "EAI_AGAIN"];

      if (providerStatus === 429) {
        return res.status(429).json({ error: "AI service is rate-limited. Please try again later." });
      }
      if (
        providerStatus === 408 ||
        providerStatus === 504 ||
        timeoutNames.includes(error?.name) ||
        timeoutCodes.includes(errorCode)
      ) {
        return res.status(504).json({ error: "AI service timed out. Please try again later." });
      }
      if (
        (providerStatus >= 500 && providerStatus <= 599) ||
        unavailableCodes.includes(errorCode)
      ) {
        return res.status(503).json({ error: "AI service is temporarily unavailable. Please try again later." });
      }
      return res.status(502).json({ error: "AI service could not process the scoring request. Please try again later." });
    }


    let rawText = typeof response.text === "string" ? response.text : "";
    // Strip markdown code fences if Gemini returned ```json ... ```
    rawText = rawText.replace(/^```json\s*/i, "").replace(/\s*```$/, "").trim();

    let aiResult;
    try {
      aiResult = JSON.parse(rawText);
    } catch {
      return res.status(502).json({
        error: "AI service returned an invalid response format. Please try again.",
      });
    }

    const validatedAiResult = aiScoreResponseSchema.safeParse(aiResult);
    if (!validatedAiResult.success) {
      return res.status(502).json({
        error: "AI service returned an invalid response format. Please try again.",
      });
    }

    const savedScore = await prisma.aiScore.create({
      data: {
        applicationId: id,
        ...validatedAiResult.data,
      },
    });

    return res.status(201).json(savedScore);

  } catch (err) {
    next(err);
  }
};

module.exports = {
  scoreResume,
};
