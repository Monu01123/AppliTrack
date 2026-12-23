import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import api from "../lib/api";
import { InterviewRoundFlow } from "./InterviewRoundFlow";

export function InterviewStagesTimeline({ applicationId, initialStages = [], onStagesChange }) {
  const [stages, setStages] = useState(initialStages);
  const [newStageName, setNewStageName] = useState("");
  const [newInterviewer, setNewInterviewer] = useState("");
  const [newInterviewDate, setNewInterviewDate] = useState("");
  const [adding, setAdding] = useState(false);
  const [message, setMessage] = useState(null);

  function applyStageChange(update) {
    setStages(update);
    onStagesChange?.();
  }

  async function addStage() {
    if (!newStageName.trim()) return;
    setAdding(true);
    setMessage(null);
    try {
      const { data } = await api.post(`/applications/${applicationId}/stages`, {
        stageName: newStageName.trim(),
        interviewer: newInterviewer.trim() || null,
        interviewDate: newInterviewDate ? new Date(newInterviewDate).toISOString() : null,
      });
      applyStageChange((current) => data.stages ?? [...current, data]);
      setNewStageName("");
      setNewInterviewer("");
      setNewInterviewDate("");
      setMessage({ text: "Interview round added." });
    } catch (error) {
      setMessage({ error: true, text: error.response?.data?.error ?? "Couldn’t add the interview round." });
    } finally {
      setAdding(false);
    }
  }

  async function updateStage(id, field, value) {
    try {
      const { data } = await api.patch(`/stages/${id}`, { [field]: value });
      applyStageChange((current) => current.map((stage) => stage.id === id ? { ...stage, [field]: data[field] } : stage));
      setMessage({ text: field === "notes" ? "Notes saved." : "Round result saved." });
    } catch (error) {
      setMessage({ error: true, text: error.response?.data?.error ?? "Couldn’t update the interview round." });
    }
  }

  async function deleteStage(id) {
    try {
      await api.delete(`/stages/${id}`);
      applyStageChange((current) => current.filter((stage) => stage.id !== id));
      setMessage({ text: "Round deleted." });
    } catch (error) {
      setMessage({ error: true, text: error.response?.data?.error ?? "Couldn’t delete the interview round." });
    }
  }

  return (
    <section className="interview-round-editor" aria-label="Interview rounds">
      <header className="interview-round-editor-header">
        <h3>Interview rounds</h3>
        <span>{stages.length} {stages.length === 1 ? "round" : "rounds"}</span>
      </header>

      {stages.length > 0 && (
        <InterviewRoundFlow
          rounds={stages}
          renderActions={(stage) => (
            <div className="interview-round-editor-actions">
              <select
                className="cork-input no-icon"
                aria-label={`Result for ${stage.stageName}`}
                value={stage.passed === true ? "passed" : stage.passed === false ? "failed" : "pending"}
                onChange={(event) => {
                  const result = event.target.value;
                  updateStage(stage.id, "passed", result === "pending" ? null : result === "passed");
                }}
              >
                <option value="pending">Pending</option>
                <option value="passed">Passed</option>
                <option value="failed">Failed</option>
              </select>
              <button
                type="button"
                className="btn-icon btn-icon-danger"
                aria-label={`Delete ${stage.stageName}`}
                onClick={() => deleteStage(stage.id)}
              >
                <Trash2 size={14} />
              </button>
            </div>
          )}
          renderNotes={(stage) => (
            <textarea
              rows={2}
              className="cork-input no-icon interview-round-editor-notes"
              aria-label={`Notes for ${stage.stageName}`}
              placeholder="Round notes"
              defaultValue={stage.notes ?? ""}
              onBlur={(event) => {
                if (event.target.value !== (stage.notes ?? "")) updateStage(stage.id, "notes", event.target.value);
              }}
            />
          )}
        />
      )}

      <div className="interview-round-editor-entry">
        <label>
          <span className="application-date-label">Round name</span>
          <input
            type="text"
            className="cork-input no-icon"
            placeholder="e.g. System design"
            value={newStageName}
            onChange={(event) => setNewStageName(event.target.value)}
          />
        </label>
        <div className="application-history-fields">
          <label>
            <span className="application-date-label">Interviewer</span>
            <input type="text" className="cork-input no-icon" value={newInterviewer} onChange={(event) => setNewInterviewer(event.target.value)} />
          </label>
          <label>
            <span className="application-date-label">Interview date</span>
            <input type="datetime-local" className="cork-input no-icon" value={newInterviewDate} onChange={(event) => setNewInterviewDate(event.target.value)} />
          </label>
        </div>
        {stages.some((stage) => stage.passed == null) && (
          <p className="interview-round-editor-hint">Adding the next round marks earlier pending rounds as passed.</p>
        )}
        <div className="interview-round-editor-footer">
          {message && (
            <p role={message.error ? "alert" : "status"}>{message.text}</p>
          )}
          <button type="button" className="btn-cork-outline" onClick={addStage} disabled={adding || !newStageName.trim()}>
            <Plus size={14} /> {adding ? "Adding…" : "Add interview round"}
          </button>
        </div>
      </div>
    </section>
  );
}
