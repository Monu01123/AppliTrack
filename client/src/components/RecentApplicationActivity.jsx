import { useQuery } from "@tanstack/react-query";
import { ArrowRight, ChevronRight, History } from "lucide-react";
import { Link } from "react-router-dom";
import api from "../lib/api";
import { applicationStatusLabels, interviewRoundDateFormat } from "../lib/applicationDates";
import { JobDrawerLink } from "./JobDrawerLink";

const shortDate = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", year: "numeric" });

export function RecentApplicationActivity() {
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ["applications", "recent-activity"],
    queryFn: async () => (await api.get("/applications/activity")).data,
  });

  return (
    <section className="desk-panel overview-activity" aria-labelledby="overview-activity-title">
      <header className="desk-panel-header">
        <h2 id="overview-activity-title"><History aria-hidden="true" size={19} /> Recent activity</h2>
        <Link to="/applications" className="desk-button">View all applications <ArrowRight aria-hidden="true" size={15} /></Link>
      </header>

      {isPending ? <p className="desk-empty" role="status">Loading recent activity…</p> : isError && !data ? (
        <p className="desk-empty" role="alert">Couldn’t load recent activity. <button type="button" className="desk-button" onClick={() => refetch()}>Try again</button></p>
      ) : data.length === 0 ? <p className="desk-empty">No application updates yet.</p> : (
        <ol className="overview-activity-list">
          {data.map(({ id, application, type, occurredAt, status, customStageName }) => {
            const date = new Date(occurredAt);
            const stage = applicationStatusLabels[status] ?? status;
            return (
              <li key={id}>
                <JobDrawerLink applicationId={application.id} className="overview-activity-row">
                  <span className="overview-activity-job"><strong>{application.company}</strong><span>{application.role}</span></span>
                  <span className="overview-activity-change">
                    <span>{type === "stage" ? "Moved to" : "Application added"}</span>
                    <span className="overview-activity-stage" data-status={status}>{stage}</span>
                    {customStageName && <span className="overview-activity-custom">{customStageName}</span>}
                  </span>
                  <time dateTime={occurredAt} title={interviewRoundDateFormat.format(date)}>{shortDate.format(date)}</time>
                  <ChevronRight aria-hidden="true" size={17} />
                </JobDrawerLink>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
