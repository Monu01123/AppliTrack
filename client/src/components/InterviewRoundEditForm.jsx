import { useState } from "react";
import { localDateTimeInput } from "../lib/applicationDates";

export function InterviewRoundEditForm({ round, saving, disabled, error, onSave, onCancel }) {
  const [initialFields] = useState(() => ({
    stageName: round.stageName,
    interviewer: round.interviewer ?? "",
    interviewDate: localDateTimeInput(round.interviewDate),
    notes: round.notes ?? "",
  }));
  function submit(event) {
    event.preventDefault();
    if (disabled) return;

    const fields = Object.fromEntries(new FormData(event.currentTarget));
    if (!fields.stageName.trim()) return;

    const changes = {};
    if (fields.stageName !== initialFields.stageName) changes.stageName = fields.stageName.trim();
    if (fields.interviewer !== initialFields.interviewer) changes.interviewer = fields.interviewer.trim() || null;
    if (fields.interviewDate !== initialFields.interviewDate) {
      changes.interviewDate = fields.interviewDate ? new Date(fields.interviewDate).toISOString() : null;
    }
    if (fields.notes !== initialFields.notes) changes.notes = fields.notes || null;
    if (Object.keys(changes).length === 0) {
      onCancel();
      return;
    }
    onSave(changes);
  }

  return (
    <form className="application-rounds-edit" aria-label={`Edit ${round.stageName}`} onSubmit={submit}>
      <div className="application-rounds-edit-fields">
        <label>
          <span className="application-date-label">Round name</span>
          <input className="cork-input no-icon" name="stageName" required pattern={String.raw`.*\S.*`} defaultValue={initialFields.stageName} disabled={saving} />
        </label>
        <label>
          <span className="application-date-label">Interviewer</span>
          <input className="cork-input no-icon" name="interviewer" defaultValue={initialFields.interviewer} disabled={saving} />
        </label>
        <label>
          <span className="application-date-label">Interview date</span>
          <input className="cork-input no-icon" name="interviewDate" type="datetime-local" defaultValue={initialFields.interviewDate} disabled={saving} />
        </label>
      </div>
      <label>
        <span className="application-date-label">Notes</span>
        <textarea className="cork-input no-icon" name="notes" rows={2} defaultValue={initialFields.notes} disabled={saving} />
      </label>
      {error && <p className="application-rounds-error" role="alert">{error}</p>}
      <div className="application-rounds-edit-actions">
        <button type="button" className="btn-string" onClick={onCancel} disabled={saving}>Cancel</button>
        <button type="submit" className="application-rounds-select" disabled={disabled}>
          {saving ? "Saving…" : "Save round"}
        </button>
      </div>
    </form>
  );
}
