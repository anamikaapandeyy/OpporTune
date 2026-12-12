/* ============================================================
   app.js — shared by every page
   1. API helper (sends the login token, turns errors into messages)
   2. Session (who is logged in)
   3. Navbar + footer
   4. Small helpers (escaping, dates, toasts)
   ============================================================ */

/* ── 1. API ─────────────────────────────────────────────────── */
const TOKEN_KEY = "opportune_token";
const USER_KEY = "opportune_user";

async function api(path, { method = "GET", body } = {}) {
  const headers = {};
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) headers["Authorization"] = "Bearer " + token;
  if (body !== undefined) headers["Content-Type"] = "application/json";

  const res = await fetch(path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    if (res.status === 401) clearSession();
    throw new Error(errorMessage(data));
  }
  return data;
}

// FastAPI returns either {"detail": "text"} or a list of field errors
function errorMessage(data) {
  if (typeof data.detail === "string") return data.detail;
  if (Array.isArray(data.detail)) {
    return data.detail.map((e) => {
      const field = (e.loc || []).slice(-1)[0];
      const msg = (e.msg || "").replace(/^Value error, /, "");
      return field && field !== "body" ? `${prettyField(field)}: ${msg}` : msg;
    }).join(" · ");
  }
  return "Something went wrong. Please try again.";
}

function prettyField(f) {
  return f.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
}

// Downloads (CSV, calendar) need the token too, so fetch them and save as a file
async function downloadFile(path, filename) {
  const token = localStorage.getItem(TOKEN_KEY);
  const res = await fetch(path, { headers: token ? { Authorization: "Bearer " + token } : {} });
  if (!res.ok) { toast("Could not download the file.", "error"); return; }
  const url = URL.createObjectURL(await res.blob());
  const a = Object.assign(document.createElement("a"), { href: url, download: filename });
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
}

/* ── 2. Session ─────────────────────────────────────────────── */
function currentUser() {
  try { return JSON.parse(localStorage.getItem(USER_KEY)); } catch { return null; }
}

function saveSession(token, user) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

async function logout() {
  try { await api("/api/auth/logout", { method: "POST" }); } catch {}
  clearSession();
  window.location.href = "index.html";
}

// Pages that need a login call this first
function requireLogin(role) {
  const user = currentUser();
  if (!user) {
    window.location.href = "login.html?next=" + encodeURIComponent(location.pathname.split("/").pop() + location.search);
    return null;
  }
  if (role && user.role !== role) {
    window.location.href = "index.html";
    return null;
  }
  return user;
}

/* ── 3. Navbar + footer ─────────────────────────────────────── */
function renderLayout() {
  const user = currentUser();
  const page = document.body.dataset.page;
  const link = (href, label, key, extra = "") =>
    `<li><a href="${href}" class="${page === key ? "active" : ""} ${extra}">${label}</a></li>`;

  let links = link("index.html", "Browse", "browse");
  if (user) {
    links += link("announcements.html", "Announcements", "announcements");
    links += link("placements.html", "Placements", "placements");
    if (user.role === "student") links += link("saved.html", "Saved", "saved");
    if (user.role === "admin") links += link("post-opportunity.html", "Post", "post");
    const firstName = user.name.replace(/^(Dr|Prof|Mr|Mrs|Ms)\.?\s+/i, "").split(" ")[0];
    links += link("profile.html", esc(firstName), "profile", "nav-user");
    links += `<li><button type="button" class="nav-logout" id="logoutBtn">Log out</button></li>`;
  } else {
    links += link("login.html", "Log in", "login");
    links += `<li><a href="signup.html" class="btn-primary ${page === "signup" ? "active" : ""}">Sign Up</a></li>`;
  }

  document.getElementById("site-header").innerHTML = `
    <nav class="navbar">
      <a href="index.html" class="nav-logo">OpporTune</a>
      <button class="nav-toggle" type="button" aria-label="Menu" id="navToggle">Menu</button>
      <ul class="nav-links" id="navLinks">${links}</ul>
    </nav>`;
  document.getElementById("site-footer").innerHTML =
    `<p>OpporTune · Campus Opportunities Hub. One place for every campus update.</p>`;

  const btn = document.getElementById("logoutBtn");
  if (btn) btn.addEventListener("click", logout);
  document.getElementById("navToggle").addEventListener("click", () =>
    document.getElementById("navLinks").classList.toggle("nav-links--open"));
}

// Keep the stored user fresh (year of study changes, account disabled, etc.)
async function refreshUser() {
  if (!localStorage.getItem(TOKEN_KEY)) return;
  try {
    const user = await api("/api/auth/me");
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  } catch {
    clearSession();
  }
}

/* ── 4. Helpers ─────────────────────────────────────────────── */
function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function formatDate(iso) {
  if (!iso) return "";
  const d = new Date(iso.length === 10 ? iso + "T00:00:00" : iso.replace(" ", "T") + "Z");
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

function daysLeft(iso) {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  return Math.round((new Date(iso + "T00:00:00") - today) / 86400000);
}

function deadlineText(iso) {
  const n = daysLeft(iso);
  if (n < 0) return "Closed";
  if (n === 0) return "Closes today";
  if (n === 1) return "Closes tomorrow";
  return `${n} days left`;
}

function categoryBadge(cat) {
  return `<span class="badge badge--${esc(cat)}">${esc(cat)}</span>`;
}

function param(name) {
  return new URLSearchParams(location.search).get(name);
}

function toast(message, type = "success") {
  let box = document.getElementById("toast");
  if (!box) {
    box = document.createElement("div");
    box.id = "toast";
    document.body.appendChild(box);
  }
  box.textContent = message;
  box.className = "toast toast--" + type + " toast--show";
  clearTimeout(box._timer);
  box._timer = setTimeout(() => box.classList.remove("toast--show"), 3200);
}

function showFormError(el, message) {
  el.textContent = message || "";
  el.hidden = !message;
}

document.addEventListener("DOMContentLoaded", renderLayout);
