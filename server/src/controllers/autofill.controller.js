const prisma = require("../lib/prisma");

const emptyProfile = {
  fullName: "",
  phone: "",
  location: "",
  linkedInUrl: "",
  portfolioUrl: "",
  summary: "",
  skills: [],
  workAuthorization: "",
  requiresSponsorship: null,
  workExperience: [],
  education: [],
};

const getAutofillProfile = async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.userId },
      select: { name: true, email: true },
    });
    if (!user) {
      return res.status(404).json({ error: "User not found." });
    }

    const profile = await prisma.autofillProfile.upsert({
      where: { userId: req.userId },
      create: {
        userId: req.userId,
        fullName: user.name,
      },
      update: {},
    });

    res.json({ ...profile, email: user.email });
  } catch (err) {
    next(err);
  }
};

const updateAutofillProfile = async (req, res, next) => {
  try {
    const profile = await prisma.autofillProfile.upsert({
      where: { userId: req.userId },
      create: {
        userId: req.userId,
        ...emptyProfile,
        ...req.body,
      },
      update: req.body,
      include: { user: { select: { email: true } } },
    });

    const { user, ...data } = profile;
    res.json({ ...data, email: user.email });
  } catch (err) {
    next(err);
  }
};

module.exports = { getAutofillProfile, updateAutofillProfile };
