import "./styles.css";

interface CampSession {
  id: string;
  name: string;
  description: string;
  startDate: string;
  endDate: string;
  startTime: string;
  endTime: string;
  maxCapacity: number;
  enrolledCount: number;
}

interface Registration {
  id: string;
  childFirstName: string;
  childLastName: string;
  birthDate: string;
  parentFirstName: string;
  parentLastName: string;
  email: string;
  phone: string;
  sessionId: string;
  sessionName: string;
  status: "pending" | "approved" | "rejected";
  createdAt: string;
}

interface AppConfig {
  cognitoDomain: string;
  cognitoClientId: string;
}

const root = document.querySelector<HTMLDivElement>("#app");
if (!root) throw new Error("Application root was not found");

const app = root;
const configPromise: Promise<AppConfig | null> = Promise.resolve({
  cognitoDomain: import.meta.env.VITE_COGNITO_DOMAIN ?? "",
  cognitoClientId: import.meta.env.VITE_COGNITO_CLIENT_ID ?? "",
});

function escapeHtml(value: unknown): string {
  return String(value ?? "").replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[character];
  });
}

function formatDate(value: string): string {
  return new Date(`${value}T12:00:00`).toLocaleDateString(undefined, {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

async function api<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const token = sessionStorage.getItem("adminAccessToken");
  const response = await fetch(path, {
    ...options,
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(path.startsWith("/api/admin/") && token
        ? { Authorization: `Bearer ${token}` }
        : {}),
      ...options.headers,
    },
  });
  const payload = (await response.json().catch(() => ({}))) as {
    message?: string;
  };
  if (!response.ok) {
    throw new Error(payload.message ?? "The request could not be completed.");
  }
  return payload as T;
}

function shell(content: string): void {
  app.innerHTML = `
    <header class="site-header">
      <a class="brand" href="#home" aria-label="Sewing Made Simple home">
        <span class="brand-mark" aria-hidden="true">✂</span>
        <span>Sewing Made Simple <small>for Kids</small></span>
      </a>
      <button class="menu-toggle" type="button" aria-expanded="false" aria-controls="primary-nav">
        Menu
      </button>
      <nav id="primary-nav" class="primary-nav" aria-label="Main navigation">
        <a href="#home">Home</a>
        <a href="#camp-info">About camp</a>
        <a href="#schedule">Schedule</a>
        <a href="#register" class="nav-cta">Register</a>
      </nav>
    </header>
    <main id="main-content">${content}</main>
    <footer class="site-footer">
      <span>Sewing Made Simple for Kids</span>
      <a href="#contact">Contact</a>
      <a href="#admin">Staff sign-in</a>
    </footer>
    <div id="announcements" class="announcements" role="status" aria-live="polite"></div>
  `;
}

function announce(message: string, type = "info"): void {
  const region = document.querySelector<HTMLDivElement>("#announcements");
  if (!region) return;
  region.innerHTML = `<p class="notice notice-${type}">${escapeHtml(message)}</p>`;
}

function renderHome(): void {
  shell(`
    <section class="hero">
      <div class="hero-copy">
        <p class="eyebrow">Make something wonderful</p>
        <h1>Learn to sew.<br /><span>Make it yours.</span></h1>
        <p class="hero-lede">
          Friendly, hands-on sewing camps where kids build confidence one stitch at a time.
        </p>
        <a class="button button-primary" href="#schedule">Explore camp sessions</a>
      </div>
      <img src="/images/SewingMadeSimpleForKidsBanner.webp" alt="Sewing Made Simple for Kids" />
    </section>
    <section class="feature-grid" aria-label="What makes camp special">
      <article class="feature-card"><span aria-hidden="true">🧵</span><h2>Learn by making</h2><p>Creative projects turn new sewing skills into something kids are proud to take home.</p></article>
      <article class="feature-card"><span aria-hidden="true">🌱</span><h2>All skill levels</h2><p>New and returning sewers can find a welcoming place to learn and create.</p></article>
      <article class="feature-card"><span aria-hidden="true">💛</span><h2>Small, supportive classes</h2><p>Thoughtful guidance helps every young maker work at their own pace.</p></article>
    </section>
    <section class="callout">
      <div><p class="eyebrow">Ready to get started?</p><h2>Find a session that fits your summer.</h2></div>
      <a class="button button-light" href="#schedule">See the schedule</a>
    </section>
  `);
}

function renderCampInfo(): void {
  shell(`
    <section class="page-heading"><p class="eyebrow">A little about us</p><h1>Camp is better when you make it yourself.</h1><p>Our sewing classes give young people a welcoming place to learn practical skills, explore their creativity, and finish projects they can use and share.</p></section>
    <section class="content-grid">
      <article class="content-card"><h2>What to expect</h2><p>Each session includes demonstrations, guided practice, and time to work on projects suited to each sewist’s experience.</p></article>
      <article class="content-card"><h2>First time sewing?</h2><p>No experience is needed for beginner sessions. We’ll start with the basics and build confidence step by step.</p></article>
      <article class="content-card"><h2>Already sewing?</h2><p>Returning students can choose from projects selected for their session and continue learning new techniques.</p></article>
    </section>
    <p class="centered"><a class="button button-primary" href="#schedule">Browse sessions</a></p>
  `);
}

async function renderSchedule(): Promise<void> {
  shell(`<section class="page-heading"><p class="eyebrow">Plan your summer</p><h1>Camp schedule</h1><p>Choose a session to see dates and availability.</p></section><div id="schedule-results" class="session-grid"><p>Loading sessions…</p></div>`);
  const results = document.querySelector<HTMLDivElement>("#schedule-results");
  if (!results) return;

  try {
    const { sessions } = await api<{ sessions: CampSession[] }>("/api/sessions");
    if (sessions.length === 0) {
      results.innerHTML = `<div class="empty-state"><h2>New sessions are coming soon</h2><p>Please check back later or <a href="#contact">contact us</a> with questions.</p></div>`;
      return;
    }

    results.innerHTML = sessions
      .map((session) => {
        const available = Math.max(0, session.maxCapacity - session.enrolledCount);
        return `
          <article class="session-card">
            <div class="session-card-top"><span class="pill">${available > 0 ? `${available} spots left` : "Full"}</span><span class="session-time">${escapeHtml(session.startTime)}–${escapeHtml(session.endTime)}</span></div>
            <h2>${escapeHtml(session.name)}</h2>
            <p>${escapeHtml(session.description)}</p>
            <p class="session-dates">${escapeHtml(formatDate(session.startDate))} – ${escapeHtml(formatDate(session.endDate))}</p>
            <a class="button button-primary" href="${available > 0 ? `#register?session=${encodeURIComponent(session.id)}` : "#schedule"}" ${available === 0 ? 'aria-disabled="true" tabindex="-1"' : ""}>${available > 0 ? "Register for this session" : "Session full"}</a>
          </article>`;
      })
      .join("");
  } catch (error) {
    results.innerHTML = `<div class="empty-state"><h2>Schedule unavailable</h2><p>${escapeHtml(error instanceof Error ? error.message : "Please try again later.")}</p></div>`;
  }
}

async function renderRegister(selectedSession = ""): Promise<void> {
  shell(`
    <section class="page-heading"><p class="eyebrow">Save your spot</p><h1>Camp registration</h1><p>Share a few details and we’ll be in touch to confirm the next steps.</p></section>
    <form id="registration-form" class="form-card">
      <div id="registration-message" role="status" aria-live="polite"></div>
      <fieldset><legend>Choose a session</legend>
        <label for="sessionId">Available session</label>
        <select id="sessionId" name="sessionId" required><option value="">Loading sessions…</option></select>
      </fieldset>
      <fieldset><legend>Participant</legend>
        <div class="form-grid">
          <label>First name<input name="childFirstName" autocomplete="given-name" maxlength="50" required /></label>
          <label>Last name<input name="childLastName" autocomplete="family-name" maxlength="50" required /></label>
          <label>Date of birth<input name="birthDate" type="date" required /></label>
        </div>
      </fieldset>
      <fieldset><legend>Parent or guardian</legend>
        <div class="form-grid">
          <label>First name<input name="parentFirstName" autocomplete="given-name" maxlength="50" required /></label>
          <label>Last name<input name="parentLastName" autocomplete="family-name" maxlength="50" required /></label>
          <label>Email<input name="email" type="email" autocomplete="email" maxlength="254" required /></label>
          <label>Phone<input name="phone" type="tel" autocomplete="tel" maxlength="20" required /></label>
        </div>
      </fieldset>
      <fieldset><legend>Address</legend>
        <div class="form-grid">
          <label class="form-wide">Street address<input name="streetAddress" autocomplete="street-address" maxlength="100" required /></label>
          <label>City<input name="city" autocomplete="address-level2" maxlength="50" required /></label>
          <label>State<input name="state" autocomplete="address-level1" minlength="2" maxlength="2" required /></label>
          <label>ZIP code<input name="zipCode" autocomplete="postal-code" inputmode="numeric" pattern="\\d{5}(-\\d{4})?" required /></label>
        </div>
      </fieldset>
      <label>Anything we should know? <span class="muted">(optional)</span><textarea name="notes" rows="3" maxlength="500"></textarea></label>
      <label class="checkbox-label"><input name="guardianConfirmed" type="checkbox" value="true" required /><span>I am the participant’s parent or legal guardian, and I confirm that the information above is accurate.</span></label>
      <button class="button button-primary" type="submit">Submit registration</button>
      <p class="privacy-note">Your information is used to manage this registration and contact your family about camp.</p>
    </form>
  `);

  const form = document.querySelector<HTMLFormElement>("#registration-form");
  const sessionSelect = document.querySelector<HTMLSelectElement>("#sessionId");
  if (!form || !sessionSelect) return;

  try {
    const { sessions } = await api<{ sessions: CampSession[] }>("/api/sessions");
    sessionSelect.innerHTML =
      `<option value="">Select a session</option>` +
      sessions
        .map((session) => {
          const full = session.enrolledCount >= session.maxCapacity;
          return `<option value="${escapeHtml(session.id)}" ${full ? "disabled" : ""} ${session.id === selectedSession ? "selected" : ""}>${escapeHtml(session.name)} — ${escapeHtml(formatDate(session.startDate))}${full ? " (Full)" : ""}</option>`;
        })
        .join("");
    if (sessions.length === 0) {
      sessionSelect.innerHTML = `<option value="">No sessions are currently open</option>`;
    }
  } catch (error) {
    sessionSelect.innerHTML = `<option value="">Unable to load sessions</option>`;
    announce(error instanceof Error ? error.message : "Schedule unavailable", "error");
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const submit = form.querySelector<HTMLButtonElement>('button[type="submit"]');
    if (submit) submit.disabled = true;
    const data = Object.fromEntries(new FormData(form).entries());
    try {
      const { registrationId } = await api<{ registrationId: string }>("/api/registrations", {
        method: "POST",
        body: JSON.stringify(data),
      });
      form.innerHTML = `<div class="success-panel"><span class="success-mark" aria-hidden="true">✓</span><h2>Registration received</h2><p>We’ve received your information. Your reference number is <strong>${escapeHtml(registrationId)}</strong>. We’ll contact you with next steps.</p><a class="button button-primary" href="#home">Back to home</a></div>`;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Please try again.";
      const region = document.querySelector<HTMLDivElement>("#registration-message");
      if (region) region.innerHTML = `<p class="notice notice-error">${escapeHtml(message)}</p>`;
      if (submit) submit.disabled = false;
    }
  });
}

async function renderContact(): Promise<void> {
  shell(`
    <section class="page-heading"><p class="eyebrow">We’re happy to help</p><h1>Contact us</h1><p>Questions about sessions, projects, or whether camp is a good fit? Send a note and we’ll get back to you.</p></section>
    <section class="content-card contact-card"><h2>Get in touch</h2><p>For registration questions, include the participant’s name and the session you’re asking about. Please avoid sending sensitive information by email.</p><a class="button button-primary" href="mailto:jensafsten@gmail.com">Email the instructor</a></section>
  `);
}

function base64Url(input: Uint8Array): string {
  let binary = "";
  input.forEach((value) => (binary += String.fromCharCode(value)));
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function createPkcePair(): Promise<{ verifier: string; challenge: string }> {
  const verifier = base64Url(crypto.getRandomValues(new Uint8Array(32)));
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return { verifier, challenge: base64Url(new Uint8Array(digest)) };
}

async function renderAdmin(): Promise<void> {
  const token = sessionStorage.getItem("adminAccessToken");
  if (!token) {
    const config = await configPromise;
    shell(`
      <section class="page-heading"><p class="eyebrow">Staff area</p><h1>Administrator sign-in</h1><p>Manage camp registrations using your authorized staff account.</p></section>
      <section class="content-card auth-card">
        <p id="auth-config-warning" class="muted">${config?.cognitoDomain && config.cognitoClientId ? "" : "The Cognito app configuration has not been deployed yet."}</p>
        <button id="sign-in" class="button button-primary" type="button" ${config?.cognitoDomain && config.cognitoClientId ? "" : "disabled"}>Sign in securely</button>
      </section>
    `);
    document.querySelector<HTMLButtonElement>("#sign-in")?.addEventListener("click", async () => {
      const currentConfig = await configPromise;
      if (!currentConfig?.cognitoDomain || !currentConfig.cognitoClientId) return;
      const { verifier, challenge } = await createPkcePair();
      const state = base64Url(crypto.getRandomValues(new Uint8Array(24)));
      sessionStorage.setItem("pkceVerifier", verifier);
      sessionStorage.setItem("oauthState", state);
      const redirect = `${window.location.origin}/auth/callback`;
      const url = new URL("/oauth2/authorize", `https://${currentConfig.cognitoDomain}`);
      url.search = new URLSearchParams({
        client_id: currentConfig.cognitoClientId,
        response_type: "code",
        scope: "openid email profile",
        redirect_uri: redirect,
        state,
        code_challenge_method: "S256",
        code_challenge: challenge,
      }).toString();
      window.location.assign(url.toString());
    });
    return;
  }

  shell(`
    <section class="page-heading admin-heading"><div><p class="eyebrow">Staff area</p><h1>Registration dashboard</h1><p>Review incoming registrations and update their status.</p></div><button id="sign-out" class="button button-outline" type="button">Sign out</button></section>
    <form id="admin-filter" class="filter-bar">
      <label>Status<select name="status"><option value="pending">Pending</option><option value="approved">Approved</option><option value="rejected">Rejected</option><option value="">All statuses</option></select></label>
      <label>Session<select name="sessionId"><option value="">All sessions</option></select></label>
      <label>Exact parent email<input name="email" type="email" /></label>
      <button class="button button-primary" type="submit">Apply filters</button>
    </form>
    <div id="admin-results"><p>Loading registrations…</p></div>
  `);

  try {
    const { sessions } = await api<{ sessions: CampSession[] }>("/api/sessions");
    const sessionSelect = document.querySelector<HTMLSelectElement>('#admin-filter select[name="sessionId"]');
    if (sessionSelect) {
      sessionSelect.insertAdjacentHTML(
        "beforeend",
        sessions
          .map((session) => `<option value="${escapeHtml(session.id)}">${escapeHtml(session.name)} — ${escapeHtml(formatDate(session.startDate))}</option>`)
          .join(""),
      );
    }
  } catch {
    announce("Camp sessions could not be loaded. You can still filter by status or parent email.", "error");
  }

  document.querySelector<HTMLButtonElement>("#sign-out")?.addEventListener("click", async () => {
    sessionStorage.removeItem("adminAccessToken");
    sessionStorage.removeItem("adminTokenExpires");
    const config = await configPromise;
    if (config?.cognitoDomain && config.cognitoClientId) {
      const logoutUrl = new URL("/logout", `https://${config.cognitoDomain}`);
      logoutUrl.search = new URLSearchParams({
        client_id: config.cognitoClientId,
        logout_uri: `${window.location.origin}/`,
      }).toString();
      window.location.assign(logoutUrl.toString());
      return;
    }
    window.location.hash = "#admin";
  });
  const filter = document.querySelector<HTMLFormElement>("#admin-filter");
  filter?.addEventListener("submit", (event) => {
    event.preventDefault();
    void loadAdminRegistrations(filter);
  });
  if (filter) void loadAdminRegistrations(filter);
}

async function loadAdminRegistrations(filter: HTMLFormElement): Promise<void> {
  const results = document.querySelector<HTMLDivElement>("#admin-results");
  if (!results) return;
  const values = new FormData(filter);
  const query = new URLSearchParams();
  for (const key of ["status", "sessionId", "email"]) {
    const value = String(values.get(key) ?? "").trim();
    if (value) query.set(key, value);
  }

  try {
    const { registrations, nextCursor } = await api<{
      registrations: Registration[];
      nextCursor?: string;
    }>(
      `/api/admin/registrations?${query.toString()}`,
    );
    if (registrations.length === 0 && !nextCursor) {
      results.innerHTML = `<div class="empty-state"><h2>No registrations found</h2><p>Try changing or clearing the filters.</p></div>`;
      return;
    }

    results.innerHTML = `
      <div class="table-wrap"><table class="registration-table">
        <thead><tr><th>Participant</th><th>Parent / guardian</th><th>Session</th><th>Submitted</th><th>Status</th><th>Update status</th></tr></thead>
        <tbody>${registrations.length === 0 ? '<tr data-empty-page><td colspan="6">No matching registrations on this page.</td></tr>' : registrations
          .map(
            (registration) => `
              <tr>
                <td><strong>${escapeHtml(registration.childFirstName)} ${escapeHtml(registration.childLastName)}</strong><small>Born ${escapeHtml(registration.birthDate)}</small></td>
                <td>${escapeHtml(registration.parentFirstName)} ${escapeHtml(registration.parentLastName)}<small>${escapeHtml(registration.email)} · ${escapeHtml(registration.phone)}</small></td>
                <td>${escapeHtml(registration.sessionName || registration.sessionId)}</td>
                <td>${escapeHtml(new Date(registration.createdAt).toLocaleDateString())}</td>
                <td><span class="status status-${escapeHtml(registration.status)}">${escapeHtml(registration.status)}</span></td>
                <td><select class="status-select" data-registration="${escapeHtml(registration.id)}" aria-label="Change status for ${escapeHtml(registration.childFirstName)}"><option value="pending" ${registration.status === "pending" ? "selected" : ""}>Pending</option><option value="approved" ${registration.status === "approved" ? "selected" : ""}>Approved</option><option value="rejected" ${registration.status === "rejected" ? "selected" : ""}>Rejected</option></select></td>
              </tr>`,
          )
          .join("")}</tbody>
      </table></div>
      ${nextCursor ? `<button id="next-page" class="button button-outline" type="button" data-cursor="${escapeHtml(nextCursor)}">Load more</button>` : ""}`;

    document.querySelector<HTMLButtonElement>("#next-page")?.addEventListener("click", async (event) => {
      const button = event.currentTarget;
      if (!(button instanceof HTMLButtonElement)) return;
      button.disabled = true;
      query.set("cursor", button.dataset.cursor ?? "");
      try {
        const nextPage = await api<{ registrations: Registration[]; nextCursor?: string }>(
          `/api/admin/registrations?${query.toString()}`,
        );
        const body = results.querySelector("tbody");
        if (body) {
          body.querySelector("[data-empty-page]")?.remove();
          body.insertAdjacentHTML(
            "beforeend",
            nextPage.registrations
              .map(
                (registration) => `
                  <tr>
                    <td><strong>${escapeHtml(registration.childFirstName)} ${escapeHtml(registration.childLastName)}</strong><small>Born ${escapeHtml(registration.birthDate)}</small></td>
                    <td>${escapeHtml(registration.parentFirstName)} ${escapeHtml(registration.parentLastName)}<small>${escapeHtml(registration.email)} · ${escapeHtml(registration.phone)}</small></td>
                    <td>${escapeHtml(registration.sessionName || registration.sessionId)}</td>
                    <td>${escapeHtml(new Date(registration.createdAt).toLocaleDateString())}</td>
                    <td><span class="status status-${escapeHtml(registration.status)}">${escapeHtml(registration.status)}</span></td>
                    <td><select class="status-select" data-registration="${escapeHtml(registration.id)}" aria-label="Change status for ${escapeHtml(registration.childFirstName)}"><option value="pending" ${registration.status === "pending" ? "selected" : ""}>Pending</option><option value="approved" ${registration.status === "approved" ? "selected" : ""}>Approved</option><option value="rejected" ${registration.status === "rejected" ? "selected" : ""}>Rejected</option></select></td>
                  </tr>`,
              )
              .join(""),
          );
        }
        bindStatusSelects(results, filter);
        button.dataset.cursor = nextPage.nextCursor ?? "";
        if (nextPage.nextCursor) button.disabled = false;
        else button.remove();
      } catch (error) {
        announce(error instanceof Error ? error.message : "Could not load the next page.", "error");
        button.disabled = false;
      }
    });

    bindStatusSelects(results, filter);
  } catch (error) {
    results.innerHTML = `<div class="empty-state"><h2>Could not load registrations</h2><p>${escapeHtml(error instanceof Error ? error.message : "Please sign in again.")}</p></div>`;
    if (error instanceof Error && /unauthorized|forbidden|token/i.test(error.message)) {
      sessionStorage.removeItem("adminAccessToken");
    }
  }
}

function bindStatusSelects(results: HTMLDivElement, filter: HTMLFormElement): void {
  results.querySelectorAll<HTMLSelectElement>(".status-select").forEach((select) => {
    if (select.dataset.bound === "true") return;
    select.dataset.bound = "true";
    select.addEventListener("change", async () => {
      try {
        await api(`/api/admin/registrations/${encodeURIComponent(select.dataset.registration ?? "")}`, {
          method: "PATCH",
          body: JSON.stringify({ status: select.value }),
        });
        await loadAdminRegistrations(filter);
        announce("Registration status updated.", "success");
      } catch (error) {
        announce(error instanceof Error ? error.message : "Update failed.", "error");
        await loadAdminRegistrations(filter);
      }
    });
  });
}

async function handleAuthCallback(): Promise<void> {
  const parameters = new URLSearchParams(window.location.search);
  const code = parameters.get("code");
  const state = parameters.get("state");
  const verifier = sessionStorage.getItem("pkceVerifier");
  const expectedState = sessionStorage.getItem("oauthState");
  const config = await configPromise;

  shell(`<section class="page-heading"><h1>Signing you in…</h1><p id="callback-message">Please wait.</p></section>`);
  const message = document.querySelector<HTMLParagraphElement>("#callback-message");

  try {
    if (!code || !state || !verifier || state !== expectedState) {
      throw new Error("The sign-in response could not be verified. Please try again.");
    }
    if (!config?.cognitoDomain || !config.cognitoClientId) {
      throw new Error("The sign-in service is not configured.");
    }
    const response = await fetch(`https://${config.cognitoDomain}/oauth2/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        client_id: config.cognitoClientId,
        code,
        redirect_uri: `${window.location.origin}/auth/callback`,
        code_verifier: verifier,
      }),
    });
    if (!response.ok) throw new Error("Sign-in failed. Please try again.");
    const tokens = (await response.json()) as { access_token?: string };
    if (!tokens.access_token) throw new Error("The identity provider returned no access token.");
    sessionStorage.setItem("adminAccessToken", tokens.access_token);
    sessionStorage.removeItem("pkceVerifier");
    sessionStorage.removeItem("oauthState");
    window.history.replaceState({}, "", "/#admin");
    window.location.hash = "#admin";
  } catch (error) {
    if (message) {
      message.textContent =
        error instanceof Error ? error.message : "Sign-in failed. Please try again.";
    }
  }
}

async function route(): Promise<void> {
  if (window.location.pathname === "/auth/callback") {
    await handleAuthCallback();
    return;
  }
  const path = window.location.hash.slice(1).split("?")[0] || "home";
  document.querySelector<HTMLButtonElement>(".menu-toggle")?.setAttribute("aria-expanded", "false");
  switch (path) {
    case "camp-info":
      renderCampInfo();
      break;
    case "schedule":
      await renderSchedule();
      break;
    case "register":
      await renderRegister(
        new URLSearchParams(window.location.hash.split("?")[1] ?? "").get("session") ?? "",
      );
      break;
    case "contact":
      await renderContact();
      break;
    case "admin":
      await renderAdmin();
      break;
    case "auth/callback":
      await handleAuthCallback();
      break;
    default:
      renderHome();
  }
}

document.addEventListener("click", (event) => {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;
  const menuToggle = target.closest<HTMLButtonElement>(".menu-toggle");
  if (menuToggle) {
    const expanded = menuToggle.getAttribute("aria-expanded") === "true";
    menuToggle.setAttribute("aria-expanded", String(!expanded));
    document.querySelector("#primary-nav")?.classList.toggle("nav-open", !expanded);
    return;
  }
  const sessionLink = target.closest<HTMLAnchorElement>("[data-session]");
  if (sessionLink?.dataset.session) {
    window.location.hash = `#register?session=${encodeURIComponent(sessionLink.dataset.session)}`;
  }
});

window.addEventListener("hashchange", () => void route());
void route();
