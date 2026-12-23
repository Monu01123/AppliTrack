// src/components/ApplicationModal.jsx
//
// Add / Edit Application modal — corkboard design system.
// Users can attach a resume PDF/DOCX directly in this form.

import React, { useState, useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { X, Briefcase, Building2, FileText, Loader2, Download } from "lucide-react";
import { InterviewStagesTimeline } from "./InterviewStagesTimeline";
import { ApplicationStatusTimeline } from "./ApplicationStatusTimeline";
import api from "../lib/api";
import { APPLICATION_STATUS_OPTIONS, localDateInput, localDateTimeInput, stageTimestamp } from "../lib/applicationDates";

const SUGGESTED_TAGS = ["Referral", "Cold Apply", "Dream Company", "Startup", "Remote"];

export const ApplicationModal = ({ isOpen, onClose, onSave, initialData = null }) => {
  const [company, setCompany]         = useState("");
  const [source, setSource]           = useState("");
  const [role, setRole]               = useState("");
  const [status, setStatus]           = useState("APPLIED");
  const [customStageName, setCustomStageName] = useState(null);
  const [appliedDay, setAppliedDay] = useState("");
  const [statusDay, setStatusDay] = useState("");
  const [jdText, setJdText]           = useState("");
  const [notes, setNotes]             = useState("");
  const [tags, setTags]               = useState([]);
  const [tagInput, setTagInput]       = useState("");
  const [interviewDate, setInterviewDate] = useState("");

  const [resumes, setResumes] = useState([]);
  const [resumesLoading, setResumesLoading] = useState(false);
  const [resumeLoadError, setResumeLoadError] = useState("");
  const [selectedResumeId, setSelectedResumeId] = useState("");
  const [resumeFile, setResumeFile] = useState(null);
  const [resumeLabel, setResumeLabel] = useState("");
  const [uploadingResume, setUploadingResume] = useState(false);
  const [downloadingResume, setDownloadingResume] = useState(false);

  const [submitting, setSubmitting]   = useState(false);
  const [formError, setFormError]     = useState("");
  const fileInputRef = useRef(null);
  const queryClient = useQueryClient();
  const today = localDateInput();
  const stageName = customStageName?.trim() ?? null;
  const stageChanged = status !== (initialData?.status || "APPLIED")
    || stageName !== (initialData?.customStageName ?? null);
  const selectedResume = resumes.find((resume) => resume.id === selectedResumeId)
    || (initialData?.resume?.id === selectedResumeId ? initialData.resume : null);

  const handleDownloadResume = async (e) => {
    e.stopPropagation();
    if (!selectedResume?.id) return;
    setDownloadingResume(true);
    try {
      const res = await api.get(`/resumes/${selectedResume.id}/download`);
      window.open(res.data.url, "_blank");
    } catch (err) {
      setFormError(err.response?.data?.error || "Failed to download resume. Please try again.");
    } finally {
      setDownloadingResume(false);
    }
  };

  useEffect(() => {
    setAppliedDay(initialData?.appliedAt ? localDateInput(initialData.appliedAt) : localDateInput());
    setStatusDay(localDateInput());
    setCustomStageName(initialData?.customStageName ?? null);
    setSource(initialData?.source ?? "");
    if (initialData) {
      setCompany(initialData.company || "");
      setRole(initialData.role || "");
      setStatus(initialData.status || "APPLIED");
      setJdText(initialData.jdText || "");
      setNotes(initialData.notes || "");
      setTags(initialData.tags || []);
      setInterviewDate(localDateTimeInput(initialData.interviewDate));
      setSelectedResumeId(initialData.resume?.id || "");
    } else {
      setCompany(""); setRole(""); setStatus("APPLIED");
      setJdText(""); setNotes(""); setTags([]); setInterviewDate("");
      setSelectedResumeId("");
    }
    setResumeFile(null);
    setResumeLabel("");
    setTagInput(""); setFormError("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  }, [initialData, isOpen]);

  useEffect(() => {
    if (!isOpen) return undefined;
    let active = true;
    const loadResumes = async () => {
      setResumesLoading(true);
      setResumeLoadError("");
      try {
        const { data } = await api.get("/resumes");
        if (active) setResumes(Array.isArray(data) ? data : []);
      } catch (err) {
        if (active) setResumeLoadError(err.response?.data?.error || "Could not load your resume library.");
      } finally {
        if (active) setResumesLoading(false);
      }
    };
    loadResumes();
    return () => { active = false; };
  }, [isOpen]);

  useEffect(() => {
    const handler = (e) => { if (e.key === "Escape" && isOpen) onClose(); };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleAddTag = (t) => {
    const clean = t.trim();
    if (clean && !tags.includes(clean)) setTags([...tags, clean]);
    setTagInput("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (stageName === "") {
      setFormError("Enter a custom stage name.");
      return;
    }
    setSubmitting(true);
    setFormError("");

    try {
      let resumeId = selectedResumeId || null;

      if (resumeFile) {
        setUploadingResume(true);
        const formData = new FormData();
        formData.append("resume", resumeFile);
        formData.append("label", resumeLabel.trim());
        const res = await api.post("/resumes/upload", formData, {
          headers: { "Content-Type": "multipart/form-data" },
        });
        resumeId = res.data.id;
        setResumes((current) => [res.data, ...current]);
        setSelectedResumeId(res.data.id);
        setResumeFile(null);
        if (fileInputRef.current) fileInputRef.current.value = "";
        setUploadingResume(false);
      }

      const shouldSetAppliedAt = initialData?.appliedAt
        ? appliedDay !== localDateInput(initialData.appliedAt)
        : appliedDay !== today || stageChanged;
      const appliedAt = shouldSetAppliedAt
        ? (!initialData && appliedDay === today ? stageTimestamp(appliedDay) : new Date(`${appliedDay}T00:00:00`).toISOString())
        : undefined;

      await onSave({
        company, role, source: source.trim() || null, jdText, notes, tags,
        ...((!initialData || stageChanged) && { status, customStageName: stageName }),
        ...(appliedAt && { appliedAt }),
        ...(stageChanged && { statusChangedAt: stageTimestamp(statusDay) }),
        interviewDate: interviewDate || null,
        resumeId,
      });
      if (initialData?.id) {
        queryClient.invalidateQueries({ queryKey: ["application-history", initialData.id], refetchType: "none" });
      }
      onClose();
    } catch (err) {
      setFormError(err.response?.data?.errors?.[0]?.message || err.response?.data?.error || "Failed to save. Please check your inputs.");
    } finally {
      setSubmitting(false);
      setUploadingResume(false);
    }
  };

  const Label = ({ children, extra }) => (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "0.35rem" }}>
      <label style={{ fontFamily: "var(--font-ui)", fontSize: "0.68rem", fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase", color: "var(--grey)" }}>
        {children}
      </label>
      {extra}
    </div>
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      style={{ position: "fixed", inset: 0, zIndex: 50, display: "flex", alignItems: "center", justifyContent: "center", padding: "1rem", background: "rgba(31,28,23,0.45)", backdropFilter: "blur(2px)" }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div
        style={{ background: "var(--card)", borderRadius: 3, boxShadow: "0 20px 60px rgba(0,0,0,0.18)", width: "100%", maxWidth: 520, maxHeight: "90vh", overflowY: "auto", position: "relative", padding: "1.75rem" }}
      >
        {/* Close */}
        <button onClick={onClose} className="btn-icon" style={{ position: "absolute", top: "1rem", right: "1rem" }}>
          <X size={18} />
        </button>

        {/* Header */}
        <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", marginBottom: "1.25rem" }}>
          <Briefcase size={18} style={{ color: "var(--grey)" }} />
          <h2 style={{ fontFamily: "var(--font-display)", fontSize: "1.2rem", fontWeight: 700, color: "var(--ink)", margin: 0 }}>
            {initialData ? "Edit Application" : "Track New Application"}
          </h2>
        </div>

        {/* Error */}
        {formError && (
          <div role="alert" style={{ background: "rgba(178,58,47,0.08)", border: "1px solid rgba(178,58,47,0.25)", borderRadius: 2, padding: "0.6rem 0.875rem", marginBottom: "1rem", fontFamily: "var(--font-ui)", fontSize: "0.8rem", color: "var(--string)" }}>
            {formError}
          </div>
        )}

        {initialData?.id && <ApplicationStatusTimeline key={initialData.id} applicationId={initialData.id} />}

        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          {/* Company */}
          <div>
            <Label>Company Name *</Label>
            <div style={{ position: "relative" }}>
              <Building2 size={14} style={{ position: "absolute", left: "0.75rem", top: "50%", transform: "translateY(-50%)", color: "var(--grey)", pointerEvents: "none" }} />
              <input
                type="text"
                required
                placeholder="Google, Microsoft, Stripe…"
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                className="cork-input"
              />
            </div>
          </div>

          {/* Role + Status */}
          <div className="application-history-fields">
            <div>
              <Label>Role / Title *</Label>
              <input
                type="text"
                required
                placeholder="Fullstack Engineer"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="cork-input no-icon"
              />
            </div>
            <label>
              <span className="application-date-label">{customStageName === null ? "Status" : "Board column"}</span>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="cork-input no-icon"
                style={{ appearance: "none", cursor: "pointer" }}
              >
                {APPLICATION_STATUS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </label>
          </div>

          <div className="application-custom-stage">
            <label className="application-stage-toggle">
              <input
                type="checkbox"
                checked={customStageName !== null}
                onChange={(e) => setCustomStageName(e.target.checked ? initialData?.customStageName ?? "" : null)}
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
                  onChange={(e) => setCustomStageName(e.target.value)}
                />
              </label>
            )}
          </div>

          <div className="application-history-fields">
            <label>
              <span className="application-date-label">Applied date</span>
              <input type="date" className="cork-input no-icon" required value={appliedDay} max={today} onChange={(e) => setAppliedDay(e.target.value)} />
            </label>
            {stageChanged && (
              <label>
                <span className="application-date-label">Date of stage change</span>
                <input type="date" className="cork-input no-icon" required value={statusDay} min={appliedDay} max={today} onChange={(e) => setStatusDay(e.target.value)} />
              </label>
            )}
          </div>

          <label>
            <span className="application-date-label">Application source</span>
            <input type="text" className="cork-input no-icon" maxLength={120} placeholder="e.g. Referral, LinkedIn, company careers page" value={source} onChange={(event) => setSource(event.target.value)} />
          </label>

          {/* Interview Date */}
          <div>
            <Label extra={
              interviewDate && (
                <button type="button" onClick={() => setInterviewDate("")} className="btn-string" style={{ fontSize: "0.7rem" }}>Clear</button>
              )
            }>
              Interview Date / Time (Optional)
            </Label>
            <input
              type="datetime-local"
              value={interviewDate}
              onChange={(e) => setInterviewDate(e.target.value)}
              className="cork-input no-icon"
            />
          </div>

          {/* Resume library selection */}
          <div>
            <Label extra={<a href="/resumes" target="_blank" rel="noopener noreferrer" style={{ fontSize: "0.72rem" }}>Manage library</a>}>
              <FileText size={12} style={{ display: "inline", marginRight: 4 }} />Attach a resume
            </Label>
            <select
              value={resumeFile ? "" : selectedResumeId}
              onChange={(e) => {
                setSelectedResumeId(e.target.value);
                setResumeFile(null);
                if (fileInputRef.current) fileInputRef.current.value = "";
              }}
              className="cork-input no-icon"
              disabled={resumesLoading}
              aria-label="Select a resume from your library"
            >
              <option value="">{resumesLoading ? "Loading resumes…" : "No resume attached"}</option>
              {selectedResume && !resumes.some((resume) => resume.id === selectedResume.id) && (
                <option value={selectedResume.id}>{selectedResume.label}</option>
              )}
              {resumes.map((resume) => (
                <option key={resume.id} value={resume.id}>{resume.label}</option>
              ))}
            </select>
            {selectedResume && !resumeFile && (
              <button
                type="button"
                onClick={handleDownloadResume}
                disabled={downloadingResume}
                className="btn-cork-outline"
                style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem", marginTop: "0.5rem", fontSize: "0.75rem" }}
              >
                {downloadingResume ? <Loader2 size={13} /> : <Download size={13} />}
                Download selected resume
              </button>
            )}
            {resumeLoadError && <p role="alert" style={{ color: "var(--string)", fontSize: "0.75rem", margin: "0.4rem 0 0" }}>{resumeLoadError}</p>}

            <div style={{ marginTop: "0.75rem", paddingTop: "0.75rem", borderTop: "1px dashed rgba(31,28,23,0.15)" }}>
              <label style={{ display: "block", fontSize: "0.75rem", color: "var(--grey)", marginBottom: "0.35rem" }}>
                Add a new resume to your library
              </label>
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "0.5rem" }}>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                  disabled={resumes.length >= 5}
                  onChange={(e) => {
                    const file = e.target.files?.[0] || null;
                    if (file && file.size > 10 * 1024 * 1024) {
                      e.target.value = "";
                      setResumeFile(null);
                      setFormError("Resume files must be 10 MB or smaller.");
                      return;
                    }
                    setResumeFile(file);
                    setSelectedResumeId("");
                    setResumeLabel(`${company.trim() || "Resume"} - ${role.trim() || new Date().toLocaleDateString()}`);
                    setFormError("");
                  }}
                  style={{ maxWidth: "100%", fontSize: "0.75rem" }}
                />
              </div>
              {resumeFile && (
                <input
                  required
                  maxLength={80}
                  value={resumeLabel}
                  onChange={(e) => setResumeLabel(e.target.value)}
                  placeholder="Name this resume"
                  className="cork-input no-icon"
                  style={{ marginTop: "0.5rem" }}
                  aria-label="Resume library name"
                />
              )}
              {resumes.length >= 5 && (
                <p style={{ color: "var(--grey)", fontSize: "0.72rem", margin: "0.35rem 0 0" }}>
                  Your library is full. Delete a resume from the library to add another.
                </p>
              )}
            </div>
          </div>

          {/* Job Description */}
          <div>
            <Label extra={<span style={{ fontFamily: "var(--font-hand)", fontSize: "0.72rem", color: "var(--grey)" }}>needed for AI scoring</span>}>
              Job Description (Optional)
            </Label>
            <textarea
              rows={3}
              placeholder="Paste job description requirements here…"
              value={jdText}
              onChange={(e) => setJdText(e.target.value)}
              className="cork-input no-icon"
              style={{ resize: "none" }}
            />
          </div>

          {/* Tags */}
          <div>
            <Label>Tags &amp; Labels</Label>
            <div style={{ display: "flex", gap: "0.5rem", marginBottom: "0.5rem" }}>
              <input
                type="text"
                placeholder="Type tag & press Enter…"
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); handleAddTag(tagInput); }}}
                className="cork-input no-icon"
                style={{ flex: 1, padding: "0.4rem 0.75rem", fontSize: "0.8rem" }}
              />
              <button type="button" onClick={() => handleAddTag(tagInput)} className="btn-cork-outline" style={{ fontSize: "0.75rem", padding: "0.4rem 0.75rem", flexShrink: 0 }}>
                Add
              </button>
            </div>

            {/* Suggested tags */}
            <div style={{ display: "flex", flexWrap: "wrap", gap: "0.35rem", marginBottom: "0.5rem" }}>
              {SUGGESTED_TAGS.map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => handleAddTag(st)}
                  style={{ fontFamily: "var(--font-ui)", fontSize: "0.68rem", padding: "2px 8px", background: "var(--tape)", border: "1px solid rgba(31,28,23,0.15)", borderRadius: 1, color: "var(--ink)", cursor: "pointer" }}
                >
                  + {st}
                </button>
              ))}
            </div>

            {/* Applied tags */}
            {tags.length > 0 && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.35rem" }}>
                {tags.map((t) => (
                  <span
                    key={t}
                    style={{ display: "inline-flex", alignItems: "center", gap: "0.25rem", fontFamily: "var(--font-ui)", fontSize: "0.72rem", padding: "2px 8px", background: "var(--wall-2)", border: "1px solid rgba(31,28,23,0.18)", borderRadius: 1, color: "var(--ink)" }}
                  >
                    {t}
                    <button
                      type="button"
                      onClick={() => setTags(tags.filter((x) => x !== t))}
                      style={{ background: "none", border: "none", cursor: "pointer", color: "var(--grey)", fontSize: "1rem", lineHeight: 1, padding: 0 }}
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Personal Notes */}
          <div>
            <Label>Personal Notes</Label>
            <input
              type="text"
              placeholder="Referral contact, recruiter name, target salary…"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="cork-input no-icon"
            />
          </div>

          {/* Interview Stages Timeline (edit only) */}
          {initialData?.id && (
            <InterviewStagesTimeline
              applicationId={initialData.id}
              initialStages={initialData.stages || []}
              onStagesChange={() => queryClient.invalidateQueries({ queryKey: ["applications"] })}
            />
          )}

          {/* Actions */}
          <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.6rem", paddingTop: "0.25rem", borderTop: "1px dashed rgba(31,28,23,0.12)" }}>
            <button type="button" onClick={onClose} className="btn-cork-outline">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="btn-cork" style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
              {submitting && <Loader2 size={13} style={{ animation: "spin 1s linear infinite" }} />}
              {uploadingResume ? "Uploading Resume…" : submitting ? "Saving…" : initialData ? "Update Application" : "Save Application"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
