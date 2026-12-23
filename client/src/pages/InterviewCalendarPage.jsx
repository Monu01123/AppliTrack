import { useLayoutEffect, useRef, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, FileText, Globe2 } from "lucide-react";
import { JobDrawerLink } from "../components/JobDrawerLink";
import { calendarDaysBetween, localDateInput } from "../lib/applicationDates";
import { addLocalDays, agendaDateFormat, agendaTimeFormat, getInterviewEvents, startOfLocalDay, useAgenda } from "../lib/workspaceAgenda";

const fullDateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "full" });
const weekdayFormat = new Intl.DateTimeFormat(undefined, { weekday: "short" });
const fullWeekdayFormat = new Intl.DateTimeFormat(undefined, { weekday: "long" });
const monthFormat = new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric" });
const dateRangeFormat = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" });
const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone.replaceAll("_", " ");
const dayOffsets = new Map([["ArrowLeft", -1], ["ArrowRight", 1], ["ArrowUp", -7], ["ArrowDown", 7]]);
const monthEventLimit = 2;

function startOfWeek(date) {
  return addLocalDays(date, -((date.getDay() + 6) % 7));
}

function moveMonth(date, step) {
  const month = new Date(date.getFullYear(), date.getMonth() + step, 1);
  const last = new Date(month.getFullYear(), month.getMonth() + 1, 0);
  month.setDate(Math.min(date.getDate(), last.getDate()));
  return month;
}

function getPeriod(date, view) {
  const start = view === "month" ? new Date(date.getFullYear(), date.getMonth(), 1) : startOfWeek(date);
  const end = view === "month" ? moveMonth(start, 1) : addLocalDays(start, 7);
  const gridStart = startOfWeek(start);
  const weeks = Math.ceil(calendarDaysBetween(gridStart, end) / 7);

  return {
    start,
    end,
    title: view === "month" ? monthFormat.format(start) : `${agendaDateFormat.format(start)} – ${dateRangeFormat.format(addLocalDays(end, -1))}`,
    rows: Array.from({ length: weeks }, (_, week) =>
      Array.from({ length: 7 }, (_, day) => addLocalDays(gridStart, week * 7 + day))),
  };
}

function interviewCount(count) {
  return `${count} ${count === 1 ? "interview" : "interviews"}`;
}

function outcomeLabel(outcome) {
  return outcome === true ? "Passed" : outcome === false ? "Failed" : "Scheduled";
}

function CalendarEvent({ event, showRound }) {
  const { application, roundId, date, title, outcome } = event;
  return (
    <div className="interview-calendar-event" data-outcome={outcomeLabel(outcome).toLowerCase()}>
      <JobDrawerLink applicationId={application.id} roundId={roundId} className="interview-calendar-event-link">
        <time dateTime={date.toISOString()}>{agendaTimeFormat.format(date)}</time>
        <strong>{application.company}</strong>
        <span className={showRound ? "interview-calendar-event-round" : "sr-only"}>{title}</span>
      </JobDrawerLink>
      {showRound && (
        <JobDrawerLink applicationId={application.id} roundId={roundId} prep className="interview-calendar-event-prep">
          <FileText size={13} aria-hidden="true" /><span className="sr-only">Prep notes for {application.company} {title}</span>
        </JobDrawerLink>
      )}
    </div>
  );
}

export function InterviewCalendarPage() {
  const [cursor, setCursor] = useState(() => startOfLocalDay(new Date()));
  const [view, setView] = useState("month");
  const agenda = useAgenda();
  const table = useRef(null);
  const dayHeading = useRef(null);
  const keyboardDay = useRef(null);
  const today = localDateInput();
  const selectedDay = localDateInput(cursor);
  const period = getPeriod(cursor, view);
  const events = getInterviewEvents(agenda.data ?? []);
  const eventsByDay = new Map();
  for (const event of events) {
    const day = localDateInput(event.date);
    if (!eventsByDay.has(day)) eventsByDay.set(day, []);
    eventsByDay.get(day).push(event);
  }
  const countInPeriod = events.filter(({ date }) => date >= period.start && date < period.end).length;
  const selectedEvents = eventsByDay.get(selectedDay) ?? [];

  useLayoutEffect(() => {
    if (!keyboardDay.current) return;
    table.current?.querySelector(`[data-calendar-date="${keyboardDay.current}"]`)?.focus();
    keyboardDay.current = null;
  }, [selectedDay]);

  function move(step) {
    setCursor((previous) => view === "month" ? moveMonth(previous, step) : addLocalDays(previous, step * 7));
  }

  function handleDayKey(event, date) {
    const offset = dayOffsets.get(event.key);
    if (!offset) return;
    event.preventDefault();
    const next = addLocalDays(date, offset);
    keyboardDay.current = localDateInput(next);
    setCursor(next);
  }

  return (
    <div className="desk-page desk-workbench interview-calendar-page">
      <header className="desk-header interview-calendar-header">
        <h1>Interview calendar</h1>
        <span className="interview-calendar-zone"><Globe2 size={15} aria-hidden="true" /> {timeZone}</span>
      </header>

      <div className="interview-calendar-layout">
        <section className="desk-panel interview-calendar-panel" aria-labelledby="calendar-period">
          <header className="interview-calendar-toolbar">
            <div className="interview-calendar-period">
              <h2 id="calendar-period" aria-live="polite">{period.title}</h2>
              <p>{agenda.isSuccess && interviewCount(countInPeriod)}</p>
            </div>
            <div className="interview-calendar-controls">
              <div className="interview-calendar-arrows" aria-label="Calendar navigation" role="group">
                <button type="button" className="desk-button" onClick={() => move(-1)} aria-label={`Previous ${view}`}><ChevronLeft size={17} aria-hidden="true" /></button>
                <button type="button" className="desk-button" onClick={() => setCursor(startOfLocalDay(new Date()))}>Today</button>
                <button type="button" className="desk-button" onClick={() => move(1)} aria-label={`Next ${view}`}><ChevronRight size={17} aria-hidden="true" /></button>
              </div>
              <div className="interview-calendar-views" aria-label="Calendar view" role="group">
                <button type="button" aria-pressed={view === "month"} onClick={() => setView("month")}>Month</button>
                <button type="button" aria-pressed={view === "week"} onClick={() => setView("week")}>Week</button>
              </div>
            </div>
          </header>

          {agenda.isPending ? <p className="desk-empty" role="status">Loading interviews…</p> : agenda.isError && !agenda.data ? (
            <p className="desk-empty" role="alert">Couldn’t load interviews. <button type="button" className="desk-button" onClick={() => agenda.refetch()}>Try again</button></p>
          ) : (
            <table ref={table} key={`${view}-${localDateInput(period.start)}`} className="interview-calendar-grid" data-view={view} aria-label={`${view === "month" ? "Monthly" : "Weekly"} interview schedule`}>
              <thead>
                <tr>{period.rows[0].map((day) => (
                  <th scope="col" key={localDateInput(day)} aria-label={fullWeekdayFormat.format(day)}>{weekdayFormat.format(day)}</th>
                ))}</tr>
              </thead>
              <tbody>
                {period.rows.map((week) => (
                  <tr key={localDateInput(week[0])}>
                    {week.map((day) => {
                      const key = localDateInput(day);
                      const dayEvents = eventsByDay.get(key) ?? [];
                      const visibleEvents = view === "month" ? dayEvents.slice(0, monthEventLimit) : dayEvents;
                      const hiddenCount = dayEvents.length - visibleEvents.length;
                      return (
                        <td key={key} data-outside={day < period.start || day >= period.end} data-selected={key === selectedDay}>
                          <button type="button" className="interview-calendar-date" data-calendar-date={key}
                            aria-label={`${fullDateFormat.format(day)}, ${interviewCount(dayEvents.length)}`}
                            aria-current={key === today ? "date" : undefined} aria-pressed={key === selectedDay}
                            aria-controls="calendar-day-agenda" tabIndex={key === selectedDay ? 0 : -1}
                            onClick={() => setCursor(day)} onKeyDown={(event) => handleDayKey(event, day)}>
                            <span>{day.getDate()}</span>
                            {dayEvents.length > 0 && <span className="interview-calendar-mobile-count" aria-hidden="true">{dayEvents.length}</span>}
                          </button>
                          {dayEvents.length > 0 && (
                            <div className="interview-calendar-day-events">
                              {visibleEvents.map((event) => <CalendarEvent key={event.id} event={event} showRound={view === "week"} />)}
                              {hiddenCount > 0 && (
                                <button type="button" className="interview-calendar-more" aria-controls="calendar-day-agenda"
                                  onClick={() => { setCursor(day); dayHeading.current?.focus(); }}>
                                  +{hiddenCount} more <span className="sr-only">on {fullDateFormat.format(day)}</span>
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <aside id="calendar-day-agenda" className="desk-panel interview-calendar-agenda" aria-labelledby="calendar-selected-day">
          <header className="interview-calendar-agenda-header">
            <CalendarDays size={20} aria-hidden="true" />
            <h2 id="calendar-selected-day" ref={dayHeading} tabIndex={-1} aria-live="polite">{fullDateFormat.format(cursor)}</h2>
          </header>
          {agenda.isSuccess && (selectedEvents.length ? (
            <ol className="interview-calendar-agenda-list">
              {selectedEvents.map(({ id, application, title, date, roundId, outcome }) => (
                <li key={id} data-outcome={outcomeLabel(outcome).toLowerCase()}>
                  <div className="interview-calendar-agenda-meta">
                    <time dateTime={date.toISOString()}>{agendaTimeFormat.format(date)}</time><span>{outcomeLabel(outcome)}</span>
                  </div>
                  <JobDrawerLink applicationId={application.id} roundId={roundId} className="desk-job-link">{application.company}</JobDrawerLink>
                  <p>{title}</p>
                  <JobDrawerLink applicationId={application.id} roundId={roundId} prep className="desk-button"><FileText size={14} aria-hidden="true" /> Prep notes</JobDrawerLink>
                </li>
              ))}
            </ol>
          ) : <p className="desk-empty">No interviews on this date.</p>)}
        </aside>
      </div>
    </div>
  );
}
