/* Placements: final-year students see only drives they're eligible for and apply in-app;
   admins post drives, see applicants and download them as CSV. */

function eligibilityText(d) {
  const progs = d.programme_list.length ? d.programme_list.join(", ") : "All programmes";
  const depts = d.department_list.length ? d.department_list.join(", ") : "all departments";
  return `${progs} · ${depts}${d.min_cgpa ? ` · CGPA ${d.min_cgpa}+` : ""}`;
}

function driveHeader(d) {
  return `
    <div class="drive-head">
      <div>
        <h3>${esc(d.company)}</h3>
        <p class="drive-role">${esc(d.role)}${d.location ? " · " + esc(d.location) : ""}</p>
      </div>
      <span class="drive-ctc">${esc(d.ctc)}</span>
    </div>
    <p class="drive-desc">${esc(d.description)}</p>
    <p class="drive-meta">
      <span>Apply by ${formatDate(d.deadline)} (${deadlineText(d.deadline)})</span>
      <span>Eligibility: ${esc(eligibilityText(d))}</span>
    </p>`;
}

function studentDrive(d) {
  let action;
  if (d.applied) {
    action = `<span class="status-pill status-pill--ok">Applied on ${formatDate(d.applied_at)}</span>
      ${d.closed ? "" : `<button type="button" class="btn-secondary" data-withdraw="${d.id}">Withdraw</button>`}`;
  } else if (d.closed) {
    action = `<span class="status-pill">Applications closed</span>`;
  } else {
    action = `
      <form class="apply-form" data-apply="${d.id}" novalidate>
        <input type="url" name="resume_link" placeholder="Resume link (https://…)" required />
        <input type="text" name="note" placeholder="Note (optional)" maxlength="500" />
        <button type="submit" class="btn-primary">Apply</button>
      </form>`;
  }
  return `
    <article class="drive-card">
      ${driveHeader(d)}
      <div class="drive-actions">
        ${action}
        <button type="button" class="btn-secondary" data-cal="${d.id}">Add to calendar</button>
      </div>
    </article>`;
}

function adminDrive(d, user) {
  const own = d.posted_by === user.id;
  return `
    <article class="drive-card">
      ${driveHeader(d)}
      <div class="drive-actions">
        <span class="status-pill">${d.applicants} applicant${d.applicants === 1 ? "" : "s"}</span>
        <button type="button" class="btn-secondary" data-applicants="${d.id}">View applicants</button>
        <button type="button" class="btn-secondary" data-csv="${d.id}" data-name="${esc(d.company)}">Download CSV</button>
        ${own ? `<button type="button" class="link-danger" data-delete="${d.id}">Delete</button>` : ""}
      </div>
      <div class="applicants" id="applicants-${d.id}" hidden></div>
    </article>`;
}

async function loadDrives(user) {
  const list = document.getElementById("driveList");
  try {
    const res = await api("/api/placements");
    if (res.access === "locked") {
      list.innerHTML = `<div class="empty-state"><h2>Placements aren't open for you yet</h2>
        <p>${esc(res.message)} Until then, internships and hackathons on the Browse page are a great way to prepare.</p>
        <a class="btn-outline" href="index.html">Browse opportunities</a></div>`;
      return;
    }
    if (!res.drives.length) {
      list.innerHTML = `<div class="empty-state"><h2>No drives right now</h2>
        <p>${res.access === "admin" ? "Post the first drive above." : "No current drive matches your programme, department and CGPA."}</p></div>`;
      return;
    }
    list.innerHTML = res.drives.map((d) => res.access === "admin" ? adminDrive(d, user) : studentDrive(d)).join("");
  } catch (err) {
    list.innerHTML = `<div class="empty-state"><h2>Couldn't load placements</h2><p>${esc(err.message)}</p></div>`;
  }
}

async function showApplicants(id) {
  const box = document.getElementById("applicants-" + id);
  if (!box.hidden) { box.hidden = true; return; }
  box.hidden = false;
  box.innerHTML = `<p class="loading">Loading…</p>`;
  try {
    const { applicants } = await api(`/api/placements/${id}/applications`);
    box.innerHTML = applicants.length ? `
      <div class="table-wrap"><table>
        <thead><tr><th>Name</th><th>Roll no</th><th>Programme</th><th>CGPA</th><th>Resume</th><th>Applied</th></tr></thead>
        <tbody>${applicants.map((a) => `<tr>
          <td>${esc(a.name)}</td><td>${esc(a.roll_no)}</td><td>${esc(a.programme)} ${esc(a.department)}</td>
          <td>${a.cgpa}</td><td><a class="text-link" href="${esc(a.resume_link)}" target="_blank" rel="noopener">Open</a></td>
          <td>${formatDate(a.applied_at)}</td></tr>`).join("")}</tbody>
      </table></div>` : `<p class="muted">No applications yet.</p>`;
  } catch (err) { box.innerHTML = `<p class="form-error">${esc(err.message)}</p>`; }
}

function checkbox(name, value) {
  return `<label class="check"><input type="checkbox" name="${name}" value="${esc(value)}" /> ${esc(value)}</label>`;
}

document.addEventListener("DOMContentLoaded", async () => {
  if (!requireLogin()) return;
  await refreshUser();
  renderLayout();
  const user = currentUser();
  if (!user) return;
  const list = document.getElementById("driveList");

  if (user.role === "student") {
    document.getElementById("heroText").textContent = user.is_final_year
      ? `Drives open to ${user.programme} ${user.department} students with your CGPA. Apply right here.`
      : "Placement drives open in your final year.";
  } else {
    document.getElementById("heroText").textContent = "Post company visits and collect applications in one place.";
    const meta = await api("/api/meta");
    document.getElementById("drivePanel").hidden = false;
    document.getElementById("progChecks").innerHTML = Object.keys(meta.programmes).map((p) => checkbox("programmes", p)).join("");
    document.getElementById("deptChecks").innerHTML = Object.values(meta.programmes).flat().map((d) => checkbox("departments", d)).join("");
    const form = document.getElementById("driveForm");
    const errorBox = document.getElementById("formError");
    form.deadline.min = new Date().toISOString().slice(0, 10);

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const checked = (name) => [...form.querySelectorAll(`input[name="${name}"]:checked`)].map((c) => c.value);
      const data = {
        company: form.company.value.trim(), role: form.role.value.trim(), ctc: form.ctc.value.trim(),
        location: form.location.value.trim(), description: form.description.value.trim(),
        deadline: form.deadline.value, min_cgpa: Number(form.min_cgpa.value || 0),
        programmes: checked("programmes"), departments: checked("departments"),
      };
      let problem = "";
      if (!data.company || !data.role || !data.ctc) problem = "Company, role and CTC are required.";
      else if (data.description.length < 20) problem = "Add the selection process (at least 20 characters).";
      else if (!data.deadline || daysLeft(data.deadline) < 0) problem = "Choose a deadline that hasn't passed.";
      else if (data.min_cgpa < 0 || data.min_cgpa > 10) problem = "Minimum CGPA must be between 0 and 10.";
      if (problem) { showFormError(errorBox, problem); return; }
      showFormError(errorBox, "");
      try {
        await api("/api/placements", { method: "POST", body: data });
        form.reset();
        toast("Placement drive published");
        loadDrives(user);
      } catch (err) { showFormError(errorBox, err.message); }
    });
  }

  // Apply forms are inside the list, so listen on the list
  list.addEventListener("submit", async (e) => {
    const form = e.target.closest("[data-apply]");
    if (!form) return;
    e.preventDefault();
    const resume = form.resume_link.value.trim();
    if (!/^https?:\/\/\S+\.\S+/.test(resume)) { toast("Add a valid resume link starting with https://", "error"); return; }
    try {
      await api(`/api/placements/${form.dataset.apply}/apply`, { method: "POST", body: { resume_link: resume, note: form.note.value } });
      toast("Application submitted");
      loadDrives(user);
    } catch (err) { toast(err.message, "error"); }
  });

  list.addEventListener("click", async (e) => {
    const t = e.target.closest("button");
    if (!t) return;
    if (t.dataset.cal) downloadFile(`/api/placements/${t.dataset.cal}/calendar.ics`, `drive-${t.dataset.cal}.ics`);
    if (t.dataset.applicants) showApplicants(t.dataset.applicants);
    if (t.dataset.csv) downloadFile(`/api/placements/${t.dataset.csv}/applications.csv`, `${t.dataset.name}-applicants.csv`);
    if (t.dataset.withdraw) {
      try { await api(`/api/placements/${t.dataset.withdraw}/apply`, { method: "DELETE" }); toast("Application withdrawn"); loadDrives(user); }
      catch (err) { toast(err.message, "error"); }
    }
    if (t.dataset.delete) {
      if (t.dataset.confirm !== "yes") { t.dataset.confirm = "yes"; t.textContent = "Click again to delete"; return; }
      try { await api(`/api/placements/${t.dataset.delete}`, { method: "DELETE" }); toast("Drive deleted"); loadDrives(user); }
      catch (err) { toast(err.message, "error"); }
    }
  });

  loadDrives(user);
});
