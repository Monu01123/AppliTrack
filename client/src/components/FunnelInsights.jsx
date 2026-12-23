import { useQuery } from "@tanstack/react-query";
import { ChartBar, Clock3 } from "lucide-react";
import api from "../lib/api";
import { applicationStatusLabels } from "../lib/applicationDates";

function durationLabel(days) {
  if (days === null) return "No dated transitions";
  if (days === 0) return "Same day";
  if (days < 1) return `${Math.max(1, Math.round(days * 24))} hr`;
  return `${new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 }).format(days)} ${days === 1 ? "day" : "days"}`;
}

export function FunnelInsights() {
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ["applications", "funnel-insights"],
    queryFn: async () => (await api.get("/analytics/insights")).data,
  });
  const maximumDays = Math.max(1, ...(data?.stageTimes.map(({ medianDays }) => medianDays ?? 0) ?? []));

  return (
    <section className="desk-insights" aria-label="Funnel insights">
      {isPending ? <p role="status">Loading funnel insights…</p> : isError ? (
        <p role="alert">Couldn’t load funnel insights. <button type="button" className="btn-string" onClick={() => refetch()}>Try again</button></p>
      ) : (
        <>
          <section className="desk-panel" aria-labelledby="stage-timing-heading">
            <header className="desk-panel-header"><div><h2 id="stage-timing-heading"><Clock3 size={18} /> Time in stage</h2><p>Median time between recorded stage changes</p></div></header>
            <ul className="desk-insight-list">
              {data.stageTimes.map(({ stage, samples, medianDays }) => (
                <li key={stage}>
                  <div><strong>{applicationStatusLabels[stage]}</strong><span>{durationLabel(medianDays)}</span></div>
                  {samples > 0 && (
                    <>
                      <div className="desk-insight-track" aria-hidden="true"><span style={{ width: `${medianDays / maximumDays * 100}%` }} /></div>
                      <small>{samples} {samples === 1 ? "dated transition" : "dated transitions"}</small>
                    </>
                  )}
                </li>
              ))}
            </ul>
          </section>

          <section className="desk-panel" aria-labelledby="source-yield-heading">
            <header className="desk-panel-header"><div><h2 id="source-yield-heading"><ChartBar size={18} /> Interviews by source</h2><p>Share of applications that reached Interview</p></div></header>
            {data.sources.length === 0 ? <p className="desk-empty">Track an application to start comparing sources.</p> : (
              <ul className="desk-insight-list">
                {data.sources.map(({ source, applications, interviews }) => {
                  const percent = interviews / applications * 100;
                  return (
                    <li key={source}>
                      <div><strong>{source}</strong><span>{Math.round(percent)}%</span></div>
                      <div className="desk-insight-track" aria-hidden="true"><span style={{ width: `${percent}%` }} /></div>
                      <small>{interviews} of {applications} {applications === 1 ? "application" : "applications"}</small>
                    </li>
                  );
                })}
              </ul>
            )}
            {data.sources.some(({ source }) => source === "Unspecified") && <p className="desk-empty">Add a source when creating or editing an application to compare channels.</p>}
          </section>
        </>
      )}
    </section>
  );
}
