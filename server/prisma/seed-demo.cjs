const bcrypt = require("bcryptjs");
const { PrismaClient } = require("@prisma/client");
const fixture = require("./demo-fixture.json");

// Only writes to the database deliberately supplied for this demo run.
const databaseUrl = process.env.DEMO_DATABASE_URL;
const email = process.env.DEMO_EMAIL?.trim().toLowerCase();
const password = process.env.DEMO_PASSWORD;
if (!databaseUrl || !email || !password) {
  console.error("Set DEMO_DATABASE_URL, DEMO_EMAIL and DEMO_PASSWORD to seed the demo workspace.");
  process.exit(1);
}
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 12 || Buffer.byteLength(password) > 72) {
  console.error("Use a valid demo email and a unique password of at least 12 characters and at most 72 bytes.");
  process.exit(1);
}

const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } });
const indiaOffset = 330 * 60_000;
const todayInIndia = new Date(Date.now() + indiaOffset).toISOString().slice(0, 10);

function demoDate([offset, time]) {
  const date = new Date(`${todayInIndia}T${time}:00+05:30`);
  date.setUTCDate(date.getUTCDate() + offset);
  return date;
}

async function seed() {
  const passwordHash = await bcrypt.hash(password, 12);
  await prisma.$transaction(async (tx) => {
    if (await tx.user.findUnique({ where: { email }, select: { id: true } })) {
      throw new Error("This email already exists in the target database. Use another email to create a fresh demo.");
    }

    const { name, dailyTarget, autofillProfile, applications } = fixture;
    const user = await tx.user.create({
      data: { name, email, password: passwordHash, isVerified: true, reminderOn: false, dailyTarget, autofillProfile: { create: autofillProfile } },
      select: { id: true },
    });

    for (const { applied, history = [], rounds = [], reminders = [], ...job } of applications) {
      const application = await tx.application.create({
        data: {
          ...job,
          userId: user.id,
          appliedAt: demoDate(applied),
          statusHistory: { create: history.map(({ date, ...event }) => ({ ...event, occurredAt: demoDate(date) })) },
          stages: { create: rounds.map(({ date, current, ...round }, index) => ({ ...round, interviewDate: demoDate(date), roundOrder: index + 1 })) },
          reminders: { create: reminders.map((date) => ({ userId: user.id, sendAt: demoDate(date), sent: true })) },
        },
        select: { id: true, stages: { select: { id: true }, orderBy: { roundOrder: "asc" } } },
      });

      const currentIndex = rounds.findIndex(({ current }) => current);
      if (currentIndex >= 0) {
        await tx.application.update({ where: { id: application.id }, data: { currentInterviewStageId: application.stages[currentIndex].id } });
      }
    }
  }, { timeout: 60_000 });

  console.log(`Created the ${fixture.name} demo workspace with ${fixture.applications.length} fictional applications.`);
}

seed().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
