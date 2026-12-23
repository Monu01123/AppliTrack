// src/pages/ApplicationsPage.jsx
//
// Applications pipeline with stage workspace and table views.

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import {
  Plus, Search, LayoutGrid, Table as TableIcon,
  Sparkles, Bell, Edit2, Trash2, Building2, Download, Calculator, Filter, Loader2,
  Send, ClipboardList, MessagesSquare, BadgeCheck, CircleX, Clock3, ChevronDown,
} from "lucide-react";
import api from "../lib/api";
import { ApplicationModal }    from "../components/ApplicationModal";
import { InterviewRoundSummary } from "../components/InterviewRoundSummary";
import { JobDrawerLink } from "../components/JobDrawerLink";
import { AiScoreModal }        from "../components/AiScoreModal";
import { ReminderModal }       from "../components/ReminderModal";
import { OfferCalculatorModal } from "../components/OfferCalculatorModal";

// Status order for the workspace, table, and filters.
const COLUMNS = [
  { id: "APPLIED",      label: "Applied",      stampClass: "stamp-applied",   accent: "var(--stamp-blue)",   icon: Send },
  { id: "OA_RECEIVED",  label: "OA Received",  stampClass: "stamp-oa",        accent: "var(--stamp-cyan)",   icon: ClipboardList },
  { id: "INTERVIEW",    label: "Interview",    stampClass: "stamp-interview", accent: "var(--stamp-amber)",  icon: MessagesSquare },
  { id: "OFFER",        label: "Offer",        stampClass: "stamp-offer",     accent: "var(--stamp-green)",  icon: BadgeCheck },
  { id: "REJECTED",     label: "Rejected",     stampClass: "stamp-rejected",  accent: "var(--stamp-grey)",   icon: CircleX, closed: true },
  { id: "GHOSTED",      label: "Ghosted",      stampClass: "stamp-ghosted",   accent: "var(--stamp-grey)",   icon: Clock3, closed: true },
];

const workspaceDateFormat = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" });

const applicationCount = (count) => `${count} ${count === 1 ? "application" : "applications"}`;

const getDaysSinceText = (app) => {
  const dateStr = app.appliedAt || app.createdAt;
  if (!dateStr) return null;
  const diffTime = Math.abs(new Date() - new Date(dateStr));
  const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
  if (diffDays === 0) return "Added today";
  if (diffDays === 1) return "1 day ago";
  return `${diffDays} days ago`;
};

export const ApplicationsPage = () => {
  const [search, setSearch]             = useState("");
  const [selectedTag, setSelectedTag]   = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [view, setView]                 = useState("workspace");
  const [showAllStages, setShowAllStages] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedStageId = searchParams.get("stage");

  const [appModalOpen, setAppModalOpen] = useState(false);
  const [editingApp, setEditingApp]     = useState(null);
  const [aiApp, setAiApp]               = useState(null);
  const [reminderApp, setReminderApp]   = useState(null);
  const [calcOpen, setCalcOpen]         = useState(false);
  const [downloadingResumeId, setDownloadingResumeId] = useState(null);

  const handleDownloadResume = async (app, e) => {
    if (e) e.stopPropagation();
    if (!app?.resume?.id) return;
    setDownloadingResumeId(app.resume.id);
    try {
      const res = await api.get(`/resumes/${app.resume.id}/download`);
      window.open(res.data.url, "_blank");
    } catch (err) {
      alert("Failed to download resume. Please try again.");
    } finally {
      setDownloadingResumeId(null);
    }
  };

  // ── Applications (React Query + Optimistic Mutations) ──────────────────
  const queryClient = useQueryClient();

  const { data: applications = [], isLoading: loading } = useQuery({
    queryKey: ['applications'],
    queryFn: async () => {
      const res = await api.get("/applications");
      return Array.isArray(res.data) ? res.data : res.data?.data || [];
    },
  });

  const saveMutation = useMutation({
    mutationFn: async ({ editingId, formData }) => {
      if (editingId) {
        const res = await api.patch(`/applications/${editingId}`, formData);
        return res.data;
      } else {
        const res = await api.post("/applications", formData);
        return res.data;
      }
    },
    onMutate: async ({ editingId, formData }) => {
      await queryClient.cancelQueries({ queryKey: ['applications'] });
      const previousApps = queryClient.getQueryData(['applications']);
      if (previousApps) {
        if (editingId) {
          queryClient.setQueryData(['applications'], (old = []) =>
            old.map((a) => (a.id === editingId ? { ...a, ...formData } : a))
          );
        } else {
          const tempApp = {
            id: `temp-${Date.now()}`,
            company: formData.company || "New Application",
            role: formData.role || "",
            status: formData.status || "APPLIED",
            tags: formData.tags || [],
            appliedAt: new Date().toISOString(),
            ...formData,
          };
          queryClient.setQueryData(['applications'], (old = []) => [tempApp, ...old]);
        }
      }
      return { previousApps };
    },
    onError: (err, variables, context) => {
      if (context?.previousApps) {
        queryClient.setQueryData(['applications'], context.previousApps);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['applications'] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id) => {
      await api.delete(`/applications/${id}`);
      return id;
    },
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: ['applications'] });
      const previousApps = queryClient.getQueryData(['applications']);
      if (previousApps) {
        queryClient.setQueryData(['applications'], (old = []) =>
          old.filter((a) => a.id !== id)
        );
      }
      return { previousApps };
    },
    onError: (err, id, context) => {
      if (context?.previousApps) {
        queryClient.setQueryData(['applications'], context.previousApps);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['applications'] });
    },
  });

  const handleSaveApplication = async (formData) => {
    return saveMutation.mutateAsync({ editingId: editingApp?.id, formData });
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Delete this application?")) return;
    deleteMutation.mutate(id);
  };

  const handleExport = async (format) => {
    try {
      const res = await api.get(`/applications/export?format=${format}`, { responseType: "blob" });
      const url  = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement("a");
      link.href  = url;
      link.setAttribute("download", `hireiq-applications.${format}`);
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (err) { console.error("Export failed:", err); }
  };

  const getInterviewBadge = (dateStr) => {
    if (!dateStr) return null;
    const target = new Date(dateStr);
    if (isNaN(target)) return null;
    const now  = new Date();
    const ms   = target - now;
    const hrs  = ms / 3600000;
    const days = Math.ceil(ms / 86400000);
    const isToday =
      target.getDate() === now.getDate() &&
      target.getMonth() === now.getMonth() &&
      target.getFullYear() === now.getFullYear();

    if (isToday) return { text: "Interview TODAY", style: { color: "var(--stamp-green)", borderColor: "var(--stamp-green)" } };
    if (ms < 0)  return { text: "Interview passed", style: { color: "var(--stamp-grey)", borderColor: "var(--stamp-grey)" } };
    if (hrs < 24) return { text: `~${Math.max(1,Math.round(hrs))}h`, style: { color: "var(--stamp-amber)", borderColor: "var(--stamp-amber)" } };
    return { text: `In ${days}d`, style: { color: "var(--stamp-blue)", borderColor: "var(--stamp-blue)" } };
  };

  const allTags     = Array.from(new Set(applications.flatMap((a) => a.tags || [])));
  const searchTerm = search.toLowerCase();
  const filteredApps = applications.filter((a) => {
    const matchSearch = [a.company, a.role, a.customStageName].some((value) => value?.toLowerCase().includes(searchTerm));
    const matchTag    = !selectedTag   || (a.tags && a.tags.includes(selectedTag));
    const matchStatus = !statusFilter  || a.status === statusFilter;
    return matchSearch && matchTag && matchStatus;
  });
  const showEmptyStages = view === "workspace" && showAllStages && !statusFilter;
  const visibleStages = COLUMNS
    .map((column) => ({ ...column, apps: filteredApps.filter((app) => app.status === column.id) }))
    .filter((column) => showEmptyStages || column.apps.length > 0);
  const hiringStages = visibleStages.filter((stage) => !stage.closed);
  const closedStages = visibleStages.filter((stage) => stage.closed);
  const selectedStage = hiringStages.find((stage) => stage.id === selectedStageId)
    ?? hiringStages.find((stage) => stage.apps.length > 0)
    ?? hiringStages[0];
  const closedCount = closedStages.reduce((count, stage) => count + stage.apps.length, 0);

  const toggleAllStages = () => {
    if (!showEmptyStages) setStatusFilter("");
    setShowAllStages(!showEmptyStages);
  };

  const selectStage = (stageId) => {
    const next = new URLSearchParams(searchParams);
    next.set("stage", stageId);
    setSearchParams(next, { replace: true, preventScrollReset: true });
  };

  const renderStageApplications = (stage) => {
    if (stage.apps.length === 0) {
      return <p className="application-workspace-empty">{search || selectedTag ? "No matching applications" : "No applications in this stage"}</p>;
    }

    return stage.apps.map((app) => {
      const badge = stage.id === "INTERVIEW" ? null : getInterviewBadge(app.interviewDate);
      const editApplication = () => { setEditingApp(app); setAppModalOpen(true); };
      return (
        <article key={app.id} className="application-workspace-row" aria-labelledby={`application-row-${app.id}`}>
          <header className="application-workspace-row-title">
            <span className="pipeline-company-icon" aria-hidden="true"><Building2 size={18} /></span>
            <div>
              <h4 id={`application-row-${app.id}`}><JobDrawerLink applicationId={app.id} className="desk-job-link">{app.company}</JobDrawerLink></h4>
              <p>{app.role}</p>
            </div>
          </header>
          <div className="application-workspace-row-details">
            {app.customStageName && <span className="application-workspace-custom-stage">{app.customStageName}</span>}
            {badge && <span className="application-workspace-interview" style={{ color: badge.style.color }}>{badge.text}</span>}
            {app.tags?.map((tag) => (
              <button
                key={tag}
                type="button"
                className="application-workspace-tag"
                aria-pressed={selectedTag === tag}
                onClick={() => setSelectedTag(selectedTag === tag ? "" : tag)}
              >
                #{tag}
              </button>
            ))}
            {app.notes && <p className="application-workspace-notes">{app.notes}</p>}
          </div>
          <div className="application-workspace-row-date">
            {app.appliedAt && (
              <time dateTime={app.appliedAt} title={getDaysSinceText(app)}>
                Applied {workspaceDateFormat.format(new Date(app.appliedAt))}
              </time>
            )}
          </div>
          <div className="application-workspace-actions">
            <button type="button" className="btn-icon" title="Edit application" onClick={editApplication}>
              <Edit2 size={14} />
            </button>
            <button type="button" className="btn-icon" title="AI Score & Insights" onClick={() => setAiApp(app)}>
              <Sparkles size={14} />
            </button>
            {app.resume?.id && (
              <button
                type="button"
                className="btn-icon"
                title={`Download attached resume: ${app.resume.label}`}
                onClick={(event) => handleDownloadResume(app, event)}
                disabled={downloadingResumeId === app.resume.id}
              >
                {downloadingResumeId === app.resume.id ? <Loader2 size={14} style={{ animation: "spin 1s linear infinite" }} /> : <Download size={14} />}
              </button>
            )}
            <button type="button" className="btn-icon" title="Set or View Reminder" onClick={() => setReminderApp(app)}>
              <Bell size={14} />
            </button>
            <button type="button" className="btn-icon btn-icon-danger" title="Delete application" onClick={() => handleDelete(app.id)}>
              <Trash2 size={14} />
            </button>
          </div>
          {stage.id === "INTERVIEW" && <InterviewRoundSummary application={app} onEdit={editApplication} />}
        </article>
      );
    });
  };

  return (
    <div className="hireiq-showcase applications-page">
      <header className="pipeline-header">
        <div>
          <h1>Applications</h1>
          <p>{applicationCount(applications.length)}{filteredApps.length !== applications.length && ` · ${filteredApps.length} shown`}</p>
        </div>
        <div className="showcase-actions">
          <div className="showcase-segment" aria-label="Export applications" role="group">
            <button type="button" onClick={() => handleExport("csv")} title="Export as CSV"><Download size={14} /> CSV</button>
            <button type="button" onClick={() => handleExport("json")} title="Export as JSON">JSON</button>
          </div>
          <button type="button" onClick={() => setCalcOpen(true)} className="showcase-button"><Calculator size={16} /> Compare offers</button>
          <button type="button" onClick={() => { setEditingApp(null); setAppModalOpen(true); }} className="showcase-button showcase-button-primary">
            <Plus size={18} /> Add application
          </button>
        </div>
      </header>

      <div className="pipeline-controls">
        <div className="pipeline-filter-row">
          <label className="pipeline-field">
            <Search size={17} aria-hidden="true" />
            <input type="search" aria-label="Search applications" placeholder="Search company or role…" value={search} onChange={(event) => setSearch(event.target.value)} />
          </label>
          <label className="pipeline-field">
            <Filter size={15} aria-hidden="true" />
            <select aria-label="Application status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
              <option value="">All statuses</option>
              {COLUMNS.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>
          <div className="pipeline-view-actions">
            <div className="showcase-segment" role="group" aria-label="Applications view">
              <button type="button" aria-label="Stage workspace" aria-pressed={view === "workspace"} onClick={() => setView("workspace")}><LayoutGrid size={15} /> Stages</button>
              <button type="button" aria-label="Table View" aria-pressed={view === "table"} onClick={() => setView("table")}><TableIcon size={15} /> Table</button>
            </div>
            {view === "workspace" && (
              <button type="button" className="showcase-button" aria-pressed={showEmptyStages} onClick={toggleAllStages}>
                {showEmptyStages ? "Hide empty stages" : "Show all stages"}
              </button>
            )}
          </div>
        </div>
        {allTags.length > 0 && (
          <div className="pipeline-tags" role="group" aria-label="Filter applications by tag">
            {["", ...allTags].map((tag) => (
              <button type="button" key={tag || "all"} aria-pressed={selectedTag === tag} onClick={() => setSelectedTag(tag)}>
                {tag ? `#${tag}` : "All tags"}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* ── Main Content ──────────────────────────────────────────────────── */}
      {loading ? (
        <div style={{ display: "flex", justifyContent: "center", padding: "5rem 0" }}>
          <div className="cork-spinner" />
        </div>
      ) : applications.length === 0 && !showEmptyStages ? (
        /* Empty state */
        <div className="desk-panel pipeline-empty">
          <span className="pipeline-company-icon"><Building2 size={23} aria-hidden="true" /></span>
          <h2>No applications yet</h2>
          <button
            onClick={() => { setEditingApp(null); setAppModalOpen(true); }}
            className="showcase-button showcase-button-primary"
          >
            <Plus size={14} /> Add First Application
          </button>
        </div>
      ) : filteredApps.length === 0 && !showEmptyStages ? (
        <div className="desk-panel pipeline-empty">
          <h2>No matching applications</h2>
          <button
            onClick={() => { setSearch(""); setSelectedTag(""); setStatusFilter(""); }}
            className="showcase-button"
          >
            Clear filters
          </button>
        </div>
      ) : view === "workspace" ? (
        <section className="application-workspace" aria-label="Stage workspace">
          {selectedStage && (
            <>
              <ol
                className="application-workspace-stages"
                role="list"
                aria-label="Hiring stages"
                style={{ "--workspace-hiring-stage-count": Math.max(2, hiringStages.length) }}
              >
                {hiringStages.map(({ id, label, icon: StageIcon, accent, apps }) => (
                  <li key={id} className="application-workspace-step">
                    <button
                      type="button"
                      className="application-workspace-stage"
                      style={{ "--stage-accent": accent }}
                      aria-pressed={selectedStage.id === id}
                      aria-controls="application-workspace-panel"
                      onClick={() => selectStage(id)}
                    >
                      <StageIcon size={17} aria-hidden="true" />
                      <span>{label}</span>
                      <span className="application-workspace-count">
                        {apps.length}<span className="sr-only"> {apps.length === 1 ? "application" : "applications"}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
              <section
                id="application-workspace-panel"
                className="application-workspace-panel"
                aria-labelledby="application-workspace-heading"
                style={{ "--stage-accent": selectedStage.accent }}
              >
                <header className="application-workspace-panel-header">
                  <h2 id="application-workspace-heading">{selectedStage.label}</h2>
                  <p role="status">
                    <span className="sr-only">{selectedStage.label}: </span>{applicationCount(selectedStage.apps.length)}
                  </p>
                </header>
                <div key={selectedStage.id} className="pipeline-stage-content">{renderStageApplications(selectedStage)}</div>
              </section>
            </>
          )}
          {closedStages.length > 0 && (
            <details key={statusFilter} className="application-workspace-outcomes" open={!selectedStage}>
              <summary>
                <ChevronDown size={16} aria-hidden="true" />
                Closed outcomes
                <span className="application-workspace-count">
                  {closedCount}<span className="sr-only"> {closedCount === 1 ? "application" : "applications"}</span>
                </span>
              </summary>
              <div className="application-workspace-outcome-list">
                {closedStages.map((stage) => (
                  <section
                    key={stage.id}
                    className="application-workspace-panel"
                    aria-labelledby={`application-outcome-${stage.id}`}
                    style={{ "--stage-accent": stage.accent }}
                  >
                    <header className="application-workspace-panel-header">
                      <h3 id={`application-outcome-${stage.id}`}>{stage.label}</h3>
                      <p>{applicationCount(stage.apps.length)}</p>
                    </header>
                    {renderStageApplications(stage)}
                  </section>
                ))}
              </div>
            </details>
          )}
        </section>
      ) : (
        /* ── TABLE VIEW ──────────────────────────────────────────────────── */
        <div className="desk-panel pipeline-table">
          {/* remove the pseudo pin on the table wrapper */}
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontFamily: "var(--font-ui)", fontSize: "0.85rem" }}>
              <thead>
                <tr style={{ background: "var(--wall-2)", borderBottom: "1px solid rgba(31,28,23,0.12)" }}>
                  {["Company","Role","Status","Applied","Tags","Actions"].map((h, i) => (
                    <th key={h} style={{
                      padding: "0.75rem 1rem",
                      fontFamily: "var(--font-stamp)",
                      fontSize: "0.6rem",
                      letterSpacing: "0.1em",
                      textTransform: "uppercase",
                      color: "var(--grey)",
                      fontWeight: 400,
                      textAlign: i === 5 ? "right" : "left",
                    }}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredApps.map((app, rowI) => {
                  const col   = COLUMNS.find((c) => c.id === app.status) || COLUMNS[0];
                  const badge = getInterviewBadge(app.interviewDate);
                  return (
                    <tr
                      key={app.id}
                      style={{
                        borderBottom: "1px solid rgba(31,28,23,0.07)",
                        background: rowI % 2 === 0 ? "var(--card)" : "var(--wall)",
                      }}
                    >
                      <td style={{ padding: "0.8rem 1rem" }}>
                        <div style={{ fontFamily: "var(--font-display)", fontWeight: 700, fontSize: "0.9rem", color: "var(--ink)" }}>
                          <JobDrawerLink applicationId={app.id} className="desk-job-link">{app.company}</JobDrawerLink>
                        </div>
                        {badge && (
                          <span style={{
                            fontFamily: "var(--font-stamp)", fontSize: "0.55rem", letterSpacing: "0.07em",
                            textTransform: "uppercase", border: "1px solid", borderColor: badge.style.borderColor,
                            color: badge.style.color, padding: "0 5px", borderRadius: "1px",
                            display: "inline-block", marginTop: "0.2rem",
                          }}>
                            📅 {badge.text}
                          </span>
                        )}
                      </td>
                      <td style={{ padding: "0.8rem 1rem", color: "var(--grey)", fontFamily: "var(--font-ui)" }}>
                        {app.role}
                      </td>
                      <td style={{ padding: "0.8rem 1rem" }}>
                        <span className={`stamp ${col.stampClass}${app.customStageName ? " stamp-custom-stage" : ""}`}>{app.customStageName || col.label}</span>
                      </td>
                      <td style={{ padding: "0.8rem 1rem", color: "var(--grey)", fontSize: "0.78rem" }}>
                        <div style={{ fontWeight: 500, color: "var(--ink)" }}>{app.appliedAt ? new Date(app.appliedAt).toLocaleDateString() : "—"}</div>
                        {getDaysSinceText(app) && <div style={{ fontFamily: "var(--font-stamp)", fontSize: "0.65rem", color: "var(--grey)", marginTop: "0.2rem" }}>⏱️ {getDaysSinceText(app)}</div>}
                      </td>
                      <td style={{ padding: "0.8rem 1rem" }}>
                        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.25rem" }}>
                          {(app.tags || []).map((t) => (
                            <span key={t} style={{ fontFamily: "var(--font-ui)", fontSize: "0.65rem", padding: "1px 6px", background: "var(--tape)", borderRadius: "1px", color: "var(--ink)" }}>
                              #{t}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td style={{ padding: "0.8rem 1rem" }}>
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: "0.35rem", flexWrap: "wrap" }}>
                          <button onClick={() => setAiApp(app)} className="btn-icon" style={{ color: "var(--stamp-blue)" }} title="AI Score & Insights"><Sparkles size={15} /></button>
                          {app.resume?.id && (
                            <button
                              onClick={(e) => handleDownloadResume(app, e)}
                              disabled={downloadingResumeId === app.resume.id}
                              className="btn-icon"
                              style={{ color: "var(--stamp-green)" }}
                              title={`Download attached resume: ${app.resume.label}`}
                            >
                              {downloadingResumeId === app.resume.id ? <Loader2 size={15} style={{ animation: "spin 1s linear infinite" }} /> : <Download size={15} />}
                            </button>
                          )}
                          <button onClick={() => setReminderApp(app)} className="btn-icon" style={{ color: "var(--string)" }} title="Set or View Reminder"><Bell size={15} /></button>
                          <button onClick={() => { setEditingApp(app); setAppModalOpen(true); }} className="btn-icon" title="Edit Application"><Edit2 size={15} /></button>
                          <button onClick={() => handleDelete(app.id)} className="btn-icon btn-icon-danger" title="Delete Application"><Trash2 size={15} /></button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── Modals (logic unchanged) ─────────────────────────────────────── */}
      <ApplicationModal
        isOpen={appModalOpen}
        onClose={() => setAppModalOpen(false)}
        onSave={handleSaveApplication}
        initialData={editingApp}
      />
      <AiScoreModal isOpen={!!aiApp} onClose={() => setAiApp(null)} application={aiApp} />
      <ReminderModal isOpen={!!reminderApp} onClose={() => setReminderApp(null)} application={reminderApp} />
      <OfferCalculatorModal isOpen={calcOpen} onClose={() => setCalcOpen(false)} />
    </div>
  );
};
