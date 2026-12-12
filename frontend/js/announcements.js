/* Announcements: students see only notices for their department and year; admins see all and post. */

function audienceText(a) {
  const depts = a.department_list.length ? a.department_list.join(", ") : "All departments";
  const years = a.year_list.length ? "Year " + a.year_list.join(", ") : "all years";
  return `${depts} · ${years}`;
}

function announcementCard(a, user) {
  const own = user.role === "admin" && a.posted_by === user.id;
  return `
    <article class="ann-card">
      <div class="ann-head">
        <h3>${esc(a.title)}</h3>
        <span class="ann-date">${formatDate(a.created_at)}</span>
      </div>
      <p class="ann-body">${esc(a.body)}</p>
      <div class="ann-foot">
        <span>From <a class="text-link" href="admin.html?id=${a.posted_by}">${esc(a.poster_unit)}</a></span>
        <span class="audience">For: ${esc(audienceText(a))}</span>
        ${own ? `<button type="button" class="link-danger" data-delete="${a.id}">Delete</button>` : ""}
      </div>
    </article>`;
}

async function loadAnnouncements(user) {
  const list = document.getElementById("annList");
  const params = new URLSearchParams();
  if (user.role === "admin") {
    const d = document.getElementById("filterDept").value;
    const y = document.getElementById("filterYear").value;
    if (d) params.set("department", d);
    if (y) params.set("year", y);
  }
  try {
    const items = await api("/api/announcements?" + params);
    list.innerHTML = items.length
      ? items.map((a) => announcementCard(a, user)).join("")
      : `<div class="empty-state"><h2>No announcements</h2><p>Nothing has been posted for this group yet.</p></div>`;
  } catch (err) {
    list.innerHTML = `<div class="empty-state"><h2>Couldn't load announcements</h2><p>${esc(err.message)}</p></div>`;
  }
}

function checkbox(name, value, label) {
  return `<label class="check"><input type="checkbox" name="${name}" value="${esc(value)}" /> ${esc(label)}</label>`;
}

document.addEventListener("DOMContentLoaded", async () => {
  if (!requireLogin()) return;
  await refreshUser();
  renderLayout();
  const user = currentUser();
  if (!user) return;

  if (user.role === "student") {
    document.getElementById("heroText").textContent =
      `Showing notices for ${user.department}, year ${user.year_of_study}. Nothing meant for other groups.`;
  } else {
    document.getElementById("heroText").textContent = "Post notices to exactly the students they're meant for.";
    const meta = await api("/api/meta");
    const depts = Object.values(meta.programmes).flat();
    document.getElementById("postPanel").hidden = false;
    document.getElementById("adminFilters").hidden = false;
    document.getElementById("deptChecks").innerHTML = depts.map((d) => checkbox("departments", d, d)).join("");
    document.getElementById("yearChecks").innerHTML = [1, 2, 3, 4].map((y) => checkbox("years", y, "Year " + y)).join("");
    document.getElementById("filterDept").innerHTML += depts.map((d) => `<option value="${esc(d)}">${esc(d)}</option>`).join("");
    document.getElementById("filterDept").addEventListener("change", () => loadAnnouncements(user));
    document.getElementById("filterYear").addEventListener("change", () => loadAnnouncements(user));

    const form = document.getElementById("annForm");
    const errorBox = document.getElementById("formError");
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const checked = (name) => [...form.querySelectorAll(`input[name="${name}"]:checked`)].map((c) => c.value);
      const data = {
        title: form.title.value.trim(),
        body: form.body.value.trim(),
        departments: checked("departments"),
        years: checked("years").map(Number),
      };
      if (data.title.length < 4) { showFormError(errorBox, "Title should be at least 4 characters."); return; }
      if (data.body.length < 10) { showFormError(errorBox, "Message should be at least 10 characters."); return; }
      showFormError(errorBox, "");
      try {
        await api("/api/announcements", { method: "POST", body: data });
        form.reset();
        toast("Announcement published");
        loadAnnouncements(user);
      } catch (err) { showFormError(errorBox, err.message); }
    });
  }

  document.getElementById("annList").addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-delete]");
    if (!btn) return;
    if (btn.dataset.confirm !== "yes") { btn.dataset.confirm = "yes"; btn.textContent = "Click again to delete"; return; }
    try {
      await api(`/api/announcements/${btn.dataset.delete}`, { method: "DELETE" });
      toast("Announcement deleted");
      loadAnnouncements(user);
    } catch (err) { toast(err.message, "error"); }
  });

  loadAnnouncements(user);
});
