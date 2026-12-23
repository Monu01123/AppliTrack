import { Link } from "react-router-dom";
import { ArrowDown, ArrowRight, Bell, CalendarDays, ClipboardList, FileCheck, Pin, ScanLine, Users } from "lucide-react";
import { ProductTour } from "../components/ProductTour";
import "./landing.css";

const signUp = "/auth?mode=signup";

const features = [
  { title: "Application pipeline", description: "See jobs by hiring stage, add custom steps, and compare offers in one workspace.", icon: ClipboardList, tone: "lilac" },
  { title: "Today and follow-ups", description: "See what’s due, snooze a reminder, and find applications that need a check-in.", icon: Bell, tone: "gold" },
  { title: "Interview calendar", description: "See all your rounds by month or week, with local times, outcomes, and prep notes.", icon: CalendarDays, tone: "mint" },
  { title: "Résumés and AI match", description: "Attach the résumé you used to each job and check how it matches the job description.", icon: FileCheck, tone: "mint" },
  { title: "LinkedIn connections", description: "Import your export to find recruiters and people in related roles at the companies you’re applying to.", icon: Users, tone: "lilac" },
  { title: "Application autofill", description: "Save your profile once and use the extension to review and fill matching fields on application forms.", icon: ScanLine, tone: "gold" },
];

function LandingBrand() {
  return <a href="#top" className="public-brand" aria-label="HireIQ, top of page"><span><Pin size={17} aria-hidden="true" /></span> HireIQ</a>;
}

export function LandingPage() {
  return (
    <div id="top" className="public-home">
      <header className="public-home-header">
        <div className="public-container public-navigation">
          <LandingBrand />
          <nav aria-label="Explore HireIQ">
            <a href="#how-it-works">How it works</a>
            <a href="#features">Features</a>
          </nav>
          <div className="public-navigation-actions">
            <Link className="public-sign-in" to="/auth">Sign in</Link>
            <Link className="public-button public-button-primary" to={signUp}>Get started <ArrowRight size={16} aria-hidden="true" /></Link>
          </div>
        </div>
      </header>

      <div className="public-hero">
        <div className="public-container public-hero-layout">
          <section className="public-intro" aria-labelledby="public-home-title">
            <p className="public-eyebrow">Job application tracker</p>
            <h1 id="public-home-title">See where every <em>application stands.</em></h1>
            <p className="public-hero-description">Save jobs as you find them, plan your interviews, and see which applications are getting results.</p>
            <div className="public-actions">
              <Link className="public-button public-button-primary" to={signUp}>Create an account <ArrowRight size={17} aria-hidden="true" /></Link>
              <a className="public-button public-button-quiet" href="#how-it-works">Try the walkthrough <ArrowDown size={16} aria-hidden="true" /></a>
            </div>
          </section>
          <ProductTour />
        </div>
      </div>

      <section id="features" className="public-container public-features" aria-labelledby="public-features-title">
        <header className="public-section-heading"><h2 id="public-features-title">Explore the workspace</h2></header>
        <div className="public-feature-grid">
          {features.map(({ title, description, icon: Icon, tone }) => (
            <article key={title} className={`public-feature tone-${tone}`}>
              <span className="public-feature-icon"><Icon size={22} aria-hidden="true" /></span>
              <h3>{title}</h3><p>{description}</p>
            </article>
          ))}
        </div>
      </section>

      <footer className="public-container public-footer">
        <section className="public-cta" aria-labelledby="public-cta-title">
          <h2 id="public-cta-title">Track your next application</h2>
          <Link className="public-button public-button-primary" to={signUp}>Create an account <ArrowRight size={17} aria-hidden="true" /></Link>
        </section>
        <div className="public-footer-links"><LandingBrand /><Link className="public-sign-in" to="/auth">Sign in</Link></div>
      </footer>
    </div>
  );
}
