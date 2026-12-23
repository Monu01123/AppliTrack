import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, Edit2 } from "lucide-react";
import api from "../lib/api";
import { interviewRoundDateFormat } from "../lib/applicationDates";
import { InterviewRoundEditForm } from "./InterviewRoundEditForm";
import { InterviewRoundFlow } from "./InterviewRoundFlow";

function getNextInterview(rounds, applicationDate) {
  const now = Date.now();
  if (rounds.length === 0 && Date.parse(applicationDate) >= now) {
    return { interviewDate: applicationDate };
  }

  let next;
  for (const round of rounds) {
    const scheduledAt = Date.parse(round.interviewDate);
    if (round.passed == null && scheduledAt >= now && (!next || scheduledAt < Date.parse(next.interviewDate))) {
      next = round;
    }
  }
  return next;
}

export function InterviewRoundSummary({ application, onEdit }) {
  const [editingRoundId, setEditingRoundId] = useState(null);
  const queryClient = useQueryClient();
  const rounds = application.stages ?? [];
  const pendingRounds = rounds.filter((round) => round.passed == null);
  const currentRound = pendingRounds.find((round) => round.id === application.currentInterviewStageId) ?? pendingRounds[0];
  const nextInterview = getNextInterview(rounds, application.interviewDate);

  const selectRound = useMutation({
    mutationFn: async (id) => (await api.put(`/stages/${id}/current`)).data,
    onSuccess: ({ id, currentInterviewStageId }) => {
      queryClient.setQueryData(["applications"], (applications) => applications?.map((app) => (
        app.id === id ? { ...app, currentInterviewStageId } : app
      )));
    },
    onSettled: () => Promise.all([
      queryClient.invalidateQueries({ queryKey: ["applications"] }),
      queryClient.invalidateQueries({ queryKey: ["application-history", application.id] }),
    ]),
  });

  const updateRound = useMutation({
    mutationFn: async ({ roundId, changes }) => (await api.patch(`/stages/${roundId}`, changes)).data,
    onSuccess: (updatedRound, { changes, fromEditor }) => {
      queryClient.setQueryData(["applications"], (applications) => applications?.map((app) => {
        if (app.id !== updatedRound.applicationId) return app;
        const completedCurrentRound = changes.passed != null && app.currentInterviewStageId === updatedRound.id;
        return {
          ...app,
          currentInterviewStageId: completedCurrentRound ? null : app.currentInterviewStageId,
          stages: app.stages?.map((round) => round.id === updatedRound.id ? updatedRound : round),
        };
      }));
      if (fromEditor) setEditingRoundId(null);
    },
    onSettled: () => Promise.all([
      queryClient.invalidateQueries({ queryKey: ["applications"] }),
      queryClient.invalidateQueries({ queryKey: ["application-history", application.id] }),
    ]),
  });
  const busy = selectRound.isPending || updateRound.isPending;
  const roundUpdateError = updateRound.isError
    ? updateRound.error.response?.data?.error ?? "Couldn’t save the round. Try again."
    : null;

  function toggleRoundEditor(id) {
    updateRound.reset();
    setEditingRoundId((previous) => previous === id ? null : id);
  }

  return (
    <details className="application-rounds">
      <summary>
        <span className="application-rounds-toggle">
          <ChevronDown size={15} aria-hidden="true" />
          {rounds.length} {rounds.length === 1 ? "round" : "rounds"}
        </span>
        <span className="application-rounds-summary-field" aria-live="polite">
          <span>Current round</span>
          <strong>{currentRound?.stageName ?? "None selected"}</strong>
        </span>
        <span className="application-rounds-summary-field">
          <span>Next scheduled</span>
          {nextInterview ? (
            <strong>
              <time dateTime={nextInterview.interviewDate}>{interviewRoundDateFormat.format(new Date(nextInterview.interviewDate))}</time>
              {nextInterview.stageName && nextInterview.id !== currentRound?.id && ` · ${nextInterview.stageName}`}
            </strong>
          ) : <strong>No upcoming date</strong>}
        </span>
      </summary>

      {rounds.length === 0 ? (
        <div className="application-rounds-empty">
          <button type="button" className="btn-string" onClick={onEdit}>Add interview rounds</button>
        </div>
      ) : (
        <InterviewRoundFlow
          rounds={rounds}
          currentRoundId={currentRound?.id}
          renderOutcome={(round, outcome) => (
            <select
              className="application-rounds-outcome application-rounds-result"
              aria-label={`Result for ${round.stageName}`}
              value={outcome}
              disabled={busy}
              onChange={(event) => {
                const result = event.target.value;
                updateRound.mutate({ roundId: round.id, changes: { passed: result === "pending" ? null : result === "passed" } });
              }}
            >
              <option value="pending">Pending</option>
              <option value="passed">Passed</option>
              <option value="failed">Failed</option>
            </select>
          )}
          renderActions={(round, isCurrent) => (
            <div className="application-rounds-actions">
              {!isCurrent && round.passed == null && (
                <button
                  type="button"
                  className="application-rounds-select"
                  aria-label={`Set ${round.stageName} as current round`}
                  disabled={busy}
                  onClick={() => selectRound.mutate(round.id)}
                >
                  {selectRound.isPending && selectRound.variables === round.id ? "Saving…" : "Set as current"}
                </button>
              )}
              <button
                type="button"
                className="application-rounds-select"
                aria-label={`Edit round ${round.stageName}`}
                aria-expanded={editingRoundId === round.id}
                disabled={busy}
                onClick={() => toggleRoundEditor(round.id)}
              >
                <Edit2 size={13} aria-hidden="true" /> Edit round
              </button>
            </div>
          )}
          renderNotes={(round) => editingRoundId === round.id ? (
            <InterviewRoundEditForm
              round={round}
              saving={updateRound.isPending && updateRound.variables.fromEditor}
              disabled={busy}
              error={updateRound.variables?.fromEditor ? roundUpdateError : null}
              onSave={(changes) => updateRound.mutate({ roundId: round.id, changes, fromEditor: true })}
              onCancel={() => toggleRoundEditor(round.id)}
            />
          ) : round.notes && (
            <p className="application-rounds-notes">{round.notes}</p>
          )}
        />
      )}
      {selectRound.isError && (
        <p className="application-rounds-error" role="alert">
          {selectRound.error.response?.data?.error ?? "Couldn’t change the current round. Try again."}
        </p>
      )}
      {roundUpdateError && !updateRound.variables?.fromEditor && (
        <p className="application-rounds-error" role="alert">{roundUpdateError}</p>
      )}
    </details>
  );
}
