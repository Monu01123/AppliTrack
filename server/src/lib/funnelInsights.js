const { pipelineStatus } = require("./applications");

const ACTIVE_STAGES = ["APPLIED", "OA_RECEIVED", "INTERVIEW", "OFFER"];

function summarizeFunnel(applications) {
  const samples = new Map(ACTIVE_STAGES.map((stage) => [stage, []]));
  const sources = new Map();

  for (const application of applications) {
    const history = application.statusHistory;
    const source = application.source?.trim()
      || (application.tags.some((tag) => tag.toLowerCase() === "referral") ? "Referral" : "Unspecified");
    const sourceKey = source.toLowerCase();
    const counts = sources.get(sourceKey) ?? { source, applications: 0, interviews: 0 };
    counts.applications++;
    if ([application, ...history].some(({ status }) => pipelineStatus(status) === "INTERVIEW")) counts.interviews++;
    sources.set(sourceKey, counts);

    // An undated legacy status makes the interval from application creation uncertain.
    let previous = history.some(({ occurredAt }) => !occurredAt)
      ? null : { stage: "APPLIED", date: application.appliedAt };
    for (const { status, occurredAt } of history) {
      if (!occurredAt || occurredAt < application.appliedAt) continue;
      const stage = pipelineStatus(status);
      if (previous?.stage === stage) continue;
      if (previous) samples.get(previous.stage)?.push(occurredAt - previous.date);
      previous = { stage, date: occurredAt };
    }
  }

  const stageTimes = Array.from(samples, ([stage, intervals]) => {
    intervals.sort((left, right) => left - right);
    const middle = Math.floor(intervals.length / 2);
    const median = intervals.length % 2 ? intervals[middle] : (intervals[middle - 1] + intervals[middle]) / 2;
    return { stage, samples: intervals.length, medianDays: intervals.length ? median / 86400000 : null };
  });

  return {
    stageTimes,
    sources: [...sources.values()].sort((left, right) => right.interviews - left.interviews || right.applications - left.applications || left.source.localeCompare(right.source)),
  };
}

module.exports = summarizeFunnel;
