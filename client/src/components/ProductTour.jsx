import { useEffect, useState } from "react";
import { ArrowRight, CalendarDays, ChartNoAxesColumn, Check, ClipboardList, Link2, Pause, Play, Plus, Workflow } from "lucide-react";

const steps = [
  { id: "capture", label: "Capture", title: "Save a role", text: "Clip a job from its posting with the Chrome extension, or add it yourself.", action: "Save to pipeline", icon: Link2 },
  { id: "track", label: "Track", title: "Follow the hiring process", text: "Move the job through stages and keep custom steps like Portfolio review visible.", action: "Open interview plan", icon: Workflow },
  { id: "prepare", label: "Prepare", title: "Plan each interview round", text: "See interview times in the calendar and open prep notes for the round.", action: "See funnel insights", icon: CalendarDays },
  { id: "review", label: "Review", title: "See what’s working", text: "Compare interview rates by source and see how long jobs spend in each stage.", action: "Start the tour again", icon: ChartNoAxesColumn },
];

const stepDuration = 4400;
const sampleJob = { company: "Northstar Studio", role: "Frontend Engineer" };
const sampleStages = ["Applied", "OA received", "Interview", "Offer"];
const sampleWeek = [["Mon", 12], ["Tue", 13], ["Wed", 14], ["Thu", 15], ["Fri", 16]];
const sampleSources = [{ name: "Referral", applications: 4, interviews: 3 }, { name: "Job board", applications: 8, interviews: 2 }];

function CompanyCard({ children }) {
  return (
    <div className="tour-company">
      <span className="tour-company-mark" aria-hidden="true">N</span>
      <div className="tour-company-details"><strong>{sampleJob.company}</strong><span>{sampleJob.role}</span></div>
      {children}
    </div>
  );
}

function CaptureScene() {
  return (
    <div className="tour-scene-content">
      <div className="tour-source"><Link2 size={14} aria-hidden="true" /> Careers page</div>
      <CompanyCard><span className="tour-chip tone-lilac">Ready to save</span></CompanyCard>
      <ul className="tour-captured" aria-label="Fields from the job posting">
        {["Company and role", "Job description", "Posting link"].map((field) => (
          <li key={field}><Check size={14} aria-hidden="true" /> {field}</li>
        ))}
      </ul>
    </div>
  );
}

function TrackScene() {
  return (
    <div className="tour-scene-content">
      <ol className="tour-stages" aria-label="Example hiring stages">
        {sampleStages.map((stage) => <li key={stage} aria-current={stage === "Interview" ? "step" : undefined}>{stage}</li>)}
      </ol>
      <CompanyCard><span className="tour-chip tone-gold">Portfolio review</span></CompanyCard>
      <div className="tour-scene-note"><ClipboardList size={15} aria-hidden="true" /> Custom stage in Interview</div>
    </div>
  );
}

function PrepareScene() {
  return (
    <div className="tour-scene-content">
      <ol className="tour-week" aria-label="Example interview week">
        {sampleWeek.map(([day, date]) => <li key={day} aria-current={date === 15 ? "date" : undefined}><span>{day}</span><strong>{date}</strong></li>)}
      </ol>
      <div className="tour-interview">
        <span className="tour-interview-time"><CalendarDays size={16} aria-hidden="true" /> 10:30 AM</span>
        <div><strong>Portfolio review</strong><p>{sampleJob.company}</p></div>
        <span className="tour-chip tone-lilac">Prep notes</span>
      </div>
    </div>
  );
}

function ReviewScene() {
  return (
    <div className="tour-scene-content">
      <dl className="tour-metrics">
        <div><dt>Applications</dt><dd>12</dd></div>
        <div><dt>Interviews</dt><dd>5</dd></div>
        <div><dt>Offers</dt><dd>2</dd></div>
      </dl>
      <ul className="tour-sources" aria-label="Interviews by application source">
        {sampleSources.map(({ name, interviews, applications }) => (
          <li key={name}>
            <div><strong>{name}</strong><span>{interviews} of {applications} reached Interview</span></div>
            <progress value={interviews} max={applications} aria-label={`${name} interviews`} />
          </li>
        ))}
      </ul>
    </div>
  );
}

const scenes = [CaptureScene, TrackScene, PrepareScene, ReviewScene];

export function ProductTour() {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const step = steps[index];
  const Scene = scenes[index];
  const last = index === steps.length - 1;

  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => {
      if (last) setPlaying(false);
      else setIndex(index + 1);
    }, stepDuration);
    return () => window.clearTimeout(timer);
  }, [index, last, playing]);

  function chooseStep(next) {
    setPlaying(false);
    setIndex(next);
  }

  function togglePlay() {
    if (!playing && last) setIndex(0);
    setPlaying(!playing);
  }

  return (
    <section id="how-it-works" className="public-tour" aria-labelledby="tour-title">
      <header className="tour-header">
        <div><h2 id="tour-title">Product walkthrough</h2><span>Sample workspace</span></div>
        <button type="button" className="tour-play" onClick={togglePlay} aria-pressed={playing}>
          {playing ? <Pause size={15} aria-hidden="true" /> : <Play size={15} aria-hidden="true" />} {playing ? "Pause tour" : "Play tour"}
        </button>
      </header>

      <ol className="tour-steps" aria-label="Walkthrough steps">
        {steps.map(({ id, label, icon: Icon }, position) => (
          <li key={id}>
            <button type="button" aria-pressed={index === position} aria-controls="tour-example" onClick={() => chooseStep(position)}>
              <Icon size={16} aria-hidden="true" /><span>{label}</span>
            </button>
          </li>
        ))}
      </ol>

      <div id="tour-example" className="tour-example" aria-live={playing ? "off" : "polite"}>
        <div key={step.id} className="tour-scene" data-step={step.id}>
          <div className="tour-scene-copy"><h3>{step.title}</h3><p>{step.text}</p></div>
          <Scene />
        </div>
      </div>

      <footer className="tour-footer">
        <span>Step {index + 1} of {steps.length}</span>
        <button type="button" className="tour-next" onClick={() => chooseStep(last ? 0 : index + 1)}>
          {index === 0 ? <Plus size={15} aria-hidden="true" /> : null}{step.action} <ArrowRight size={15} aria-hidden="true" />
        </button>
      </footer>
      {playing && <div className="tour-timer" aria-hidden="true"><span key={step.id} style={{ "--tour-duration": `${stepDuration}ms` }} /></div>}
    </section>
  );
}
