import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocation, useSearchParams } from "react-router-dom";
import { Building2, Clock3, Download, ExternalLink, FileText, MessagesSquare, X } from "lucide-react";
import api from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { applicationStatusLabels, interviewRoundDateFormat } from "../lib/applicationDates";
import { getInterviewEvents, isOpenApplication, useFollowUps } from "../lib/workspaceAgenda";
import { FollowUpActions } from "./FollowUpActions";
import { InterviewRoundFlow } from "./InterviewRoundFlow";
import { LinkedInContactSuggestions } from "./LinkedInContactSuggestions";

const workspaceRoutes = new Set(["/", "/applications", "/today", "/calendar"]);

function JobNotes({ application, round, focus = false }) {
  const initialNotes = (round ? round.notes : application.notes) ?? "";
  const [notes, setNotes] = useState(initialNotes);
  const field = useRef(null);
  const queryClient = useQueryClient();
  const save = useMutation({
    mutationFn: () => api.patch(round ? `/stages/${round.id}` : `/applications/${application.id}`, { notes }),
    onSuccess: () => Promise.all([
      queryClient.invalidateQueries({ queryKey: ["applications"] }),
      queryClient.invalidateQueries({ queryKey: ["application-history", application.id] }),
    ]),
  });

  useEffect(() => {
    if (focus) field.current?.focus();
  }, [focus]);

  return (
    <form className="job-drawer-notes" onSubmit={(event) => { event.preventDefault(); if (notes !== initialNotes) save.mutate(); }}>
      <label>
        <span>{round ? `Prep notes · ${round.stageName}` : "Application notes"}</span>
        <textarea ref={field} className="cork-input no-icon" rows={4} value={notes} onChange={(event) => setNotes(event.target.value)} />
      </label>
      <button type="submit" className="desk-button" disabled={save.isPending || notes === initialNotes}>
        {save.isPending ? "Saving…" : "Save notes"}
      </button>
      {save.isError && <p className="desk-error" role="alert">Couldn’t save the notes. Try again.</p>}
    </form>
  );
}

function JobDrawer({ id, userId, roundId, prep, onClose, onPrep }) {
  const dialog = useRef(null);
  const closeAnimation = useRef(null);
  const job = useQuery({
    queryKey: ["application-history", id],
    queryFn: async () => (await api.get(`/applications/${id}`)).data,
    refetchOnMount: "always",
  });
  const followUps = useFollowUps();
  const download = useMutation({
    mutationFn: (resumeId) => api.get(`/resumes/${resumeId}/download`),
    onSuccess: ({ data }) => window.open(data.url, "_blank", "noopener,noreferrer"),
  });

  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => {
      closeAnimation.current?.cancel();
      closeAnimation.current = null;
      element.close();
    };
  }, []);

  function requestClose() {
    if (closeAnimation.current) return;
    const element = dialog.current;
    if (!element.animate || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      onClose();
      return;
    }
    const animation = element.animate({ transform: "translateX(2.5rem)", opacity: 0 }, {
      duration: 150, easing: "ease-in", fill: "forwards",
    });
    closeAnimation.current = animation;
    animation.finished.then(onClose, () => {});
  }

  const application = job.data;
  const rounds = application?.stages ?? [];
  const prepRound = prep ? rounds.find((round) => round.id === roundId) : null;
  const currentRound = rounds.find((round) => round.id === application?.currentInterviewStageId && round.passed == null)
    ?? rounds.find((round) => round.passed == null);
  const openFollowUps = (followUps.data ?? []).filter((reminder) => reminder.applicationId === id && !reminder.completedAt);
  const reminder = openFollowUps[0];
  const nextInterview = application && getInterviewEvents([application]).find((event) => event.outcome == null && event.date >= Date.now());
  const reminderIsNext = reminder && (!nextInterview || new Date(reminder.sendAt) <= nextInterview.date);

  return (
    <dialog
      ref={dialog}
      className="job-drawer"
      aria-labelledby="job-drawer-title"
      onCancel={(event) => { event.preventDefault(); requestClose(); }}
      onClick={(event) => { if (event.target === event.currentTarget) requestClose(); }}
    >
      <div className="job-drawer-body">
        <header className="job-drawer-header">
          <span className="job-drawer-company-icon" aria-hidden="true"><Building2 size={24} /></span>
          <div className="job-drawer-heading">
            <h2 id="job-drawer-title">{application?.company ?? "Job details"}</h2>
            {application && <p>{application.role}</p>}
            {application && (
              <div className="job-drawer-meta">
                <span data-status={application.status}>{applicationStatusLabels[application.status] ?? application.status}</span>
                {application.customStageName && <span className="job-drawer-custom">{application.customStageName}</span>}
                {application.source && <span>{application.source}</span>}
              </div>
            )}
          </div>
          <button type="button" className="btn-icon" aria-label="Close job details" onClick={requestClose}><X size={23} /></button>
        </header>
        {job.isPending ? <p role="status">Loading job…</p> : job.isError || !application ? (
          <p role="alert">Couldn’t open this application. <button type="button" className="btn-string" onClick={() => job.refetch()}>Try again</button></p>
        ) : (
          <>
            {isOpenApplication(application) && (
              <section className="job-drawer-next" aria-label="Next action">
                <h3><Clock3 size={17} aria-hidden="true" /> Next action</h3>
                {followUps.isPending && !nextInterview ? <p>Loading follow-ups…</p> : followUps.isError && !nextInterview ? (
                  <p role="alert">Couldn’t load follow-ups. <button type="button" className="btn-string" onClick={() => followUps.refetch()}>Try again</button></p>
                ) : reminderIsNext ? (
                  <>
                    <p><strong>Follow up</strong> · <time dateTime={reminder.sendAt}>{interviewRoundDateFormat.format(new Date(reminder.sendAt))}</time></p>
                    <FollowUpActions reminder={reminder} />
                  </>
                ) : nextInterview ? (
                  <>
                    <p><strong>{nextInterview.title}</strong> · <time dateTime={nextInterview.date.toISOString()}>{interviewRoundDateFormat.format(nextInterview.date)}</time></p>
                    <button type="button" className="desk-button" onClick={() => onPrep(nextInterview.roundId)}>Prep notes</button>
                  </>
                ) : <FollowUpActions applicationId={id} />}
              </section>
            )}

            {prepRound && <JobNotes key={`round-${prepRound.id}`} application={application} round={prepRound} focus />}

            <section className="job-drawer-section" aria-label="Interview rounds">
              <h3><MessagesSquare size={17} aria-hidden="true" /> Interview rounds</h3>
              {rounds.length ? (
                <InterviewRoundFlow
                  rounds={rounds}
                  currentRoundId={currentRound?.id}
                  renderActions={(round) => <button type="button" className="desk-button" onClick={() => onPrep(round.id)}>Prep notes</button>}
                />
              ) : <p>No interview rounds recorded.</p>}
            </section>

            {(!reminderIsNext ? openFollowUps : openFollowUps.slice(1)).length > 0 && (
              <section className="job-drawer-section" aria-label="Other scheduled follow-ups">
                <h3>Scheduled follow-ups</h3>
                {(!reminderIsNext ? openFollowUps : openFollowUps.slice(1)).map((item) => (
                  <div className="job-drawer-follow-up" key={item.id}>
                    <time dateTime={item.sendAt}>{interviewRoundDateFormat.format(new Date(item.sendAt))}</time>
                    <FollowUpActions reminder={item} />
                  </div>
                ))}
              </section>
            )}

            <section className="job-drawer-section" aria-label="Application materials">
              <h3><FileText size={17} aria-hidden="true" /> Application materials</h3>
              <div className="desk-actions">
                {application.resume ? (
                  <button type="button" className="desk-button" onClick={() => download.mutate(application.resume.id)} disabled={download.isPending}>
                    <Download size={15} /> {application.resume.label}
                  </button>
                ) : <span>No résumé attached.</span>}
                {/^https?:\/\//i.test(application.jdUrl ?? "") && (
                  <a className="desk-button" href={application.jdUrl} target="_blank" rel="noopener noreferrer">Job posting <ExternalLink size={14} /></a>
                )}
              </div>
              {download.isError && <p className="desk-error" role="alert">Couldn’t download the résumé.</p>}
              {application.jdText && <details><summary>Job description</summary><p className="job-drawer-description">{application.jdText}</p></details>}
            </section>

            <LinkedInContactSuggestions userId={userId} company={application.company} role={application.role} />
            <JobNotes key={`application-${id}`} application={application} focus={prep && !prepRound} />
          </>
        )}
      </div>
    </dialog>
  );
}

export function JobDrawerOutlet() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const [params, setParams] = useSearchParams();
  const id = params.get("job");
  if (!user || !id || !workspaceRoutes.has(pathname)) return null;

  function close() {
    const next = new URLSearchParams(params);
    for (const key of ["job", "round", "prep"]) next.delete(key);
    setParams(next, { replace: true, preventScrollReset: true });
  }

  function openPrep(roundId) {
    const next = new URLSearchParams(params);
    next.set("prep", "1");
    if (roundId) next.set("round", roundId);
    else next.delete("round");
    setParams(next, { replace: true, preventScrollReset: true });
  }

  return <JobDrawer key={id} id={id} userId={user.id} roundId={params.get("round")} prep={params.get("prep") === "1"} onClose={close} onPrep={openPrep} />;
}
