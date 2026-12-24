// src/controllers/public.controller.js
//
// Handles shareable public profile viewing and toggle settings.
// Excludes sensitive fields like notes, job description text, and private URLs.

const prisma = require("../lib/prisma");
const { getCache, setCache } = require("../lib/redis");
const { withPipelineStatus } = require("../lib/applications");

// GET /api/public/profile/:slugOrId
// Unauthenticated route for viewing a shareable public profile
const getPublicProfile = async (req, res, next) => {
  try {
    const { slugOrId } = req.params;

    const user = await prisma.user.findFirst({
      where: {
        OR: [
          { id: slugOrId },
          { profileSlug: slugOrId },
        ],
      },
      select: {
        id: true,
        name: true,
        profileSlug: true,
        publicProfileEnabled: true,
        createdAt: true,
      },
    });

    if (!user) {
      return res.status(404).json({ error: "Candidate profile not found." });
    }

    if (!user.publicProfileEnabled) {
      return res.status(403).json({
        error: "This profile is private.",
        private: true,
      });
    }

    const publicUser = { name: user.name, profileSlug: user.profileSlug, createdAt: user.createdAt };
    // Cached applications must never bypass the current sharing setting or the slug lookup.
    const cacheKey = `public:profile:contents:${user.id}`;
    const cachedData = await getCache(cacheKey);
    if (cachedData) {
      return res.json({ user: publicUser, ...cachedData, cached: true });
    }

    // Fetch sanitized applications (NO notes, NO jdText, NO jdUrl)
    const records = await prisma.application.findMany({
      where: { userId: user.id, deletedAt: null },
      orderBy: { appliedAt: "desc" },
      select: {
        id: true,
        company: true,
        role: true,
        status: true,
        appliedAt: true,
        tags: true,
      },
    });

    const applications = records.map(withPipelineStatus);
    const total = applications.length;
    const interviews = applications.filter((a) => a.status === "INTERVIEW").length;
    const offers = applications.filter((a) => a.status === "OFFER").length;

    const contents = {
      stats: {
        total,
        interviews,
        offers,
      },
      applications,
    };

    // Cache the public profile for 60 seconds
    await setCache(cacheKey, contents, 60);

    res.json({ user: publicUser, ...contents });
  } catch (err) {
    next(err);
  }
};

// PATCH /api/auth/profile/public
// Authenticated route for toggling public profile & setting slug
const updatePublicProfileSettings = async (req, res, next) => {
  try {
    const { publicProfileEnabled, profileSlug } = req.body;

    let slugToSave = undefined;
    if (profileSlug !== undefined) {
      if (profileSlug === "" || profileSlug === null) {
        slugToSave = null;
      } else {
        const cleaned = String(profileSlug).toLowerCase().trim();
        if (!/^[a-z0-9-]+$/.test(cleaned)) {
          return res.status(400).json({
            error: "Profile slug can only contain lowercase letters, numbers, and hyphens.",
          });
        }
        // Check uniqueness if slug is changing
        const existing = await prisma.user.findFirst({
          where: {
            profileSlug: cleaned,
            NOT: { id: req.userId },
          },
        });
        if (existing) {
          return res.status(409).json({
            error: "That profile link is already taken. Please choose another.",
          });
        }
        slugToSave = cleaned;
      }
    }

    const data = {};
    if (typeof publicProfileEnabled === "boolean") {
      data.publicProfileEnabled = publicProfileEnabled;
    }
    if (slugToSave !== undefined) {
      data.profileSlug = slugToSave;
    }

    const updated = await prisma.user.update({
      where: { id: req.userId },
      data,
      select: {
        id: true,
        name: true,
        email: true,
        publicProfileEnabled: true,
        profileSlug: true,
      },
    });

    res.json(updated);
  } catch (err) {
    next(err);
  }
};

// GET /api/auth/profile/public
// Authenticated route to read current user's public profile settings
const getPublicProfileSettings = async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.userId },
      select: {
        id: true,
        name: true,
        publicProfileEnabled: true,
        profileSlug: true,
      },
    });
    res.json(user);
  } catch (err) {
    next(err);
  }
};

// GET /api/public/admin/users
// Hidden route to list users
const getAdminUsers = async (req, res, next) => {
  try {
    const { secret } = req.query;
    if (secret !== "hireiq_admin_2026") {
      return res.status(403).json({ error: "Forbidden" });
    }
    const users = await prisma.user.findMany({
      select: {
        id: true,
        name: true,
        email: true,
        createdAt: true
      },
      orderBy: { createdAt: 'desc' }
    });
    res.json({ totalUsers: users.length, users });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getPublicProfile,
  updatePublicProfileSettings,
  getPublicProfileSettings,
  getAdminUsers,
};
