// popup.js
// Handles authentication and UI state for the Job Clipper extension.

let API_BASE = HireIQConnection.defaultApi;

document.addEventListener("DOMContentLoaded", async () => {
  const loginView = document.getElementById("login-view");
  const clipperView = document.getElementById("clipper-view");
  const authStatus = document.getElementById("auth-status");
  const loginForm = document.getElementById("login-form");
  const loginError = document.getElementById("login-error");
  const logoutBtn = document.getElementById("logout-btn");
  const saveBtn = document.getElementById("save-btn");
  const saveError = document.getElementById("save-error");
  const saveSuccess = document.getElementById("save-success");
  const loadingState = document.getElementById("loading-state");
  const errorState = document.getElementById("error-state");
  const jobPreview = document.getElementById("job-preview");

  const roleInput = document.getElementById("job-role");
  const companyInput = document.getElementById("job-company");
  const jdInput = document.getElementById("job-jd");
  const urlInput = document.getElementById("job-url");
  const apiUrlInput = document.getElementById("api-base-url");
  const apiUrlStatus = document.getElementById("api-url-status");
  const autofillStatus = document.getElementById("autofill-status");
  const autofillError = document.getElementById("autofill-error");
  const autofillPreview = document.getElementById("autofill-preview");
  const scanFormBtn = document.getElementById("scan-form-btn");
  const fillFormBtn = document.getElementById("fill-form-btn");
  const editProfileBtn = document.getElementById("edit-profile-btn");

  let currentUser = null;
  let currentToken = null;
  let currentRefreshToken = null;
  let proposedFills = [];

  // 1. Load Settings and check if we're already logged in
  const settings = await chrome.storage.local.get([...HireIQConnection.sessionKeys, "custom_api_url"]);
  API_BASE = HireIQConnection.apiFor(settings);
  function updateLinks() {
    const origin = HireIQConnection.webOrigin(API_BASE);
    apiUrlInput.value = API_BASE;
    editProfileBtn.href = origin + "/autofill-profile";
    document.getElementById("signup-link").href = origin + "/auth";
    document.getElementById("dashboard-link").href = origin + "/";
  }
  updateLinks();
  const { auth_token, refresh_token, user } = settings;
  if (auth_token && user && settings.auth_api_url === API_BASE) {
    currentRefreshToken = refresh_token;
    setLoggedIn(user, auth_token);
  } else {
    setLoggedOut();
  }

  chrome.storage.onChanged.addListener(async (changes, area) => {
    if (area !== "local" || !changes.auth_token) return;
    const session = await chrome.storage.local.get(HireIQConnection.sessionKeys);
    if (!session.auth_token || session.auth_api_url !== API_BASE) return setLoggedOut();
    currentRefreshToken = session.refresh_token;
    if (session.user && session.auth_token !== currentToken) setLoggedIn(session.user, session.auth_token);
  });

  // Handle Web Login Button
  const webLoginBtn = document.getElementById("web-login-btn");
  if (webLoginBtn) {
    webLoginBtn.addEventListener("click", () => {
      chrome.tabs.create({ url: HireIQConnection.webOrigin(API_BASE) + "/auth" });
    });
  }

  document.getElementById("save-api-url-btn").addEventListener("click", async () => {
    try {
      const parsed = new URL(apiUrlInput.value.trim());
      const loopback = ["localhost", "127.0.0.1"].includes(parsed.hostname);
      if (parsed.protocol !== "https:" && !(parsed.protocol === "http:" && loopback)) {
        throw new Error("Use HTTPS or a local development server.");
      }
      if (parsed.username || parsed.password || parsed.search || parsed.hash) throw new Error("Enter an API base URL.");
      let nextApi = parsed.href.replace(/\/+$/, "");
      if (!nextApi.endsWith("/api")) nextApi += "/api";
      if (nextApi !== API_BASE) {
        await chrome.storage.local.remove(HireIQConnection.sessionKeys);
        await chrome.storage.local.set({ custom_api_url: nextApi });
        API_BASE = nextApi;
        setLoggedOut();
      }
      updateLinks();
      apiUrlStatus.textContent = "API URL saved.";
    } catch (err) {
      apiUrlStatus.textContent = err.message || "Enter a valid API URL.";
    }
  });

  // 2. Handle Login Form Submit
  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    loginError.classList.add("hidden");
    const email = document.getElementById("email").value;
    const password = document.getElementById("password").value;
    const btn = document.getElementById("login-btn");
    
    btn.textContent = "Logging in...";
    btn.disabled = true;

    try {
      const res = await fetch(`${API_BASE}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "omit",
        body: JSON.stringify({ email, password })
      });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Login failed");
      }

      await chrome.storage.local.set({ auth_token: data.accessToken, refresh_token: data.refreshToken, user: data.user, auth_api_url: API_BASE, web_synced: false });
      currentRefreshToken = data.refreshToken;
      setLoggedIn(data.user, data.accessToken);
    } catch (err) {
      loginError.textContent = err.message;
      loginError.classList.remove("hidden");
    } finally {
      btn.textContent = "Log In";
      btn.disabled = false;
    }
  });

  // 3. Handle Logout
  logoutBtn.addEventListener("click", async () => {
    await chrome.storage.local.remove(HireIQConnection.sessionKeys);
    setLoggedOut();
  });

  scanFormBtn.addEventListener("click", scanAndPreviewForm);
  fillFormBtn.addEventListener("click", fillCurrentForm);

  // 4. Handle Saving Job
  saveBtn.addEventListener("click", async () => {
    saveError.classList.add("hidden");
    saveBtn.textContent = "Saving...";
    saveBtn.disabled = true;

    const role = roleInput.value;
    const company = companyInput.value;
    const jdText = jdInput.value;
    const jdUrl = urlInput.value;

    if (!role || !company) {
      saveError.textContent = "Role and Company are required.";
      saveError.classList.remove("hidden");
      saveBtn.textContent = "Save to Board";
      saveBtn.disabled = false;
      return;
    }

    try {
      const res = await authenticatedFetch("/applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role, company, jdText, jdUrl, status: "APPLIED" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save");

      // Success
      jobPreview.classList.add("hidden");
      saveBtn.classList.add("hidden");
      saveSuccess.classList.remove("hidden");
      
      // Auto close after 2 seconds
      setTimeout(() => window.close(), 2000);
    } catch (err) {
      saveError.textContent = err.message;
      saveError.classList.remove("hidden");
      saveBtn.textContent = "Save to Board";
      saveBtn.disabled = false;
    }
  });

  // State Management Helpers
  function setLoggedOut() {
    currentUser = null;
    currentToken = null;
    currentRefreshToken = null;
    loginView.classList.remove("hidden");
    clipperView.classList.add("hidden");
    authStatus.textContent = "Logged Out";
    authStatus.className = "auth-status logged-out";
    autofillStatus.textContent = "Log in to load your autofill profile.";
    scanFormBtn.disabled = true;
    fillFormBtn.classList.add("hidden");
  }

  function setLoggedIn(user, token) {
    currentUser = user;
    currentToken = token;
    loginView.classList.add("hidden");
    clipperView.classList.remove("hidden");
    authStatus.textContent = user.name;
    authStatus.className = "auth-status logged-in";
    autofillStatus.textContent = "Scan the current page for fields that match your saved profile.";
    scanFormBtn.disabled = false;
    
    // As soon as we log in, tell the content script to scrape the page
    scanCurrentPage();
  }

  // Messaging the Content Script
  async function scanCurrentPage() {
    loadingState.classList.remove("hidden");
    jobPreview.classList.add("hidden");
    saveBtn.classList.add("hidden");
    errorState.classList.add("hidden");
    saveSuccess.classList.add("hidden");

    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab) throw new Error("No active tab");

      // Send a message to content.js asking it to extract job details
      chrome.tabs.sendMessage(tab.id, { action: "EXTRACT_JOB" }, (response) => {
        loadingState.classList.add("hidden");

        if (chrome.runtime.lastError || !response || !response.success) {
          // Graceful degradation: If it fails, show the form anyway so they can manually type it!
          errorState.classList.remove("hidden");
          jobPreview.classList.remove("hidden");
          saveBtn.classList.remove("hidden");
          jdInput.parentElement.classList.remove("hidden");
          urlInput.parentElement.classList.remove("hidden");
          urlInput.value = tab.url || "";
          return;
        }

        // We successfully extracted data!
        jobPreview.classList.remove("hidden");
        saveBtn.classList.remove("hidden");

        roleInput.value = response.data.role || "";
        companyInput.value = response.data.company || "";
        jdInput.value = response.data.jdText || "";
        urlInput.value = response.data.jdUrl || tab.url;

        // If we got a description or URL, reveal their inputs so user can edit them
        if (response.data.jdText) jdInput.parentElement.classList.remove("hidden");
        urlInput.parentElement.classList.remove("hidden");
      });
    } catch (err) {
      loadingState.classList.add("hidden");
      errorState.classList.remove("hidden");
      jobPreview.classList.remove("hidden");
      saveBtn.classList.remove("hidden");
      jdInput.parentElement.classList.remove("hidden");
      urlInput.parentElement.classList.remove("hidden");
    }
  }

  async function authenticatedFetch(path, options = {}) {
    const makeRequest = (token) => fetch(`${API_BASE}${path}`, {
      ...options,
      headers: {
        ...(options.headers || {}),
        "Authorization": `Bearer ${token}`,
      },
    });

    let response = await makeRequest(currentToken);
    if (response.status !== 401) return response;

    if (!currentRefreshToken) throw new Error("Session expired. Please log in again.");
    const refreshResponse = await fetch(`${API_BASE}/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken: currentRefreshToken }),
      credentials: "omit",
    });
    const refreshData = await refreshResponse.json();
    if (!refreshResponse.ok || !refreshData.accessToken) {
      await chrome.storage.local.remove(HireIQConnection.sessionKeys);
      setLoggedOut();
      throw new Error("Session expired. Please log in again.");
    }

    currentToken = refreshData.accessToken;
    currentRefreshToken = refreshData.refreshToken || currentRefreshToken;
    await chrome.storage.local.set({ auth_token: currentToken, refresh_token: currentRefreshToken });
    response = await makeRequest(currentToken);
    return response;
  }

  function sendTabMessage(tabId, message) {
    return new Promise((resolve, reject) => {
      chrome.tabs.sendMessage(tabId, message, (response) => {
        if (chrome.runtime.lastError) {
          reject(new Error("HireIQ could not access this page. Refresh the page and try again."));
          return;
        }
        if (!response?.success) {
          reject(new Error(response?.error || "Could not read the form on this page."));
          return;
        }
        resolve(response);
      });
    });
  }

  function getProfileValue(field, profile) {
    const text = `${field.label} ${field.name} ${field.type}`.toLowerCase().replace(/[_-]+/g, " ");
    const work = profile.workExperience?.[0] || {};
    const education = profile.education?.[0] || {};
    const nameParts = (profile.fullName || "").trim().split(/\s+/).filter(Boolean);

    if (/(password|passcode|social.?security|\bssn\b|passport|national.?id|government.?id|credit.?card|debit.?card|bank.?account|date.?of.?birth|\bdob\b|gender|race|ethnic|veteran|disabilit|military service|sexual orientation|religion)/i.test(text)) return "";
    if (/\b(first|given)\s*name\b/.test(text) || field.type === "given-name") return nameParts[0] || "";
    if (/\b(last|family|sur)\s*name\b/.test(text) || field.type === "family-name") return nameParts.length > 1 ? nameParts.slice(1).join(" ") : "";
    if (/\b(full|legal)\s*name\b/.test(text) ||
      (/\bname\b/.test(text) && !/(company|employer|school|reference|emergency)/.test(text)) ||
      field.type === "name") return profile.fullName || "";
    if (/\be[- ]?mail\b/.test(text) || field.type === "email") return profile.email || "";
    if (/\b(phone|mobile|telephone)\b/.test(text) || field.type === "tel") return profile.phone || "";
    if (/linkedin/.test(text)) return profile.linkedInUrl || "";
    if (/(portfolio|personal website|website url)/.test(text)) return profile.portfolioUrl || "";
    if (/(visa|sponsorship)/.test(text) && typeof profile.requiresSponsorship === "boolean") {
      return profile.requiresSponsorship ? "Yes" : "No";
    }
    if (/(work authorization|authorized to work|right to work)/.test(text)) return profile.workAuthorization || "";
    if (/\bcountry\b/.test(text) && field.options?.length) {
      const locationParts = (profile.location || "").split(/[,;]/).map((part) => part.trim()).filter(Boolean);
      return locationParts.reverse().find((part) =>
        field.options.some((option) => normalizeOption(option) === normalizeOption(part))
      ) || "";
    }
    if (/(current|most recent|present).*(employer|company)|(employer|company).*(current|most recent|present)/.test(text)) return work.company || "";
    if (/(current|most recent|present).*(job title|position)|(job title|position).*(current|most recent|present)/.test(text)) return work.jobTitle || "";
    if (/(school|university|college)\b/.test(text)) return education.school || "";
    if (/(degree|qualification)\b/.test(text)) return education.degree || "";
    if (/(field of study|major|area of study)\b/.test(text)) return education.fieldOfStudy || "";
    if (/(graduation|graduated)\b/.test(text)) return education.graduationDate || "";
    if (/(professional )?summary|short bio/.test(text)) return profile.summary || "";
    if (/\bskills?\b/.test(text)) return (profile.skills || []).join(", ");
    if (/\b(location|city|address)\b/.test(text) || field.type === "address-level2") return profile.location || "";
    if (/job title|position title/.test(text)) return work.jobTitle || "";
    if (/employer|company name/.test(text)) return work.company || "";
    if (/work experience|responsibilities/.test(text)) return work.description || "";
    return "";
  }

  function normalizeOption(value) {
    return String(value || "").toLowerCase().replace(/['’]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  }

  function matchFieldOption(field, value) {
    const expected = normalizeOption(value);
    const exact = field.options.find((option) => normalizeOption(option) === expected);
    if (exact) return exact;

    const prefix = field.options.find((option) => {
      const normalized = normalizeOption(option);
      return normalized.startsWith(`${expected} `) || normalized.startsWith(`${expected} -`);
    });
    if (prefix) return prefix;

    if (/\bdegree\b/i.test(field.label)) {
      const degree = String(value).toLowerCase().replace(/[^a-z]/g, "");
      const target = degree.includes("associate") ? /associate/i
        : degree.includes("master") || degree === "ms" || degree === "ma" || degree === "mba" ? /master/i
          : degree.includes("ph") || degree.includes("doctor") ? /(ph\.?d|doctor)/i
            : degree.includes("bachelor") || degree.includes("undergraduate") || degree === "bs" || degree === "ba" ? /bachelor/i
              : null;
      if (target) return field.options.find((option) => target.test(option)) || null;
    }

    return null;
  }

  async function scanAndPreviewForm() {
    autofillError.classList.add("hidden");
    autofillPreview.classList.add("hidden");
    fillFormBtn.classList.add("hidden");
    proposedFills = [];
    scanFormBtn.disabled = true;
    scanFormBtn.textContent = "Scanning…";
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab?.id) throw new Error("No active page found.");
      const profileResponse = await authenticatedFetch("/autofill/profile");
      const profile = await profileResponse.json();
      if (!profileResponse.ok) throw new Error(profile.error || "Could not load your profile.");
      const { fields } = await sendTabMessage(tab.id, { action: "SCAN_APPLICATION_FORM" });

      proposedFills = fields.map((field) => ({ field, value: getProfileValue(field, profile) }))
        .filter(({ field, value }) => {
          if (!value || !field.isEmpty) return false;
          if (field.tagName !== "select" && field.tagName !== "radio") return true;
          return Boolean(matchFieldOption(field, value));
        })
        .map(({ field, value }) => ({
          targetId: field.targetId,
          label: field.label || field.name || "Form field",
          value: field.tagName === "select" || field.tagName === "radio" ? matchFieldOption(field, value) : value,
          tagName: field.tagName,
          isAutocomplete: field.isAutocomplete,
          requireEmpty: true,
        }));

      if (proposedFills.length === 0) {
        autofillStatus.textContent = fields.length
          ? `${fields.length} supported fields detected, but none confidently matched your saved profile. Existing entries were left untouched.`
          : "No supported application fields found on this page.";
        return;
      }

      autofillStatus.textContent = `${fields.length} supported fields detected; ${proposedFills.length} matched. Review the proposed values before filling.`;
      autofillPreview.replaceChildren();
      proposedFills.forEach((fill) => {
        const row = document.createElement("div");
        row.className = "autofill-preview-row";
        const label = document.createElement("strong");
        label.textContent = fill.label;
        const value = document.createElement("span");
        value.textContent = fill.value;
        row.append(label, value);
        autofillPreview.append(row);
      });
      autofillPreview.classList.remove("hidden");
      fillFormBtn.classList.remove("hidden");
    } catch (err) {
      autofillError.textContent = err.message || "Autofill scan failed.";
      autofillError.classList.remove("hidden");
    } finally {
      scanFormBtn.disabled = false;
      scanFormBtn.textContent = "Scan this form";
    }
  }

  async function fillCurrentForm() {
    autofillError.classList.add("hidden");
    fillFormBtn.disabled = true;
    fillFormBtn.textContent = "Filling…";
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab?.id) throw new Error("No active page found.");
      const { filled } = await sendTabMessage(tab.id, {
        action: "FILL_APPLICATION_FORM",
        fills: proposedFills,
      });
      const autocompleteNote = proposedFills.some((fill) => fill.isAutocomplete)
        ? " Select a location or school suggestion if the page shows one."
        : "";
      autofillStatus.textContent = `${filled} field${filled === 1 ? "" : "s"} filled. Review everything on the page before submitting.${autocompleteNote}`;
      fillFormBtn.classList.add("hidden");
    } catch (err) {
      autofillError.textContent = err.message || "Could not fill the form.";
      autofillError.classList.remove("hidden");
    } finally {
      fillFormBtn.disabled = false;
      fillFormBtn.textContent = "Fill matched fields";
    }
  }
});
