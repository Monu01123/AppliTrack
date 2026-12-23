import React, { useEffect, useState } from "react";
import { Plus, Save, Trash2 } from "lucide-react";
import api from "../lib/api";

const EMPTY_EXPERIENCE = {
  jobTitle: "",
  company: "",
  location: "",
  startDate: "",
  endDate: "",
  description: "",
};

const EMPTY_EDUCATION = {
  school: "",
  degree: "",
  fieldOfStudy: "",
  location: "",
  graduationDate: "",
};

const inputStyle = { width: "100%", marginTop: "0.25rem" };
const labelStyle = { display: "block", fontSize: "0.78rem", fontWeight: 600, color: "var(--grey)" };

const TextField = ({ label, value, onChange, ...props }) => (
  <label style={labelStyle}>
    {label}
    <input
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="cork-input no-icon"
      style={inputStyle}
      {...props}
    />
  </label>
);

const TextAreaField = ({ label, value, onChange, rows = 3, ...props }) => (
  <label style={labelStyle}>
    {label}
    <textarea
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="cork-input no-icon"
      rows={rows}
      style={{ ...inputStyle, resize: "vertical" }}
      {...props}
    />
  </label>
);

export const AutofillProfilePage = () => {
  const [profile, setProfile] = useState(null);
  const [skillsText, setSkillsText] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    api.get("/autofill/profile")
      .then(({ data }) => {
        if (!active) return;
        setProfile(data);
        setSkillsText((data.skills || []).join(", "));
      })
      .catch((err) => {
        if (active) setError(err.response?.data?.error || "Could not load your autofill profile.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  const setField = (field, value) => {
    setProfile((current) => ({ ...current, [field]: value }));
  };

  const updateEntry = (field, index, key, value) => {
    setProfile((current) => ({
      ...current,
      [field]: current[field].map((entry, entryIndex) =>
        entryIndex === index ? { ...entry, [key]: value } : entry
      ),
    }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const payload = {
        fullName: profile.fullName,
        phone: profile.phone,
        location: profile.location,
        linkedInUrl: profile.linkedInUrl,
        portfolioUrl: profile.portfolioUrl,
        summary: profile.summary,
        skills: skillsText.split(/[,\n]/).map((skill) => skill.trim()).filter(Boolean),
        workAuthorization: profile.workAuthorization,
        requiresSponsorship: profile.requiresSponsorship,
        workExperience: profile.workExperience,
        education: profile.education,
      };
      const { data } = await api.put("/autofill/profile", payload);
      setProfile(data);
      setSkillsText(data.skills.join(", "));
      setMessage("Autofill profile saved.");
    } catch (err) {
      const validationError = err.response?.data?.errors?.[0]?.message;
      setError(validationError || err.response?.data?.error || "Could not save your profile.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div style={{ display: "flex", justifyContent: "center", padding: "5rem" }}><div className="cork-spinner" /></div>;
  }

  if (!profile) {
    return <div role="alert" style={{ maxWidth: 760, margin: "2rem auto", color: "var(--string)" }}>{error || "Profile unavailable."}</div>;
  }

  return (
    <div style={{ padding: "2rem 1.5rem", maxWidth: 820, margin: "0 auto" }}>
      <div style={{ marginBottom: "1.5rem" }}>
        <div className="tape-label" style={{ marginBottom: "0.5rem" }}>browser copilot</div>
        <h1 style={{ fontSize: "2rem", margin: 0 }}>Autofill Profile</h1>
        <p style={{ fontSize: "0.85rem", color: "var(--grey)", marginTop: "0.4rem" }}>
          Save details you want HireIQ to offer when filling job application forms. You review each fill in the extension; it never submits applications.
        </p>
      </div>

      {(error || message) && (
        <div role={error ? "alert" : "status"} style={{
          padding: "0.7rem 0.9rem",
          marginBottom: "1rem",
          border: `1px solid ${error ? "rgba(178,58,47,0.3)" : "rgba(45,106,79,0.3)"}`,
          color: error ? "var(--string)" : "var(--stamp-green)",
          background: error ? "rgba(178,58,47,0.06)" : "rgba(45,106,79,0.06)",
        }}>
          {error || message}
        </div>
      )}

      <form onSubmit={handleSave} style={{ display: "grid", gap: "1rem" }}>
        <section className="cork-card-flat">
          <h2 style={{ fontSize: "1.15rem", margin: "0 0 1rem" }}>Contact and links</h2>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "0.8rem" }}>
            <TextField label="Full name" maxLength={120} value={profile.fullName} onChange={(v) => setField("fullName", v)} />
            <TextField label="Account email" value={profile.email} readOnly onChange={() => {}} />
            <TextField label="Phone" type="tel" maxLength={40} value={profile.phone} onChange={(v) => setField("phone", v)} />
            <TextField label="Location" maxLength={120} placeholder="City, region, country" value={profile.location} onChange={(v) => setField("location", v)} />
            <TextField label="LinkedIn URL" type="url" maxLength={300} value={profile.linkedInUrl} onChange={(v) => setField("linkedInUrl", v)} />
            <TextField label="Portfolio / website" type="url" maxLength={300} value={profile.portfolioUrl} onChange={(v) => setField("portfolioUrl", v)} />
          </div>
        </section>

        <section className="cork-card-flat" style={{ display: "grid", gap: "0.85rem" }}>
          <h2 style={{ fontSize: "1.15rem", margin: 0 }}>Professional details</h2>
          <TextAreaField label="Professional summary" maxLength={2000} value={profile.summary} onChange={(v) => setField("summary", v)} />
          <TextAreaField label="Skills (comma-separated)" rows={2} maxLength={4000} value={skillsText} onChange={setSkillsText} placeholder="JavaScript, React, PostgreSQL" />
          <TextField label="Work authorization (optional)" maxLength={120} value={profile.workAuthorization} onChange={(v) => setField("workAuthorization", v)} placeholder="Enter your preferred answer" />
          <label style={labelStyle}>
            Will you need visa sponsorship?
            <select
              value={profile.requiresSponsorship === null ? "" : String(profile.requiresSponsorship)}
              onChange={(e) => setField("requiresSponsorship", e.target.value === "" ? null : e.target.value === "true")}
              className="cork-input no-icon"
              style={inputStyle}
            >
              <option value="">Prefer not to save an answer</option>
              <option value="false">No</option>
              <option value="true">Yes</option>
            </select>
          </label>
        </section>

        <section className="cork-card-flat" style={{ display: "grid", gap: "0.85rem" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem" }}>
            <h2 style={{ fontSize: "1.15rem", margin: 0 }}>Work experience</h2>
            {profile.workExperience.length < 10 && (
              <button type="button" className="btn-cork-outline" onClick={() => setField("workExperience", [...profile.workExperience, { ...EMPTY_EXPERIENCE }])} style={{ display: "inline-flex", alignItems: "center", gap: "0.3rem" }}>
                <Plus size={14} /> Add role
              </button>
            )}
          </div>
          {profile.workExperience.length === 0 && <p style={{ margin: 0, color: "var(--grey)", fontSize: "0.82rem" }}>Add roles you want the extension to offer for matching fields.</p>}
          {profile.workExperience.map((entry, index) => (
            <div key={index} style={{ display: "grid", gap: "0.7rem", padding: "0.8rem", border: "1px dashed rgba(31,28,23,0.18)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <strong style={{ fontSize: "0.82rem" }}>Role {index + 1}</strong>
                <button type="button" className="btn-icon btn-icon-danger" aria-label={`Remove work experience ${index + 1}`} onClick={() => setField("workExperience", profile.workExperience.filter((_, i) => i !== index))}>
                  <Trash2 size={14} />
                </button>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "0.7rem" }}>
                {[
                  ["jobTitle", "Job title"],
                  ["company", "Company"],
                  ["location", "Location"],
                  ["startDate", "Start date"],
                  ["endDate", "End date"],
                ].map(([key, label]) => (
                  <TextField key={key} label={label} maxLength={160} value={entry[key]} onChange={(v) => updateEntry("workExperience", index, key, v)} />
                ))}
              </div>
              <TextAreaField label="Description" maxLength={2000} rows={2} value={entry.description} onChange={(v) => updateEntry("workExperience", index, "description", v)} />
            </div>
          ))}
        </section>

        <section className="cork-card-flat" style={{ display: "grid", gap: "0.85rem" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem" }}>
            <h2 style={{ fontSize: "1.15rem", margin: 0 }}>Education</h2>
            {profile.education.length < 10 && (
              <button type="button" className="btn-cork-outline" onClick={() => setField("education", [...profile.education, { ...EMPTY_EDUCATION }])} style={{ display: "inline-flex", alignItems: "center", gap: "0.3rem" }}>
                <Plus size={14} /> Add education
              </button>
            )}
          </div>
          {profile.education.length === 0 && <p style={{ margin: 0, color: "var(--grey)", fontSize: "0.82rem" }}>Add education details you commonly enter in applications.</p>}
          {profile.education.map((entry, index) => (
            <div key={index} style={{ display: "grid", gap: "0.7rem", padding: "0.8rem", border: "1px dashed rgba(31,28,23,0.18)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <strong style={{ fontSize: "0.82rem" }}>Education {index + 1}</strong>
                <button type="button" className="btn-icon btn-icon-danger" aria-label={`Remove education ${index + 1}`} onClick={() => setField("education", profile.education.filter((_, i) => i !== index))}>
                  <Trash2 size={14} />
                </button>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "0.7rem" }}>
                {[
                  ["school", "School"],
                  ["degree", "Degree"],
                  ["fieldOfStudy", "Field of study"],
                  ["location", "Location"],
                  ["graduationDate", "Graduation date"],
                ].map(([key, label]) => (
                  <TextField key={key} label={label} maxLength={160} value={entry[key]} onChange={(v) => updateEntry("education", index, key, v)} />
                ))}
              </div>
            </div>
          ))}
        </section>

        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <button type="submit" className="btn-cork" disabled={saving} style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem" }}>
            <Save size={15} /> {saving ? "Saving…" : "Save Autofill Profile"}
          </button>
        </div>
      </form>
    </div>
  );
};
