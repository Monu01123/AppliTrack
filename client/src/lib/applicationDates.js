const statusOptions = [
  { value: "APPLIED", label: "Applied" },
  { value: "PHONE_SCREEN", label: "Phone screen" },
  { value: "OA_RECEIVED", label: "Online assessment received" },
  { value: "INTERVIEW", label: "Interview" },
  { value: "OFFER", label: "Offer received" },
  { value: "REJECTED", label: "Rejected" },
  { value: "GHOSTED", label: "Ghosted" },
];

export const APPLICATION_STATUS_OPTIONS = statusOptions.filter(({ value }) => value !== "PHONE_SCREEN");
export const applicationStatusLabels = Object.fromEntries(statusOptions.map(({ value, label }) => [value, label]));

const statusOrder = new Map(statusOptions.map(({ value }, index) => [value, index]));

export const interviewRoundDateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

export function localDateInput(value = new Date()) {
  const date = new Date(value);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export function localDateTimeInput(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${localDateInput(date)}T${hours}:${minutes}`;
}

export function stageTimestamp(day) {
  // A date-only update can follow any event on the same day.
  const endOfDay = new Date(`${day}T23:59:59.999`);
  return new Date(Math.min(endOfDay.getTime(), Date.now())).toISOString();
}

export function calendarDaysBetween(from, to) {
  const localDay = (value) => {
    const date = new Date(value);
    return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  };
  return (localDay(to) - localDay(from)) / 86400000;
}

export function orderDatedStatusHistory(history) {
  const datedStages = history.filter(({ occurredAt }) => occurredAt);
  const customStageDays = new Set(datedStages.filter((stage) => stage.customStageName).map((stage) => localDateInput(stage.occurredAt)));

  return datedStages.sort((first, second) => {
    const day = localDateInput(first.occurredAt);
    const dayOrder = day.localeCompare(localDateInput(second.occurredAt));
    if (dayOrder) return dayOrder;
    // Use recorded order on days with a custom stage because it has no default position.
    if (customStageDays.has(day)) return Date.parse(first.occurredAt) - Date.parse(second.occurredAt);
    return statusOrder.get(first.status) - statusOrder.get(second.status);
  });
}
