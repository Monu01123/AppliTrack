import { CalendarDays, ArrowRight, Bell, Clock3 } from "lucide-react";
import { Link } from "react-router-dom";
import { FollowUpActions } from "../components/FollowUpActions";
import { JobDrawerLink } from "../components/JobDrawerLink";
import { calendarDaysBetween, localDateInput } from "../lib/applicationDates";
import { addLocalDays, agendaDateFormat, agendaTimeFormat, getInterviewEvents, isOpenApplication, startOfLocalDay, useAgenda, useFollowUps } from "../lib/workspaceAgenda";

const todayFormat = new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" });

export function TodayPage() {
  const agenda = useAgenda();
  const followUps = useFollowUps();
  const now = new Date();
  const today = startOfLocalDay(now);
  const tomorrow = addLocalDays(today, 1);
  const applications = (agenda.data ?? []).filter(isOpenApplication);
  const openIds = new Set(applications.map(({ id }) => id));
  const reminders = (followUps.data ?? []).filter((reminder) => openIds.has(reminder.applicationId));
  const outstanding = reminders.filter((reminder) => !reminder.completedAt);
  const due = outstanding.filter((reminder) => new Date(reminder.sendAt) < tomorrow);
  const upcoming = getInterviewEvents(applications).filter((event) => event.outcome == null && event.date >= now);
  const thisWeek = upcoming.filter((event) => event.date < addLocalDays(today, 7));
  const scheduledJobs = new Set([...outstanding.map((reminder) => reminder.applicationId), ...upcoming.map((event) => event.application.id)]);
  const lastFollowUp = new Map();
  for (const reminder of reminders) {
    if (!reminder.completedAt) continue;
    const completedAt = Date.parse(reminder.completedAt);
    lastFollowUp.set(reminder.applicationId, Math.max(lastFollowUp.get(reminder.applicationId) ?? 0, completedAt));
  }
  const waiting = applications
    .filter(({ id }) => !scheduledJobs.has(id))
    .map((application) => ({
      application,
      days: calendarDaysBetween(Math.max(Date.parse(application.lastStageAt), lastFollowUp.get(application.id) ?? 0), now),
    }))
    .filter(({ days }) => days >= 7)
    .sort((left, right) => right.days - left.days);

  return (
    <div className="desk-page desk-workbench">
      <header className="desk-header">
        <div><p className="desk-date"><CalendarDays size={15} aria-hidden="true" /> {todayFormat.format(now)}</p><h1>Today</h1></div>
        <Link className="desk-button" to="/calendar"><CalendarDays size={16} /> Interview calendar</Link>
      </header>

      {agenda.isPending || followUps.isPending ? <p role="status">Loading your agenda…</p> : agenda.isError || followUps.isError ? (
        <p role="alert">Couldn’t load your agenda. <button type="button" className="btn-string" onClick={() => { agenda.refetch(); followUps.refetch(); }}>Try again</button></p>
      ) : (
        <div className="desk-today-grid">
          <section className="desk-panel" aria-labelledby="today-interviews">
            <header className="desk-panel-header">
              <div><h2 id="today-interviews"><CalendarDays size={18} /> Upcoming interviews</h2><p>Next 7 days</p></div>
              <span className="desk-count">{thisWeek.length}</span>
            </header>
            {thisWeek.length === 0 && <p className="desk-empty">No interviews scheduled this week.</p>}
            {thisWeek.map(({ id, roundId, title, date, application }) => (
              <article key={id} className="desk-agenda-row">
                <time className="desk-agenda-date" dateTime={date.toISOString()}>
                  <strong>{localDateInput(date) === localDateInput(today) ? "Today" : agendaDateFormat.format(date)}</strong>
                  <span>{agendaTimeFormat.format(date)}</span>
                </time>
                <div className="desk-agenda-job">
                  <JobDrawerLink applicationId={application.id} roundId={roundId}>{application.company}</JobDrawerLink>
                  <p>{title} · {application.role}</p>
                </div>
                <JobDrawerLink applicationId={application.id} roundId={roundId} prep className="desk-button">Prep notes <ArrowRight size={14} /></JobDrawerLink>
              </article>
            ))}
          </section>

          <section className="desk-panel" aria-labelledby="today-follow-ups">
            <header className="desk-panel-header">
              <div><h2 id="today-follow-ups"><Bell size={18} /> Follow-ups due</h2><p>Today and overdue</p></div>
              <span className="desk-count">{due.length}</span>
            </header>
            {due.length === 0 && <p className="desk-empty">No follow-ups due. <Link to="/reminders">See scheduled reminders</Link></p>}
            {due.map((reminder) => {
              const date = new Date(reminder.sendAt);
              return (
                <article key={reminder.id} className="desk-agenda-row">
                  <time className="desk-agenda-date" dateTime={reminder.sendAt}>
                    <strong className={date < today ? "desk-overdue" : ""}>{date < today ? "Overdue" : "Today"}</strong>
                    <span>{agendaDateFormat.format(date)}</span>
                  </time>
                  <div className="desk-agenda-job">
                    <JobDrawerLink applicationId={reminder.applicationId}>{reminder.application.company}</JobDrawerLink>
                    <p>{reminder.application.role}</p>
                  </div>
                  <FollowUpActions reminder={reminder} />
                </article>
              );
            })}
          </section>

          <section className="desk-panel desk-today-waiting" aria-labelledby="today-waiting">
            <header className="desk-panel-header">
              <div><h2 id="today-waiting"><Clock3 size={18} /> Waiting for an update</h2><p>7+ days since the last stage change or completed follow-up</p></div>
              <span className="desk-count">{waiting.length}</span>
            </header>
            {waiting.length === 0 && <p className="desk-empty">No applications need a check-in right now.</p>}
            {waiting.map(({ application, days }) => (
              <article key={application.id} className="desk-agenda-row">
                <span className="desk-agenda-date"><strong>{days} days</strong></span>
                <div className="desk-agenda-job">
                  <JobDrawerLink applicationId={application.id}>{application.company}</JobDrawerLink>
                  <p>{application.role}</p>
                </div>
                <FollowUpActions applicationId={application.id} />
              </article>
            ))}
          </section>
        </div>
      )}
    </div>
  );
}
