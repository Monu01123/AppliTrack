import { useState } from "react";
import { ArrowRight, Briefcase, ChevronRight } from "lucide-react";
import { Link } from "react-router-dom";
import { JobDrawerLink } from "./JobDrawerLink";

const stages = [
  { id: "APPLIED", label: "Applied", color: "var(--stamp-blue)" },
  { id: "OA_RECEIVED", label: "OA received", color: "var(--stamp-cyan)" },
  { id: "INTERVIEW", label: "Interview", color: "var(--stamp-amber)" },
  { id: "OFFER", label: "Offer", color: "var(--stamp-green)" },
];

export function OverviewPipeline({ applications, loading }) {
  const [stageId, setStageId] = useState(null);
  const pipeline = stages.map((stage) => ({ ...stage, apps: applications.filter((app) => app.status === stage.id) }));
  const activeStage = pipeline.find((stage) => stage.id === stageId)
    ?? pipeline.find((stage) => stage.id === "INTERVIEW" && stage.apps.length)
    ?? pipeline.find((stage) => stage.apps.length)
    ?? pipeline[0];
  const application = activeStage.apps[0];
  const count = pipeline.reduce((total, stage) => total + stage.apps.length, 0);

  return (
    <section className="overview-pipeline" aria-labelledby="overview-pipeline-title">
      <div className="overview-pipeline-title">
        <h2 id="overview-pipeline-title">Active pipeline <span>{count}</span></h2>
        <Link className="overview-pipeline-link" to="/analytics">Funnel stats <ArrowRight size={15} aria-hidden="true" /></Link>
      </div>
      <div className="overview-pipeline-picker" role="group" aria-label="Preview a hiring stage">
        {pipeline.map(({ id, label, color, apps }) => (
          <button key={id} type="button" style={{ "--preview-color": color }} aria-pressed={activeStage.id === id}
            aria-controls="overview-stage-preview" onClick={() => setStageId(id)}>
            <span className="overview-stage-label">{label}</span><span className="overview-stage-count">{apps.length}</span>
          </button>
        ))}
      </div>

      <div id="overview-stage-preview" className="overview-stage-stack" aria-label={`${activeStage.label} preview`}>
        <div key={activeStage.id} className="overview-stage-card" style={{ "--preview-color": activeStage.color }}>
          {loading ? <p role="status">Loading applications…</p> : application ? (
            <JobDrawerLink applicationId={application.id} className="overview-preview-job">
              <span className="overview-preview-icon"><Briefcase size={20} aria-hidden="true" /></span>
              <span className="overview-preview-title"><strong>{application.company}</strong><span>{application.role}</span></span>
              {application.customStageName && <span className="overview-activity-custom">{application.customStageName}</span>}
              <ChevronRight size={17} aria-hidden="true" />
            </JobDrawerLink>
          ) : <p role="status">No applications in {activeStage.label}.</p>}
        </div>
      </div>
      {application ? (
        <Link className="overview-pipeline-link overview-pipeline-stage-link" to={`/applications?stage=${activeStage.id}`}>
          View stage <span className="sr-only">{activeStage.label}</span><ArrowRight size={15} aria-hidden="true" />
        </Link>
      ) : <Link className="overview-pipeline-link overview-pipeline-stage-link" to="/applications">View applications <ArrowRight size={15} aria-hidden="true" /></Link>}
    </section>
  );
}
