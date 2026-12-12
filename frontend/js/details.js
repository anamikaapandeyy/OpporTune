/* Opportunity details: loaded by ?id= from the URL.
   Students apply here with an in-app form; the admin who posted it sees the applicants. */

function infoRow(label, value) {
  return value ? `<li class="quick-info-item"><span class="info-label">${label}</span>
    <span class="info-value">${esc(value)}</span></li>` : "";
}

// What a student sees in the "Apply" section, depending on their status
function applySection(o, user) {
  const closed = daysLeft(o.deadline) < 0;
  if (!user) {
    return `<p>Students apply directly on OpporTune.
      <a class="text-link" href="login.html?next=${encodeURIComponent("opportunity-details.html?id=" + o.id)}">Log in to apply</a>.</p>`;
  }
  if (user.role !== "student") return "";
  if (o.applied) {
    return `<div class="applied-box">
        <span class="status-pill status-pill--ok">Applied on ${formatDate(o.applied_at)}</span>
        <p>The organiser has your details. You'll hear from them directly.</p>
        ${closed ? "" : `<button type="button" class="btn-secondary" id="withdrawBtn">Withdraw application</button>`}
      </div>`;
  }
  if (closed) return `<p class="muted">Applications for this opportunity have closed.</p>`;

  const isHackathon = o.category === "hackathon";
  const isInternship = o.category === "internship";
  return `
    <div class="applying-as">
      <p class="applying-title">Your details (sent with this application)</p>
      <dl class="applying-grid">
        <div><dt>Name</dt><dd>${esc(user.name)}</dd></div>
        <div><dt>Roll no</dt><dd>${esc(user.roll_no)}</dd></div>
        <div><dt>Year</dt><dd>Year ${user.year_of_study}</dd></div>
        <div><dt>Programme</dt><dd>${esc(user.programme)} ${esc(user.department)}</dd></div>
        <div><dt>CGPA</dt><dd>${user.cgpa}</dd></div>
        <div class="applying-wide"><dt>Email</dt><dd>${esc(user.email)}</dd></div>
      </dl>
      <p class="applying-note">These come from your profile and can't be edited here.</p>
    </div>
    <form id="applyForm" class="apply-panel-form" novalidate>
      <p class="form-error" id="applyError" hidden></p>
      <div class="form-row">
        <div class="form-group">
          <label for="ap-phone">Mobile number <span class="required">*</span></label>
          <input type="tel" id="ap-phone" name="phone" placeholder="10-digit mobile number" required />
        </div>
        <div class="form-group">
          <label for="ap-resume">Resume link ${isInternship ? '<span class="required">*</span>' : "(optional)"}</label>
          <input type="url" id="ap-resume" name="resume_link" placeholder="https://drive.google.com/…" />
        </div>
      </div>
      ${isHackathon ? `
      <div class="form-row">
        <div class="form-group">
          <label for="ap-team">Team name <span class="required">*</span></label>
          <input type="text" id="ap-team" name="team_name" maxlength="60" placeholder="e.g. Code Crusaders" />
        </div>
        <div class="form-group">
          <label for="ap-size">Team size <span class="required">*</span></label>
          <input type="number" id="ap-size" name="team_size" min="1" max="10" placeholder="e.g. 3" />
        </div>
      </div>` : ""}
      <div class="form-group">
        <label for="ap-message">${isInternship ? "Why are you a good fit?" : "Anything the organiser should know?"} (optional)</label>
        <textarea id="ap-message" name="message" rows="3" maxlength="1000"></textarea>
      </div>
      <div class="form-actions">
        <button type="submit" class="btn-primary" id="applySubmit">Submit application</button>
      </div>
    </form>`;
}

async function loadApplicants(o) {
  const box = document.getElementById("applicants");
  try {
    const rows = await api(`/api/opportunities/${o.id}/applications`);
    document.getElementById("appCount").textContent = rows.length;
    if (!rows.length) { box.innerHTML = `<p class="muted">No applications yet.</p>`; return; }
    const isHackathon = o.category === "hackathon";
    box.innerHTML = `
      <div class="table-wrap"><table>
        <thead><tr><th>Name</th><th>Roll no</th><th>Programme</th><th>Year</th><th>CGPA</th><th>Phone</th>
          ${isHackathon ? "<th>Team</th>" : "<th>Resume</th>"}<th>Message</th><th>Applied</th></tr></thead>
        <tbody>${rows.map((a) => `<tr>
          <td>${esc(a.name)}<br><span class="muted small-cell">${esc(a.email)}</span></td>
          <td>${esc(a.roll_no)}</td><td>${esc(a.programme)} ${esc(a.department)}</td>
          <td>${a.year_of_study}</td><td>${a.cgpa}</td><td>${esc(a.phone)}</td>
          ${isHackathon
            ? `<td>${esc(a.team_name || "")}${a.team_size ? ` (${a.team_size})` : ""}</td>`
            : `<td>${a.resume_link ? `<a class="text-link" href="${esc(a.resume_link)}" target="_blank" rel="noopener">Open</a>` : "–"}</td>`}
          <td class="message-cell">${esc(a.message || "")}</td><td>${formatDate(a.applied_at)}</td></tr>`).join("")}
        </tbody></table></div>`;
  } catch (err) {
    box.innerHTML = `<p class="form-error">${esc(err.message)}</p>`;
  }
}

function renderDetails(o) {
  const user = currentUser();
  const isOwner = user && user.role === "admin" && user.id === o.posted_by;
  const isStudent = user && user.role === "student";
  document.title = `${o.title} | OpporTune`;
  document.getElementById("crumb").textContent = o.title;

  const paragraphs = o.description.split(/\n+/).map((p) => `<p>${esc(p)}</p>`).join("");
  let cta = "";
  if (isStudent && !o.applied && daysLeft(o.deadline) >= 0) cta = `<a href="#apply" class="btn-apply">Apply Now →</a>`;
  else if (isStudent && o.applied) cta = `<span class="btn-apply btn-apply--done">Applied</span>`;
  else if (!user) cta = `<a href="#apply" class="btn-apply">Apply Now →</a>`;

  document.getElementById("details").innerHTML = `
    <section class="details-main">
      ${categoryBadge(o.category)}
      <h1 class="details-title">${esc(o.title)}</h1>
      <div class="details-meta">
        <span class="meta-item"><strong>Organiser:</strong> ${esc(o.organizer)}</span>
        <span class="meta-sep">·</span>
        <span class="meta-item"><strong>Posted by:</strong>
          <a class="text-link" href="admin.html?id=${o.posted_by}">${esc(o.poster_name)}, ${esc(o.poster_unit)}</a></span>
        <span class="meta-sep">·</span>
        <span class="meta-item"><strong>Posted on:</strong> ${formatDate(o.created_at)}</span>
      </div>
      <section class="details-description">
        <h2>About This Opportunity</h2>
        ${paragraphs}
      </section>
      <p class="card-stats">${o.views} views · ${o.saves} saves${isOwner ? ` · ${o.applications} applications` : ""}</p>

      ${isOwner ? "" : `
        <section class="panel apply-panel" id="apply">
          <h2 class="panel-title">Apply</h2>
          ${applySection(o, user)}
        </section>`}
    </section>

    <aside class="details-sidebar">
      ${cta}
      <div class="quick-info-card">
        <h3>Quick Info</h3>
        <ul class="quick-info-list">
          ${infoRow("Deadline", `${formatDate(o.deadline)} (${deadlineText(o.deadline)})`)}
          ${infoRow("Location", o.location)}
          ${infoRow("Stipend / Prize", o.stipend)}
          ${infoRow("Eligibility", o.eligibility)}
        </ul>
        ${o.link ? `<a class="text-link official-link" href="${esc(o.link)}" target="_blank" rel="noopener">Official page ↗</a>` : ""}
      </div>
      <div class="sidebar-actions">
        ${isStudent ? `<button class="btn-secondary btn-full ${o.saved ? "btn-save--on" : ""}" type="button" id="saveBtn">${o.saved ? "Saved" : "Save"}</button>` : ""}
        <button class="btn-secondary btn-full" type="button" id="calBtn">Add deadline to calendar</button>
        <button class="btn-secondary btn-full" type="button" id="shareBtn">Copy link</button>
        ${isOwner ? `
          <a class="btn-secondary btn-full" href="post-opportunity.html?edit=${o.id}">Edit</a>
          <button class="btn-secondary btn-full btn-danger" type="button" id="deleteBtn">Delete</button>` : ""}
      </div>
    </aside>

    ${isOwner ? `
      <section class="panel apply-panel details-full">
        <div class="panel-head">
          <h2 class="panel-title">Applications (<span id="appCount">${o.applications}</span>)</h2>
          <button type="button" class="btn-secondary" id="csvBtn">Download CSV</button>
        </div>
        <div id="applicants"><p class="loading">Loading…</p></div>
      </section>` : ""}`;

  bindActions(o, isOwner);
}

function bindActions(o, isOwner) {
  document.getElementById("calBtn").addEventListener("click", () =>
    downloadFile(`/api/opportunities/${o.id}/calendar.ics`, `deadline-${o.id}.ics`));

  document.getElementById("shareBtn").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(location.href); toast("Link copied"); }
    catch { toast("Copy this page's address from the browser bar.", "error"); }
  });

  const saveBtn = document.getElementById("saveBtn");
  if (saveBtn) saveBtn.addEventListener("click", async () => {
    const saving = !saveBtn.classList.contains("btn-save--on");
    try {
      await api(`/api/opportunities/${o.id}/bookmark`, { method: saving ? "POST" : "DELETE" });
      saveBtn.classList.toggle("btn-save--on", saving);
      saveBtn.textContent = saving ? "Saved" : "Save";
      toast(saving ? "Saved to your list" : "Removed from saved");
    } catch (err) { toast(err.message, "error"); }
  });

  const form = document.getElementById("applyForm");
  if (form) form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const errorBox = document.getElementById("applyError");
    const data = {
      phone: form.phone.value.trim(),
      resume_link: form.resume_link.value.trim() || null,
      message: form.message.value.trim(),
    };
    if (form.team_name) {
      data.team_name = form.team_name.value.trim();
      data.team_size = form.team_size.value ? Number(form.team_size.value) : null;
    }

    let problem = "";
    if (!/^(\+91)?[6-9]\d{9}$/.test(data.phone.replace(/[\s-]/g, ""))) problem = "Enter a valid 10-digit mobile number.";
    else if (o.category === "internship" && !data.resume_link) problem = "A resume link is required for internships.";
    else if (data.resume_link && !/^https?:\/\/\S+\.\S+/.test(data.resume_link)) problem = "Resume link should start with https://";
    else if (form.team_name && (!data.team_name || !data.team_size)) problem = "Add your team name and team size.";
    else if (form.team_name && (data.team_size < 1 || data.team_size > 10)) problem = "Team size must be between 1 and 10.";
    if (problem) { showFormError(errorBox, problem); return; }

    document.getElementById("applySubmit").disabled = true;
    try {
      await api(`/api/opportunities/${o.id}/apply`, { method: "POST", body: data });
      toast("Application submitted");
      load();
    } catch (err) {
      showFormError(errorBox, err.message);
      document.getElementById("applySubmit").disabled = false;
    }
  });

  const withdrawBtn = document.getElementById("withdrawBtn");
  if (withdrawBtn) withdrawBtn.addEventListener("click", async () => {
    if (withdrawBtn.dataset.confirm !== "yes") {
      withdrawBtn.dataset.confirm = "yes"; withdrawBtn.textContent = "Click again to withdraw"; return;
    }
    try { await api(`/api/opportunities/${o.id}/apply`, { method: "DELETE" }); toast("Application withdrawn"); load(); }
    catch (err) { toast(err.message, "error"); }
  });

  if (isOwner) {
    loadApplicants(o);
    document.getElementById("csvBtn").addEventListener("click", () =>
      downloadFile(`/api/opportunities/${o.id}/applications.csv`, `applicants-${o.id}.csv`));
  }

  const deleteBtn = document.getElementById("deleteBtn");
  if (deleteBtn) deleteBtn.addEventListener("click", async () => {
    if (deleteBtn.dataset.confirm !== "yes") {           // second click confirms, no browser pop-up
      deleteBtn.dataset.confirm = "yes";
      deleteBtn.textContent = "Click again to delete";
      return;
    }
    try {
      await api(`/api/opportunities/${o.id}`, { method: "DELETE" });
      window.location.href = "index.html";
    } catch (err) { toast(err.message, "error"); }
  });
}

async function load() {
  const id = param("id");
  const box = document.getElementById("details");
  if (!id) { box.innerHTML = `<div class="empty-state"><h2>No opportunity selected</h2></div>`; return; }
  try {
    renderDetails(await api(`/api/opportunities/${id}`));
  } catch (err) {
    box.innerHTML = `<div class="empty-state"><h2>Opportunity not found</h2><p>${esc(err.message)}</p>
      <a class="btn-outline" href="index.html">Back to Browse</a></div>`;
  }
}

document.addEventListener("DOMContentLoaded", async () => {
  await refreshUser();
  renderLayout();
  load();
});