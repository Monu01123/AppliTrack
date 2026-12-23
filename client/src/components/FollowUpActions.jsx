import { useMutation, useQueryClient } from "@tanstack/react-query";
import api from "../lib/api";
import { remindersQueryKey } from "../lib/workspaceAgenda";

export function FollowUpActions({ reminder, applicationId }) {
  const queryClient = useQueryClient();
  const action = useMutation({
    mutationFn: (value) => reminder
      ? api.patch(`/reminders/${reminder.id}`, { action: value })
      : api.post("/reminders", { applicationId, daysFromNow: 1 }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: remindersQueryKey }),
  });

  return (
    <div className="desk-actions">
      {reminder ? (
        <>
          <button type="button" className="desk-button" onClick={() => action.mutate("snooze")} disabled={action.isPending}>Snooze 1 day</button>
          <button type="button" className="desk-button desk-button-primary" onClick={() => action.mutate("complete")} disabled={action.isPending}>Mark done</button>
        </>
      ) : (
        <button type="button" className="desk-button" onClick={() => action.mutate("schedule")} disabled={action.isPending || action.isSuccess}>
          {action.isSuccess ? "Follow-up scheduled" : "Remind me tomorrow"}
        </button>
      )}
      {action.isError && <p className="desk-error" role="alert">{action.error.response?.data?.error ?? "Couldn’t update the follow-up. Try again."}</p>}
    </div>
  );
}
