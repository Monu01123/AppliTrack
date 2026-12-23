// src/lib/redis.js
// 
// Singleton Redis client instance.
// Gracefully handles connection failures so the app doesn't crash if Redis is unavailable.

const { createClient } = require("redis");

const redisUrl = process.env.REDIS_URL || "redis://127.0.0.1:6379";
const redisEnabled = process.env.NODE_ENV === "production" || Boolean(process.env.REDIS_URL);
const AI_SCORE_DAILY_LIMIT = 10;

const redisClient = createClient({
  url: redisUrl,
  socket: {
    reconnectStrategy: (retries) => {
      // Reconnect after 1s, max 10 times
      if (retries > 10) {
        console.error("Redis max retries reached. Giving up.");
        return new Error("Retry time exhausted");
      }
      return 1000; // 1 second
    },
  },
});

const aiScoreAttemptScript = `
  local current = tonumber(redis.call("GET", KEYS[1]) or "0")
  local limit = tonumber(ARGV[1])

  if current >= limit then
    return limit + 1
  end

  current = redis.call("INCR", KEYS[1])
  if current == 1 then
    redis.call("EXPIRE", KEYS[1], ARGV[2])
  end
  return current
`;

redisClient.on("error", (err) => {
  // We log the error but don't crash.
  // The cache methods below will just gracefully fallback to DB.
  console.error("Redis Client Error:", err.message);
});

redisClient.on("connect", () => {
  console.log("Redis Client Connected");
});

if (redisEnabled) {
  redisClient.connect().catch((err) => {
    console.error("Initial Redis connection failed:", err.message);
  });
} else {
  console.log("Redis is disabled locally; cache operations will use their fallbacks.");
}

/**
 * Helper to gracefully get JSON from Redis.
 * If Redis is down, returns null (so the app falls back to DB).
 */
const getCache = async (key) => {
  if (!redisClient.isReady) return null;
  try {
    const data = await redisClient.get(key);
    return data ? JSON.parse(data) : null;
  } catch (err) {
    console.error(`Redis Get Error [${key}]:`, err.message);
    return null;
  }
};

/**
 * Helper to gracefully save JSON to Redis with a TTL (Time To Live) in seconds.
 * If Redis is down, it silently fails (which is fine).
 */
const setCache = async (key, value, ttlSeconds = 300) => {
  if (!redisClient.isReady) return;
  try {
    await redisClient.setEx(key, ttlSeconds, JSON.stringify(value));
  } catch (err) {
    console.error(`Redis Set Error [${key}]:`, err.message);
  }
};

/**
 * Helper to delete a specific key from Redis (e.g., when a user updates their profile).
 */
const delCache = async (key) => {
  if (!redisClient.isReady) return;
  try {
    await redisClient.del(key);
  } catch (err) {
    console.error(`Redis Del Error [${key}]:`, err.message);
  }
};

const consumeDailyAiScoreAttempt = async (userId) => {
  if (!redisClient.isReady) {
    const error = new Error("AI scoring is temporarily unavailable because quota enforcement is unavailable.");
    error.statusCode = 503;
    throw error;
  }

  const dateParts = new Intl.DateTimeFormat("en", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const { year, month, day } = Object.fromEntries(
    dateParts.filter(({ type }) => ["year", "month", "day"].includes(type)).map(({ type, value }) => [type, value]),
  );
  const date = `${year}-${month}-${day}`;
  const key = `ai-score:attempts:${userId}:${date}`;

  try {
    const count = await redisClient.eval(aiScoreAttemptScript, {
      keys: [key],
      arguments: [String(AI_SCORE_DAILY_LIMIT), "172800"],
    });
    return { allowed: Number(count) <= AI_SCORE_DAILY_LIMIT };
  } catch {
    console.error("[AI quota] Redis request failed; refusing unmetered AI scoring.");
    const error = new Error("AI scoring is temporarily unavailable because quota enforcement is unavailable.");
    error.statusCode = 503;
    throw error;
  }
};

module.exports = {
  redisClient,
  getCache,
  setCache,
  delCache,
  consumeDailyAiScoreAttempt,
  AI_SCORE_DAILY_LIMIT,
};
