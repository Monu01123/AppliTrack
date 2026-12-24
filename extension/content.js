// content.js
// Heuristic job scraper for HireIQ Job Clipper
// Runs in the context of the active web page.

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "EXTRACT_JOB") {
    try {
      const jobData = extractJobData();
      sendResponse({ success: true, data: jobData });
    } catch (err) {
      console.error("HireIQ Clipper Error:", err);
      sendResponse({ success: false, error: err.message });
    }
  }
  if (request.action === "SCAN_APPLICATION_FORM") {
    try {
      sendResponse({ success: true, fields: scanApplicationForm() });
    } catch (err) {
      sendResponse({ success: false, error: err.message });
    }
  }
  if (request.action === "FILL_APPLICATION_FORM") {
    try {
      sendResponse({ success: true, ...fillApplicationForm(request.fills || []) });
    } catch (err) {
      sendResponse({ success: false, error: err.message });
    }
  }
  return true; // Keep message channel open for async response if needed
});

const AUTOFILL_TARGET_ATTRIBUTE = "data-hireiq-autofill-target";
const SENSITIVE_FIELD_LABEL = /(password|passcode|social.?security|\bssn\b|passport|national.?id|government.?id|credit.?card|debit.?card|bank.?account|date.?of.?birth|\bdob\b|gender|race|ethnic|veteran|disabilit|military service|sexual orientation|religion)/i;

function getFieldLabel(element) {
  const labels = element.labels ? Array.from(element.labels).map((label) => label.innerText.trim()) : [];
  const wrappingLabel = element.closest("label")?.innerText?.trim();
  const labelledBy = (element.getAttribute("aria-labelledby") || "")
    .split(/\s+/)
    .map((id) => document.getElementById(id)?.innerText?.trim())
    .filter(Boolean);
  const fieldContainer = element.closest(
    ".ashby-application-form-field-entry, .ashby-application-form-input-radio-group, fieldset, [role='radiogroup']"
  );
  return [
    ...labels,
    wrappingLabel,
    ...labelledBy,
    fieldContainer?.innerText,
    element.getAttribute("aria-label"),
    element.getAttribute("autocomplete"),
    element.getAttribute("placeholder"),
    element.getAttribute("name"),
    element.id,
  ].filter(Boolean).join(" ").replace(/\s+/g, " ").trim().slice(0, 300);
}

function scanApplicationForm() {
  const selector = "input:not([type='hidden']):not([type='password']):not([type='file']):not([type='submit']):not([type='reset']):not([type='button']):not([type='image']):not([type='checkbox']):not([type='radio']), textarea:not([name='g-recaptcha-response']), select";
  const fields = Array.from(document.querySelectorAll(selector)).filter((element) => {
    const style = window.getComputedStyle(element);
    const label = getFieldLabel(element);
    return !element.disabled &&
      !element.readOnly &&
      style.display !== "none" &&
      style.visibility !== "hidden" &&
      element.getClientRects().length > 0 &&
      !SENSITIVE_FIELD_LABEL.test(label) &&
      !/captcha/i.test(`${element.name} ${element.id}`);
  });

  const scannedFields = fields.map((element, index) => {
    const targetId = `hireiq-field-${index}`;
    element.setAttribute(AUTOFILL_TARGET_ATTRIBUTE, targetId);
    return {
      targetId,
      label: getFieldLabel(element),
      name: element.getAttribute("name") || "",
      type: element.type || element.tagName.toLowerCase(),
      tagName: element.tagName.toLowerCase(),
      isAutocomplete: element.getAttribute("role") === "combobox",
      isEmpty: !String(element.value || "").trim(),
      options: element.tagName === "SELECT"
        ? Array.from(element.options).map((option) => option.text.trim()).filter(Boolean).slice(0, 50)
        : [],
    };
  });

  const radioGroups = new Map();
  for (const radio of document.querySelectorAll("input[type='radio']:not(:disabled)")) {
    const groupRoot = radio.closest("fieldset, [role='radiogroup'], .ashby-application-form-input-radio-group");
    const groupKey = `${radio.name || ""}:${groupRoot ? "group" : radio.id}`;
    if (!radio.name || !groupRoot || radio.getClientRects().length === 0) continue;

    const groupRadios = Array.from(groupRoot.querySelectorAll("input[type='radio']"));
    const label = getRadioGroupLabel(groupRoot, groupRadios);
    if (SENSITIVE_FIELD_LABEL.test(label)) continue;
    radioGroups.set(groupKey, { groupRoot, groupRadios, label });
  }

  for (const [index, { groupRadios, label }] of Array.from(radioGroups.values()).entries()) {
    const targetId = `hireiq-radio-${index}`;
    groupRadios.forEach((radio) => radio.setAttribute(AUTOFILL_TARGET_ATTRIBUTE, targetId));
    scannedFields.push({
      targetId,
      label,
      name: groupRadios[0]?.name || "",
      type: "radio-group",
      tagName: "radio",
      isEmpty: !groupRadios.some((radio) => radio.checked),
      options: groupRadios.map(getRadioLabel).filter(Boolean),
    });
  }

  return scannedFields;
}

function getRadioLabel(radio) {
  const label = radio.labels ? Array.from(radio.labels).map((item) => item.innerText.trim()).join(" ") : "";
  return (label || radio.closest("label")?.innerText || radio.parentElement?.innerText || "").trim();
}

function getRadioGroupLabel(groupRoot, radios) {
  const legend = groupRoot.querySelector("legend")?.innerText?.trim();
  let label = legend || groupRoot.innerText || "";
  const optionLabels = radios.map(getRadioLabel).filter(Boolean).sort((a, b) => b.length - a.length);
  for (const optionLabel of optionLabels) {
    label = label.replace(optionLabel, " ");
  }
  return label.replace(/\s+/g, " ").trim().slice(0, 300);
}

function fillApplicationForm(fills) {
  let filled = 0;
  let skipped = 0;

  for (const fill of fills) {
    const targets = Array.from(document.querySelectorAll(`[${AUTOFILL_TARGET_ATTRIBUTE}]`))
      .filter((target) => target.getAttribute(AUTOFILL_TARGET_ATTRIBUTE) === fill.targetId);
    if (fill.tagName === "radio") {
      const radios = targets.filter((target) => target instanceof HTMLInputElement && target.type === "radio");
      const option = radios.find((radio) => getRadioLabel(radio).trim().toLowerCase() === String(fill.value).trim().toLowerCase());
      const groupLabel = radios[0] ? getFieldLabel(radios[0]) : "";
      if (!option || SENSITIVE_FIELD_LABEL.test(groupLabel) || (fill.requireEmpty && radios.some((radio) => radio.checked))) {
        skipped += 1;
        continue;
      }

      const checkedSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "checked")?.set;
      if (!checkedSetter) {
        skipped += 1;
        continue;
      }
      checkedSetter.call(option, true);
      option.dispatchEvent(new Event("input", { bubbles: true }));
      option.dispatchEvent(new Event("change", { bubbles: true }));
      filled += 1;
      continue;
    }

    const element = targets[0];
    if (!element || element.disabled || element.readOnly ||
      (element.tagName === "INPUT" && ["hidden", "password", "file", "submit", "reset", "button", "image", "checkbox", "radio"].includes(element.type)) ||
      SENSITIVE_FIELD_LABEL.test(getFieldLabel(element)) ||
      (fill.requireEmpty && String(element.value || "").trim())) {
      skipped += 1;
      continue;
    }

    let value = String(fill.value ?? "");
    if (!value) {
      skipped += 1;
      continue;
    }

    if (element.tagName === "SELECT") {
      const option = Array.from(element.options).find((candidate) =>
        candidate.text.trim().toLowerCase() === value.trim().toLowerCase()
      );
      if (!option) {
        skipped += 1;
        continue;
      }
      value = option.value;
    }

    const prototype = element.tagName === "TEXTAREA"
      ? HTMLTextAreaElement.prototype
      : element.tagName === "SELECT"
        ? HTMLSelectElement.prototype
        : HTMLInputElement.prototype;
    const valueSetter = Object.getOwnPropertyDescriptor(prototype, "value")?.set;
    if (!valueSetter) {
      skipped += 1;
      continue;
    }
    valueSetter.call(element, value);
    element.dispatchEvent(new Event("input", { bubbles: true }));
    element.dispatchEvent(new Event("change", { bubbles: true }));
    filled += 1;
  }

  return { filled, skipped };
}

function extractJobData() {
  const url = window.location.href;
  const hostname = window.location.hostname;

  let data = null;

  // Layer 1: Site-Specific Parsers (The Sniper)
  if (hostname.includes("linkedin.com")) {
    data = parseLinkedIn();
  } else if (hostname.includes("indeed.com")) {
    data = parseIndeed();
  } else if (hostname.includes("glassdoor.com")) {
    data = parseGlassdoor();
  }

  // Layer 2 & 3: Heuristic Fallbacks if site-specific didn't run or failed to find ALL data
  if (!data || !data.role || !data.company) {
    const genericData = parseGeneric();
    if (!data) {
      data = genericData;
    } else {
      // Merge in any missing fields using the generic parser
      if (!data.role) data.role = genericData.role;
      if (!data.company) data.company = genericData.company;
      if (!data.jdText) data.jdText = genericData.jdText;
    }
  }

  // Final Sanitization: Ensure we don't accidentally set company to "LinkedIn" or "Indeed"
  if (data && data.company) {
    if (/(linkedin|indeed|glassdoor)/i.test(data.company)) {
      // If the actual extracted company is literally just "LinkedIn", clear it so user has to type it,
      // unless they are actually applying to LinkedIn, but it's safer to clear it to avoid the bug.
      if (data.company.toLowerCase() === "linkedin" || data.company.toLowerCase() === "indeed") {
        data.company = "";
      }
    }
  }

  // Ensure URL is always captured
  if (data) {
    data.jdUrl = url;
  }

  return data;
}

// --- SITE SPECIFIC PARSERS ---

function parseLinkedIn() {
  // LinkedIn Job Detail View
  const titleEl = document.querySelector(".job-details-jobs-unified-top-card__job-title, .topcard__title, h1, .t-24");
  
  // LinkedIn company is almost always a link to their company page
  let companyEl = document.querySelector('a[href*="/company/"]');
  
  // If the link isn't found, try standard text classes
  if (!companyEl) {
    companyEl = document.querySelector(
      ".job-details-jobs-unified-top-card__company-name, " +
      ".topcard__org-name-link"
    );
  }
  
  const descEl = document.querySelector("#job-details, .description__text, .jobs-description__content");

  let company = companyEl ? companyEl.innerText.trim() : "";
  // Sometimes LinkedIn company links have extra text, just clean it up if needed
  
  return {
    role: titleEl ? titleEl.innerText.trim() : "",
    company: company,
    jdText: descEl ? descEl.innerText.trim() : ""
  };
}

function parseIndeed() {
  const titleEl = document.querySelector(".jobsearch-JobInfoHeader-title");
  const companyEl = document.querySelector('div[data-company-name="true"]');
  const descEl = document.querySelector("#jobDescriptionText");

  return {
    role: titleEl ? titleEl.innerText.replace(/- job post/i, '').trim() : "",
    company: companyEl ? companyEl.innerText.trim() : "",
    jdText: descEl ? descEl.innerText.trim() : ""
  };
}

function parseGlassdoor() {
  const titleEl = document.querySelector(".JobDetails_jobTitle__uIn_V, [data-test='job-title']");
  const companyEl = document.querySelector(".EmployerProfile_employerName__e5KxI, [data-test='employer-name']");
  const descEl = document.querySelector(".JobDetails_jobDescription__uW_fK, .jobDescriptionContent");

  // Glassdoor company name often has the rating appended (e.g., "Google4.5★")
  let companyName = companyEl ? companyEl.innerText.trim() : "";
  companyName = companyName.replace(/[\d.]+★$/, '');

  return {
    role: titleEl ? titleEl.innerText.trim() : "",
    company: companyName,
    jdText: descEl ? descEl.innerText.trim() : ""
  };
}

// --- HEURISTIC FALLBACK (Generic Parser) ---

function parseGeneric() {
  let role = "";
  let company = "";
  let jdText = "";

  // 1. Look for Schema.org JobPosting in JSON-LD
  // Many career sites (Workday, Greenhouse, Lever, etc.) embed this for Google Jobs SEO
  const jsonLdScripts = document.querySelectorAll('script[type="application/ld+json"]');
  for (const script of jsonLdScripts) {
    try {
      const json = JSON.parse(script.innerText);
      // Sometimes it's an array of objects
      const items = Array.isArray(json) ? json : [json];
      
      for (const item of items) {
        if (item["@type"] === "JobPosting") {
          role = item.title || "";
          
          if (item.hiringOrganization) {
            company = item.hiringOrganization.name || "";
          }

          if (item.description) {
            // Strip HTML from description if it's rich text
            const tmp = document.createElement("div");
            tmp.innerHTML = item.description;
            jdText = tmp.innerText;
          }
          
          if (role && company) return { role, company, jdText };
        }
      }
    } catch (e) {
      // Ignore JSON parse errors and continue
    }
  }

  // 2. If no JobPosting schema, use OpenGraph meta tags
  if (!role) {
    const ogTitle = document.querySelector('meta[property="og:title"]');
    if (ogTitle) {
      const titleParts = ogTitle.content.split(/[-|]/).map(s => s.trim());
      // e.g., "Software Engineer - Stripe"
      if (titleParts.length >= 2) {
        role = titleParts[0];
        company = titleParts[1];
      } else {
        role = ogTitle.content;
      }
    }
  }

  if (!role || !company) {
    const docTitle = document.title;
    const cleanTitle = docTitle.replace(/^\(\d+\)\s*/, ''); // Strip notification numbers like "(3) "
    
    // First try "Role at Company" pattern which is very common
    if (!company && cleanTitle.includes(" at ")) {
      const match = cleanTitle.match(/at\s+([^|-]+)/i);
      if (match) company = match[1].trim();
    }
    
    // If we still don't have role/company, split by pipe/dash
    const titleParts = cleanTitle.split(/[-|]/).map(s => s.trim());
    if (titleParts.length >= 2) {
      if (!role) role = titleParts[0].split(" at ")[0];
      if (!company) company = titleParts[titleParts.length - 1];
    } else if (!role) {
      role = cleanTitle.split(" at ")[0];
    }
  }

  // 4. Absolute Fallback for Role: The main <h1> tag on the page
  if (!role || role.length > 60) { 
    const h1 = document.querySelector("h1");
    if (h1 && h1.innerText) {
      role = h1.innerText.trim();
    }
  }

  // 5. Absolute Fallback for Company: The Domain Name (Ignore Job Boards)
  if (!company) {
    const hostname = window.location.hostname;
    const isJobBoard = /(linkedin|indeed|glassdoor|monster|ziprecruiter|wellfound)\.com/i.test(hostname);
    
    if (!isJobBoard) {
      // Strip www., careers., jobs., etc.
      const parts = hostname.replace(/^(www\.|careers\.|jobs\.)/, "").split(".");
      if (parts.length > 0) {
        company = parts[0].charAt(0).toUpperCase() + parts[0].slice(1);
      }
    }
  }

  // 6. Fallback for description (just grab main body text, rough heuristic)
  if (!jdText) {
    const mainEl = document.querySelector("main, #main, article, .job-description, .description");
    if (mainEl) {
      jdText = mainEl.innerText.substring(0, 5000); // cap at 5k chars to avoid crashing
    }
  }

  return { role, company, jdText };
}
