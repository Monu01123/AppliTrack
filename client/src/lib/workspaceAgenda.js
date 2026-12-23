import { useQuery } from "@tanstack/react-query";
import api from "./api";

export const agendaQueryKey = ["applications", "agenda"];
export const remindersQueryKey = ["reminders"];

export const agendaDateFormat = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" });
export const agendaTimeFormat = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });

export function useAgenda() {
  return useQuery({
    queryKey: agendaQueryKey,
    queryFn: async () => (await api.get("/applications/agenda")).data,
  });
}

export function useFollowUps() {
  return useQuery({
    queryKey: remindersQueryKey,
    queryFn: async () => (await api.get("/reminders")).data,
  });
}

export function addLocalDays(date, days) {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}

export function startOfLocalDay(value) {
  const date = new Date(value);
  date.setHours(0, 0, 0, 0);
  return date;
}

export function getInterviewEvents(applications) {
  return applications.flatMap((application) => {
    const events = (application.stages ?? [])
      .filter((round) => Number.isFinite(Date.parse(round.interviewDate)))
      .map((round) => ({
        id: round.id,
        roundId: round.id,
        title: round.stageName,
        date: new Date(round.interviewDate),
        outcome: round.passed,
        application,
      }));

    const legacyDate = Date.parse(application.interviewDate);
    if (Number.isFinite(legacyDate) && !events.some((event) => event.date.getTime() === legacyDate)) {
      events.push({ id: application.id, title: "Interview", date: new Date(legacyDate), outcome: null, application });
    }
    return events;
  }).sort((left, right) => left.date - right.date);
}

export const isOpenApplication = (application) => !["REJECTED", "GHOSTED"].includes(application.status);
