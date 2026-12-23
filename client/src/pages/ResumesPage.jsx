import React, { useEffect, useRef, useState } from "react";
import { Download, FileText, Plus, Trash2, Upload } from "lucide-react";
import api from "../lib/api";

const MAX_RESUMES = 5;

export const ResumesPage = () => {
  const [resumes, setResumes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [label, setLabel] = useState("");
  const [file, setFile] = useState(null);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const fileInputRef = useRef(null);

  const fetchResumes = async () => {
    try {
      const { data } = await api.get("/resumes");
      setResumes(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.response?.data?.error || "Could not load your resume library.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchResumes();
  }, []);

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!file) {
      setError("Choose a PDF or DOCX file to upload.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError("Resume files must be 10 MB or smaller.");
      return;
    }

    setSaving(true);
    setError("");
    setMessage("");
    const formData = new FormData();
    formData.append("resume", file);
    formData.append("label", label.trim());

    try {
      const { data } = await api.post("/resumes/upload", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setResumes((current) => [{ ...data, _count: { applications: 0 } }, ...current]);
      setLabel("");
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      setMessage("Resume added to your library.");
    } catch (err) {
      setError(err.response?.data?.error || "Resume upload failed. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const handleDownload = async (resume) => {
    setError("");
    try {
      const { data } = await api.get(`/resumes/${resume.id}/download`);
      window.open(data.url, "_blank", "noopener,noreferrer");
    } catch (err) {
      setError(err.response?.data?.error || "Could not download this resume.");
    }
  };

  const handleDelete = async (resume) => {
    const attachedCount = resume._count?.applications || 0;
    const warning = attachedCount
      ? `This resume is attached to ${attachedCount} application${attachedCount === 1 ? "" : "s"}. Deleting it will remove those attachments. Continue?`
      : "Delete this resume from your library?";
    if (!window.confirm(warning)) return;

    setDeletingId(resume.id);
    setError("");
    setMessage("");
    try {
      await api.delete(`/resumes/${resume.id}`);
      setResumes((current) => current.filter((item) => item.id !== resume.id));
      setMessage("Resume deleted.");
    } catch (err) {
      setError(err.response?.data?.error || "Could not delete this resume.");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div style={{ padding: "2rem 1.5rem", maxWidth: 900, margin: "0 auto" }}>
      <div style={{ marginBottom: "1.5rem" }}>
        <div className="tape-label" style={{ marginBottom: "0.5rem" }}>resume versions</div>
        <h1 style={{ fontSize: "2rem", margin: 0 }}>Resume Library</h1>
        <p style={{ fontSize: "0.85rem", color: "var(--grey)", marginTop: "0.4rem" }}>
          Keep up to {MAX_RESUMES} tailored resumes and choose the right one for each application.
        </p>
      </div>

      {(error || message) && (
        <div
          role={error ? "alert" : "status"}
          style={{
            padding: "0.7rem 0.9rem",
            marginBottom: "1rem",
            border: `1px solid ${error ? "rgba(178,58,47,0.3)" : "rgba(45,106,79,0.3)"}`,
            color: error ? "var(--string)" : "var(--stamp-green)",
            background: error ? "rgba(178,58,47,0.06)" : "rgba(45,106,79,0.06)",
          }}
        >
          {error || message}
        </div>
      )}

      <section className="cork-card-flat" style={{ marginBottom: "1.5rem" }}>
        <h2 style={{ fontSize: "1.15rem", margin: "0 0 1rem" }}>Add a resume</h2>
        {resumes.length >= MAX_RESUMES ? (
          <p style={{ color: "var(--grey)", margin: 0 }}>
            Your library is full. Delete a resume before adding another.
          </p>
        ) : (
          <form onSubmit={handleUpload} style={{ display: "grid", gap: "0.85rem" }}>
            <label style={{ fontSize: "0.78rem", fontWeight: 600, color: "var(--grey)" }}>
              Resume name
              <input
                required
                maxLength={80}
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="e.g. Frontend Engineer - May 2026"
                className="cork-input no-icon"
                style={{ display: "block", marginTop: "0.3rem" }}
              />
            </label>
            <label style={{ fontSize: "0.78rem", fontWeight: 600, color: "var(--grey)" }}>
              PDF or DOCX (max 10 MB)
              <input
                ref={fileInputRef}
                required
                type="file"
                accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
                style={{ display: "block", width: "100%", marginTop: "0.35rem" }}
              />
            </label>
            <div>
              <button type="submit" disabled={saving || loading} className="btn-cork" style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem" }}>
                {saving ? <Upload size={15} /> : <Plus size={15} />}
                {loading ? "Checking library…" : saving ? "Uploading…" : "Add to Library"}
              </button>
            </div>
          </form>
        )}
      </section>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: "0.75rem" }}>
        <h2 style={{ fontSize: "1.2rem", margin: 0 }}>Saved resumes</h2>
        <span style={{ fontSize: "0.78rem", color: "var(--grey)" }}>{resumes.length} / {MAX_RESUMES}</span>
      </div>

      {loading ? (
        <div style={{ display: "flex", justifyContent: "center", padding: "3rem" }}><div className="cork-spinner" /></div>
      ) : resumes.length === 0 && !error ? (
        <div className="cork-card-flat" style={{ textAlign: "center", color: "var(--grey)" }}>
          <FileText size={30} style={{ margin: "0 auto 0.5rem" }} />
          <p style={{ margin: 0 }}>No resumes yet. Add one above to attach it to applications.</p>
        </div>
      ) : error && resumes.length === 0 ? null : (
        <div style={{ display: "grid", gap: "0.75rem" }}>
          {resumes.map((resume) => (
            <article key={resume.id} className="cork-card-flat" style={{ padding: "1rem 1.1rem", display: "flex", alignItems: "center", gap: "0.8rem" }}>
              <FileText size={20} style={{ color: "var(--stamp-blue)", flexShrink: 0 }} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <h3 style={{ fontSize: "1rem", margin: 0, overflowWrap: "anywhere" }}>{resume.label}</h3>
                <p style={{ fontSize: "0.75rem", color: "var(--grey)", margin: "0.2rem 0 0" }}>
                  {resume.mimeType?.includes("pdf") ? "PDF" : "DOCX"}
                  {" · Added "}
                  {new Date(resume.createdAt).toLocaleDateString()}
                  {" · "}
                  {resume._count?.applications || 0} attached application{resume._count?.applications === 1 ? "" : "s"}
                </p>
              </div>
              <button type="button" onClick={() => handleDownload(resume)} className="btn-cork-outline" title="Download resume" aria-label={`Download ${resume.label}`} style={{ padding: "0.45rem" }}>
                <Download size={15} />
              </button>
              <button type="button" onClick={() => handleDelete(resume)} disabled={deletingId === resume.id} className="btn-icon btn-icon-danger" title="Delete resume" aria-label={`Delete ${resume.label}`} style={{ padding: "0.45rem" }}>
                <Trash2 size={15} />
              </button>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
