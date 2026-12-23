import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import api from "../lib/api";
import { APPLICATION_STATUS_OPTIONS, applicationStatusLabels, calendarDaysBetween, localDateInput, orderDatedStatusHistory, stageTimestamp } from "../lib/applicationDates";

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

function elapsedLabel(days, reference) {
  if (days === 0) return `Same day as ${reference}`;
  return `${days} ${days === 1 ? "day" : "days"} after ${reference}`;
}

export function ApplicationStatusTimeline({ applicationId }) {
  const queryClient = useQueryClient();
  const queryKey = ["application-history", applicationId];
  const [adding, setAdding] = useState(false);
  const [status, setStatus] = useState("OA_RECEIVED");
  const [customStageName, setCustomStageName] = useState(null);
  const [day, setDay] = useState("");

  const { data: application, isPending, isError, refetch } = useQuery({
    queryKey,
    queryFn: async () => (await api.get(`/applications/${applicationId}`)).data,
  });
  const addEvent = useMutation({
    mutationFn: () => api.post(`/applications/${applicationId}/status-history`, {
      status,
      ...(customStageName !== null && { customStageName: customStageName.trim() }),
      occurredAt: stageTimestamp(day),
    }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey }),
        queryClient.invalidateQueries({ queryKey: ["applications"] }),
      ]);
      setAdding(false);
    },
  });

  function openEntry(value, name = null) {
    addEvent.reset();
    setStatus(value);
    setCustomStageName(name);
    setDay(localDateInput());
    setAdding(true);
  }

  const history = application?.statusHistory ?? [];
  const datedStages = application ? [
    { id: "applied", status: "APPLIED", occurredAt: application.appliedAt },
    ...orderDatedStatusHistory(history),
  ] : [];
  const undatedStages = history.filter((event) => !event.occurredAt);

  return (
    <section className="application-history" aria-label="Stage history">
      <div className="application-history-header">
        <h3>Stage history</h3>
        {application && !adding && (
          <button type="button" className="btn-cork-outline" onClick={() => openEntry("OA_RECEIVED")}>
            Add past stage
          </button>
        )}
      </div>
      {isPending && <p role="status">Loading stage history…</p>}
      {isError && (
        <p role="alert">Couldn’t load stage history. <button type="button" className="btn-string" onClick={() => refetch()}>Try again</button></p>
      )}
      {!!datedStages.length && (
        <ol className="application-history-list">
          {datedStages.map((event, index) => {
            const previous = datedStages[index - 1];
            const fromApplied = calendarDaysBetween(application.appliedAt, event.occurredAt);
            return (
              <li key={event.id}>
                <div className="application-history-entry">
                  <strong>{event.customStageName || (event.status === "APPLIED" && index > 0 ? "Moved to Applied" : applicationStatusLabels[event.status])}</strong>
                  <time dateTime={localDateInput(event.occurredAt)}>{dateFormat.format(new Date(event.occurredAt))}</time>
                </div>
                {previous && (
                  <p>{elapsedLabel(calendarDaysBetween(previous.occurredAt, event.occurredAt), index === 1 ? "the application" : "the previous dated stage")}{index > 1 && (
                    <> · {fromApplied} {fromApplied === 1 ? "day" : "days"} since applying</>
                  )}</p>
                )}
              </li>
            );
          })}
        </ol>
      )}
      {undatedStages.length > 0 && (
        <div className="application-history-form">
          <h4 className="application-date-label">Stages without dates</h4>
          <ul>
            {undatedStages.map((event) => (
              <li className="application-history-entry" key={event.id}>
                <strong>{event.customStageName || applicationStatusLabels[event.status]}</strong>
                {!adding && <button type="button" className="btn-string" onClick={() => openEntry(event.status, event.customStageName)}>Add date</button>}
              </li>
            ))}
          </ul>
        </div>
      )}
      {adding && (
        <form className="application-history-form" onSubmit={(event) => { event.preventDefault(); addEvent.mutate(); }}>
          <p>This adds to the timeline. Your current status stays the same.</p>
          <label className="application-stage-toggle">
            <input
              type="checkbox"
              checked={customStageName !== null}
              onChange={(event) => {
                setCustomStageName(event.target.checked ? "" : null);
                if (!event.target.checked && status === "APPLIED") setStatus("OA_RECEIVED");
              }}
            />
            Use a custom stage
          </label>
          {customStageName !== null && (
            <label>
              <span className="application-date-label">Custom stage name</span>
              <input
                type="text"
                className="cork-input no-icon"
                required
                maxLength={80}
                placeholder="e.g. Portfolio review"
                value={customStageName}
                onChange={(event) => setCustomStageName(event.target.value)}
              />
            </label>
          )}
          <div className="application-history-fields">
            <label>
              <span className="application-date-label">{customStageName === null ? "Past stage" : "Status category"}</span>
              <select className="cork-input no-icon" value={status} onChange={(event) => setStatus(event.target.value)}>
                {status === "PHONE_SCREEN" && <option value={status}>{applicationStatusLabels[status]}</option>}
                {APPLICATION_STATUS_OPTIONS.slice(customStageName === null ? 1 : 0).map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            <label>
              <span className="application-date-label">Date it happened</span>
              <input type="date" className="cork-input no-icon" required value={day} min={localDateInput(application.appliedAt)} max={localDateInput()} onChange={(event) => setDay(event.target.value)} />
            </label>
          </div>
          {addEvent.isError && <p role="alert">{addEvent.error.response?.data?.errors?.[0]?.message || addEvent.error.response?.data?.error || "Couldn’t record the stage."}</p>}
          <div className="application-history-actions">
            <button type="button" className="btn-cork-outline" onClick={() => setAdding(false)} disabled={addEvent.isPending}>Cancel</button>
            <button type="submit" className="btn-cork" disabled={addEvent.isPending || customStageName?.trim() === ""}>{addEvent.isPending ? "Recording…" : "Record stage"}</button>
          </div>
        </form>
      )}
    </section>
  );
}
