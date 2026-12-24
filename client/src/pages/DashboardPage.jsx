// src/pages/DashboardPage.jsx
//
// Overview of job-search metrics and recent application activity.

import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  ArrowRight, BadgeCheck, Briefcase, Calculator, Calendar, Check, Copy, Download,
  Edit3, ExternalLink, Flame, MessagesSquare, Plus, Puzzle, Share2, X,
} from "lucide-react";
import api from "../lib/api";
import { getInterviewEvents, isOpenApplication } from "../lib/workspaceAgenda";
import { interviewRoundDateFormat } from "../lib/applicationDates";
import { ApplicationModal }    from "../components/ApplicationModal";
import { JobDrawerLink } from "../components/JobDrawerLink";
import { OfferCalculatorModal } from "../components/OfferCalculatorModal";
import { OverviewPipeline } from "../components/OverviewPipeline";
import { RecentApplicationActivity } from "../components/RecentApplicationActivity";

const overviewDate = new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" });

export const DashboardPage = () => {
  const [appModalOpen, setAppModalOpen] = useState(false);
  const [calcOpen, setCalcOpen] = useState(false);

  const handleExport = async (format) => {
    try {
      const res  = await api.get(`/applications/export?format=${format}`, { responseType: "blob" });
      const url  = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement("a");
      link.href  = url;
      link.setAttribute("download", `hireiq-applications-backup.${format}`);
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (err) { console.error("Export failed:", err); }
  };

  // ── Public Profile Showcase ──────────────────────────────────────────────
  const [publicProfile, setPublicProfile] = useState(null);
  const [slugInput, setSlugInput]         = useState("");
  const [copiedLink, setCopiedLink]       = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg]       = useState("");

  const fetchPublicSettings = async () => {
    try {
      const res = await api.get("/auth/profile/public");
      setPublicProfile(res.data);
      setSlugInput(res.data.profileSlug || "");
    } catch (err) { console.error("Failed to fetch public profile settings:", err); }
  };

  const handleTogglePublic = async () => {
    if (!publicProfile) return;
    setSavingProfile(true);
    setProfileMsg("");
    try {
      const nextVal = !publicProfile.publicProfileEnabled;
      const res = await api.patch("/auth/profile/public", { publicProfileEnabled: nextVal });
      setPublicProfile(res.data);
      setProfileMsg(nextVal ? "Public showcase enabled!" : "Public showcase set to private.");
    } catch {
      setProfileMsg("Failed to update public settings.");
    } finally { setSavingProfile(false); }
  };

  const handleSaveSlug = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileMsg("");
    try {
      const res = await api.patch("/auth/profile/public", { profileSlug: slugInput || null });
      setPublicProfile(res.data);
      setProfileMsg("Profile slug saved!");
    } catch (err) {
      setProfileMsg(err.response?.data?.error || "Failed to save slug.");
    } finally { setSavingProfile(false); }
  };

  const handleCopyPublicLink = () => {
    if (!publicProfile) return;
    const identifier = publicProfile.profileSlug || publicProfile.id;
    const url = `${window.location.origin}/p/${identifier}`;
    navigator.clipboard.writeText(url);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  // ── Daily Target & Streak ────────────────────────────────────────────────
  const [goals, setGoals]           = useState({ dailyTarget: 3, applicationsToday: 0, streakDays: 0 });
  const [editingGoal, setEditingGoal] = useState(false);
  const [newTargetVal, setNewTargetVal] = useState(3);
  const [savingGoal, setSavingGoal] = useState(false);

  const fetchGoals = async () => {
    try {
      const res = await api.get("/analytics/goals");
      setGoals(res.data);
      setNewTargetVal(res.data.dailyTarget);
    } catch (err) { console.error("Failed to fetch goal stats:", err); }
  };

  const handleUpdateGoal = async (e) => {
    e.preventDefault();
    setSavingGoal(true);
    try {
      const res = await api.patch("/analytics/goals", { dailyTarget: Number(newTargetVal) });
      setGoals(res.data);
      setEditingGoal(false);
    } catch (err) { console.error("Failed to update goal:", err); }
    finally { setSavingGoal(false); }
  };

  // ── Applications ──────────────────────────────────────────────────────
  const queryClient = useQueryClient();

  const { data: applications = [], isPending: applicationsLoading, isError: applicationsError, refetch: refetchApplications } = useQuery({
    queryKey: ['applications'],
    queryFn: async () => {
      const res = await api.get("/applications");
      return Array.isArray(res.data) ? res.data : res.data?.data || [];
    },
  });

  const saveMutation = useMutation({
    mutationFn: async (formData) => (await api.post("/applications", formData)).data,
    onSuccess: () => Promise.all([
      queryClient.invalidateQueries({ queryKey: ["applications"] }),
      fetchGoals(),
    ]),
  });

  useEffect(() => {
    fetchPublicSettings();
    fetchGoals();
  }, []);

  // ── Derived values ────────────────────────────────────────────────────────
  const safeApps = Array.isArray(applications) ? applications : [];

  const counts = new Map();
  for (const { status } of safeApps) counts.set(status, (counts.get(status) ?? 0) + 1);
  const metrics = [
    { label: "Applications", value: safeApps.length, icon: Briefcase },
    { label: "In interview", value: counts.get("INTERVIEW") ?? 0, icon: MessagesSquare },
    { label: "Offers", value: counts.get("OFFER") ?? 0, icon: BadgeCheck },
    { label: "Day streak", value: goals.streakDays, icon: Flame },
  ];
  const now = new Date();
  const upcomingInterviews = getInterviewEvents(safeApps.filter(isOpenApplication))
    .filter((event) => event.outcome == null && event.date >= now).slice(0, 3);

  // ── Extension Banner State ─────────────────────────────────────────────
  const [extensionBannerDismissed, setExtensionBannerDismissed] = useState(() => {
    try { return localStorage.getItem("hireiq_ext_banner_dismissed") === "true"; } catch { return false; }
  });

  const dismissExtensionBanner = () => {
    setExtensionBannerDismissed(true);
    try { localStorage.setItem("hireiq_ext_banner_dismissed", "true"); } catch {}
  };

  const EXTENSION_URL = "/hireiq-clipper.zip";

  return (
    <div className="hireiq-showcase overview-page">
      <header className="overview-hero">
        <div className="overview-hero-intro">
          <p className="overview-hero-date"><Calendar size={16} aria-hidden="true" /> {overviewDate.format(now)}</p>
          <h1>Your <span>job search</span></h1>
          <div className="overview-hero-actions">
            <button type="button" className="showcase-button overview-add" onClick={() => setAppModalOpen(true)}>
              <Plus size={17} /> Add application
            </button>
            <Link className="showcase-button overview-today" to="/today">
              Open Today <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </div>

        {applicationsError && safeApps.length === 0 ? (
          <section className="overview-pipeline" aria-label="Active pipeline">
            <p role="alert">Couldn’t load your pipeline.</p>
            <button className="showcase-button" type="button" onClick={() => refetchApplications()}>Try again</button>
          </section>
        ) : <OverviewPipeline applications={safeApps} loading={applicationsLoading} />}
      </header>

      <dl className="overview-metrics" aria-label="Job search metrics">
        {metrics.map(({ label, value, icon: Icon }) => (
          <div key={label}>
            <span className="overview-metric-icon"><Icon size={20} aria-hidden="true" /></span>
            <div><dt>{label}</dt><dd>{value}</dd></div>
          </div>
        ))}
      </dl>

      <div className="overview-dashboard-grid">
        <RecentApplicationActivity />
        <aside className="overview-dashboard-aside" aria-label="Planning">
          <section className="desk-panel overview-side-panel" aria-labelledby="overview-goal">
            <header>
              <h2 id="overview-goal">Daily target</h2>
              {goals.applicationsToday >= goals.dailyTarget && <span className="overview-target-met"><Check size={14} aria-hidden="true" /> Goal met</span>}
            </header>
            <p className="overview-goal-value"><strong>{goals.applicationsToday}</strong> / {goals.dailyTarget} applications today</p>
            <progress className="overview-goal-track" max={goals.dailyTarget} value={Math.min(goals.applicationsToday, goals.dailyTarget)} aria-label="Daily application target" />
            {editingGoal ? (
              <form className="overview-goal-form" onSubmit={handleUpdateGoal}>
                <input aria-label="Daily application target" type="number" min={1} max={50} required
                  value={newTargetVal} onChange={(event) => setNewTargetVal(event.target.value)} className="cork-input no-icon" />
                <button type="submit" disabled={savingGoal} className="showcase-button showcase-button-primary">{savingGoal ? "Saving…" : "Save"}</button>
                <button type="button" className="showcase-button" onClick={() => setEditingGoal(false)}>Cancel</button>
              </form>
            ) : <button type="button" className="overview-inline-action" onClick={() => setEditingGoal(true)}><Edit3 size={14} aria-hidden="true" /> Edit goal</button>}
          </section>

          <section className="desk-panel overview-side-panel" aria-labelledby="overview-interviews">
            <header>
              <h2 id="overview-interviews">Upcoming interviews</h2>
              <Link to="/calendar" className="overview-inline-action">Calendar <ArrowRight size={14} aria-hidden="true" /></Link>
            </header>
            {upcomingInterviews.length ? (
              <ul className="overview-interviews">
                {upcomingInterviews.map(({ id, roundId, title, date, application }) => (
                  <li key={id}>
                    <JobDrawerLink applicationId={application.id} roundId={roundId} className="overview-interview-link">
                      <strong>{application.company}</strong><span>{title}</span>
                      <time dateTime={date.toISOString()}>{interviewRoundDateFormat.format(date)}</time>
                    </JobDrawerLink>
                  </li>
                ))}
              </ul>
            ) : <p className="overview-side-copy">No upcoming interviews scheduled.</p>}
          </section>
        </aside>
      </div>

      <section className="desk-panel overview-tools" aria-labelledby="overview-tools-title">
        <header className="desk-panel-header">
          <h2 id="overview-tools-title">Workspace tools</h2>
          <div className="showcase-actions">
            <button type="button" className="showcase-button" onClick={() => setCalcOpen(true)}><Calculator size={15} /> Compare offers</button>
            <button type="button" className="showcase-button" onClick={() => handleExport("csv")} title="Export CSV"><Download size={15} /> CSV</button>
            <button type="button" className="showcase-button" onClick={() => handleExport("json")} title="Export JSON">JSON</button>
          </div>
        </header>
        {publicProfile && (
          <div className="overview-tool-row">
            <div className="overview-tool-title"><Share2 size={18} aria-hidden="true" /><h3>Shareable public showcase</h3></div>
            <button type="button" className="showcase-button" onClick={handleTogglePublic} disabled={savingProfile}
              aria-label="Public showcase" aria-pressed={publicProfile.publicProfileEnabled}>
              {publicProfile.publicProfileEnabled ? "Public" : "Private"}
            </button>
            <form onSubmit={handleSaveSlug} className="overview-profile-form">
              <input className="cork-input no-icon" aria-label="Public profile slug" placeholder="custom-slug"
                value={slugInput} onChange={(event) => setSlugInput(event.target.value)} />
              <button className="showcase-button" type="submit" disabled={savingProfile}>Save slug</button>
              {publicProfile.publicProfileEnabled && (
                <>
                  <button type="button" className="showcase-button" onClick={handleCopyPublicLink}>
                    {copiedLink ? <Check size={15} /> : <Copy size={15} />} {copiedLink ? "Copied" : "Copy link"}
                  </button>
                  <a className="showcase-button" href={`/p/${publicProfile.profileSlug || publicProfile.id}`} target="_blank" rel="noopener noreferrer">
                    View profile <ExternalLink size={14} />
                  </a>
                </>
              )}
            </form>
            {profileMsg && <p className="overview-side-copy" role="status">{profileMsg}</p>}
          </div>
        )}
        {!extensionBannerDismissed && (
          <div className="overview-tool-row" id="extension-banner">
            <div className="overview-tool-title"><Puzzle size={18} aria-hidden="true" /><h3>HireIQ Clipper</h3></div>
            <div className="showcase-actions">
              <a id="extension-install-btn" className="showcase-button" download href={EXTENSION_URL} title="Unzip the download and choose Load unpacked in Chrome Extensions with Developer mode on">Download extension <ExternalLink size={14} /></a>
              <button type="button" className="showcase-button overview-icon-button" onClick={dismissExtensionBanner} aria-label="Dismiss banner"><X size={16} /></button>
            </div>
            <details style={{ width: "100%" }} className="overview-side-copy">
              <summary>How to install in Chrome</summary>
              Unzip the download, open <code>chrome://extensions</code>, and turn on Developer mode. Choose <strong>Load unpacked</strong> and select the folder containing <code>manifest.json</code>. Open the clipper and choose <strong>Log In via Web App</strong>.
            </details>
          </div>
        )}
      </section>

      <ApplicationModal isOpen={appModalOpen} onClose={() => setAppModalOpen(false)} onSave={saveMutation.mutateAsync} />
      <OfferCalculatorModal isOpen={calcOpen} onClose={() => setCalcOpen(false)} />
    </div>
  );
};
