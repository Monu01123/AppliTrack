import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, Users } from "lucide-react";
import {
  linkedinHelp, loadLinkedInConnections, parseLinkedInConnections,
  removeLinkedInConnections, saveLinkedInConnections, suggestLinkedInContacts,
} from "../lib/linkedinConnections";

const initialLimit = 5;

export function LinkedInContactSuggestions({ userId, company, role }) {
  const [showAll, setShowAll] = useState(false);
  const queryClient = useQueryClient();
  const queryKey = ["linkedin-connections", userId];
  const connections = useQuery({
    queryKey,
    queryFn: async () => (await loadLinkedInConnections(userId)) ?? null,
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });
  const changeImport = useMutation({
    gcTime: 0,
    mutationFn: async (file) => {
      if (!file) {
        await removeLinkedInConnections(userId);
        return null;
      }

      let text;
      try {
        text = await file.text();
      } catch {
        throw new Error("Couldn’t read this file. Choose Connections.csv from your LinkedIn archive.");
      }
      const contacts = parseLinkedInConnections(text);
      try {
        await saveLinkedInConnections(userId, contacts);
      } catch {
        throw new Error("Couldn’t save your import in this browser. Check that browser storage is available.");
      }
      return contacts;
    },
    onSuccess: async (contacts) => {
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData(queryKey, contacts);
      setShowAll(false);
    },
  });

  const contacts = connections.data;
  const matches = useMemo(() => contacts ? suggestLinkedInContacts(contacts, company, role) : [], [contacts, company, role]);

  function importFile(event) {
    const file = event.currentTarget.files[0];
    event.currentTarget.value = "";
    if (file) changeImport.mutate(file);
  }

  const importControls = (
    <div className="linkedin-import">
      <p>Use <strong>Connections.csv</strong> from your LinkedIn archive. Your import stays in this browser.</p>
      <div className="desk-actions">
        <a href={linkedinHelp} target="_blank" rel="noopener noreferrer">LinkedIn export instructions <ExternalLink size={12} aria-hidden="true" /></a>
        {contacts && <button type="button" className="desk-button" onClick={() => changeImport.mutate(null)} disabled={changeImport.isPending}>Remove import</button>}
      </div>
      <label className="linkedin-file">
        {contacts ? "Replace Connections.csv" : "Import Connections.csv"}
        <input type="file" accept=".csv,text/csv" onChange={importFile} disabled={changeImport.isPending} />
      </label>
      {changeImport.isPending && <p role="status">Updating connections…</p>}
      {changeImport.isError && <p className="desk-error" role="alert">{changeImport.variables ? changeImport.error.message : "Couldn’t remove the saved import."}</p>}
    </div>
  );

  return (
    <section className="job-drawer-section linkedin-contacts" aria-label="People to contact">
      <h3><Users size={17} aria-hidden="true" /> People to contact</h3>
      {connections.isPending ? <p role="status">Loading connections…</p> : connections.isError ? (
        <p role="alert">Couldn’t load connections from this browser. <button className="desk-button" type="button" onClick={() => connections.refetch()}>Try again</button></p>
      ) : contacts ? (
        <>
          <p className="linkedin-count" role="status">
            {matches.length ? `${matches.length} ${matches.length === 1 ? "connection matches" : "connections match"} ${company}` : `No connections in this export list ${company} as their company.`}
          </p>
          {matches.length ? (
            <ul className="linkedin-matches">
              {(showAll ? matches : matches.slice(0, initialLimit)).map((contact, index) => (
                <li key={contact.profile || index}>
                  <div>
                    {contact.profile ? (
                      <a href={contact.profile} target="_blank" rel="noopener noreferrer">{contact.name} <ExternalLink size={12} aria-hidden="true" /></a>
                    ) : <strong>{contact.name}</strong>}
                    <p>{contact.title ? `${contact.title} · ${contact.company}` : contact.company}</p>
                  </div>
                  <span>{contact.reason}</span>
                </li>
              ))}
            </ul>
          ) : null}
          {matches.length > initialLimit && (
            <button type="button" className="desk-button" aria-expanded={showAll} onClick={() => setShowAll((open) => !open)}>{showAll ? "Show top five" : `Show all ${matches.length} matches`}</button>
          )}
          <details className="linkedin-manage">
            <summary>Manage import · {contacts.length.toLocaleString()} connections</summary>
            {importControls}
          </details>
        </>
      ) : importControls}
    </section>
  );
}
