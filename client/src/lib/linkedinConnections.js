const storeName = "imports";
const linkedinHelp = "https://www.linkedin.com/help/linkedin/answer/a566336/exporting-connections-from-linkedin";

export { linkedinHelp };

function readCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;

  for (let i = 0; i < text.length; i += 1) {
    const character = text[i];
    if (quoted) {
      if (character === '"' && text[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (character === '"') {
        quoted = false;
      } else {
        field += character;
      }
    } else if (character === '"' && !field) {
      quoted = true;
    } else if (character === ",") {
      row.push(field);
      field = "";
    } else if (character === "\n" || character === "\r") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
      if (character === "\r" && text[i + 1] === "\n") i += 1;
    } else {
      field += character;
    }
  }

  if (quoted) throw new Error("This CSV ends inside a quoted field. Try downloading a fresh copy from LinkedIn.");
  if (row.length || field) rows.push([...row, field]);
  return rows;
}

function profileUrl(value) {
  if (!value) return "";
  try {
    const url = new URL(value);
    if (!["https:", "http:"].includes(url.protocol) || !/^(?:[a-z]{2,3}\.|www\.)?linkedin\.com$/i.test(url.hostname)) return "";
    const profile = url.pathname.match(/^\/in\/([\p{L}\p{N}%_.-]+)\/?$/iu);
    return profile ? `https://www.linkedin.com/in/${profile[1]}/` : "";
  } catch {
    return "";
  }
}

export function parseLinkedInConnections(text) {
  const rows = readCsv(text.replace(/^\uFEFF/, ""));
  const required = ["first name", "last name", "company", "position"];
  const headerIndex = rows.findIndex((row) => required.every((column) => row.some((cell) => cell.trim().toLowerCase() === column)));
  if (headerIndex === -1) throw new Error("Choose Connections.csv from your LinkedIn archive. Unzip the archive first.");

  const fields = rows[headerIndex].map((field) => field.trim().toLowerCase());
  const [first, last, company, position, url] = [...required, "url"].map((field) => fields.indexOf(field));
  const seenProfiles = new Set();
  const contacts = [];

  for (const row of rows.slice(headerIndex + 1)) {
    const name = [row[first]?.trim(), row[last]?.trim()].filter(Boolean).join(" ");
    if (!name) continue;
    const profile = profileUrl(row[url]?.trim());
    if (profile && seenProfiles.has(profile)) continue;
    if (profile) seenProfiles.add(profile);
    contacts.push({ name, company: row[company]?.trim() ?? "", title: row[position]?.trim() ?? "", profile });
  }

  if (!contacts.length) throw new Error("This export has no named connections.");
  return contacts;
}

function words(value) {
  return value.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
}

function companyKey(name) {
  return words(name).join(" ").replace(/(?: (?:incorporated|inc|corporation|corp|limited|ltd|llc|llp|plc|pvt|private|gmbh))+$/, "");
}

const talentTitle = /\b(?:recruiter|recruiting|recruitment|talent acquisition|talent partner|people partner)\b/;
const genericRoleWords = /^(?:a|i|ii|iii|at|and|for|of|the|junior|senior|lead|staff|intern|principal|associate|manager|head|team|level|[0-9]+)$/;
const roleEquivalents = { engineering: "engineer", engineers: "engineer", developers: "developer", design: "designer", designing: "designer", management: "manager", science: "scientist" };

export function suggestLinkedInContacts(contacts, company, role) {
  const targetCompany = companyKey(company);
  if (!targetCompany) return [];
  const equivalent = (word) => Object.hasOwn(roleEquivalents, word) ? roleEquivalents[word] : word;
  const targetWords = new Set(words(role).filter((word) => !genericRoleWords.test(word)).map(equivalent));

  return contacts.filter((contact) => companyKey(contact.company) === targetCompany).map((contact) => {
    const titleWords = words(contact.title);
    const talent = talentTitle.test(titleWords.join(" "));
    const sharedWords = new Set(titleWords.map(equivalent).filter((word) => targetWords.has(word)));
    return {
      ...contact,
      reason: talent ? "Recruiting or talent" : sharedWords.size ? "Related job title" : "Same company",
      priority: talent ? 2 : sharedWords.size ? 1 : 0,
      overlap: sharedWords.size,
    };
  }).sort((a, b) => b.priority - a.priority || b.overlap - a.overlap || a.name.localeCompare(b.name));
}

async function connectionStore(mode, run) {
  const database = await new Promise((resolve, reject) => {
    const request = indexedDB.open("hireiq-linkedin", 1);
    request.onupgradeneeded = () => request.result.createObjectStore(storeName);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

  try {
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction(storeName, mode);
      const request = run(transaction.objectStore(storeName));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error);
      transaction.onerror = () => reject(transaction.error);
    });
  } finally {
    database.close();
  }
}

export function loadLinkedInConnections(userId) {
  return connectionStore("readonly", (store) => store.get(userId));
}

export function saveLinkedInConnections(userId, contacts) {
  return connectionStore("readwrite", (store) => store.put(contacts, userId));
}

export function removeLinkedInConnections(userId) {
  return connectionStore("readwrite", (store) => store.delete(userId));
}
