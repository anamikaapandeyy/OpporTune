/* Browse page: load opportunities from the API with filters, search and sorting. */

const state = { category: "", q: "", postedBy: "", sort: "deadline" };
let searchTimer = null;

// Card markup, shared with the Saved page
function opportunityCard(o) {
  const user = currentUser();
  const left = daysLeft(o.deadline);
  const closingSoon = left >= 0 && left <= 7;
  const saveBtn = user && user.role === "student"
    ? `<button type="button" class="btn-save ${o.saved ? "btn-save--on" : ""}" data-save="${o.id}">
         ${o.saved ? "Saved" : "Save"}</button>`
    : "";
  return `
    <article class="opportunity-card">
      <div class="card-header">
        ${categoryBadge(o.category)}
        <span class="card-date ${closingSoon ? "card-date--soon" : ""}">${closingSoon ? deadlineText(o.deadline) : "Apply by " + formatDate(o.deadline)}</span>
      </div>
      <div class="card-body">
        <h3 class="card-title">${esc(o.title)}</h3>
        <p class="card-org">${esc(o.organizer)}</p>
        <p class="card-description">${esc(o.description)}</p>
      </div>
      <p class="card-stats">Posted by ${esc(o.poster_unit)} · ${o.views} views · ${o.saves} saves${o.applications !== undefined ? ` · ${o.applications} applications` : ""}</p>
      <div class="card-footer">
        <span class="card-meta">${esc(o.location || "Location not specified")}</span>
        <div class="card-actions">
          ${o.applied ? `<span class="status-pill status-pill--ok">Applied</span>` : saveBtn}
          <a href="opportunity-details.html?id=${o.id}" class="btn-outline">View Details</a>
        </div>
      </div>
    </article>`;
}

// Save / unsave from any card; works for whichever grid contains the button
async function toggleSave(btn, onChange) {
  const id = btn.dataset.save;
  const saving = !btn.classList.contains("btn-save--on");
  btn.disabled = true;
  try {
    await api(`/api/opportunities/${id}/bookmark`, { method: saving ? "POST" : "DELETE" });
    btn.classList.toggle("btn-save--on", saving);
    btn.textContent = saving ? "Saved" : "Save";
    toast(saving ? "Saved to your list" : "Removed from saved");
    if (onChange) onChange(saving);
  } catch (err) {
    toast(err.message, "error");
  } finally {
    btn.disabled = false;
  }
}

async function loadOpportunities() {
  const grid = document.getElementById("listings");
  const params = new URLSearchParams({ sort: state.sort });
  if (state.category) params.set("category", state.category);
  if (state.q) params.set("q", state.q);
  if (state.postedBy) params.set("posted_by", state.postedBy);

  try {
    const items = await api("/api/opportunities?" + params);
    document.getElementById("resultsCount").textContent =
      `${items.length} open ${items.length === 1 ? "opportunity" : "opportunities"}`;
    grid.innerHTML = items.length
      ? items.map(opportunityCard).join("")
      : `<div class="empty-state"><h2>No opportunities found</h2><p>Try another category or search term.</p></div>`;
  } catch (err) {
    grid.innerHTML = `<div class="empty-state"><h2>Couldn't load opportunities</h2><p>${esc(err.message)}</p></div>`;
  }
}

async function loadPosters() {
  try {
    const posters = await api("/api/opportunities/posters");
    document.getElementById("postedBy").innerHTML += posters
      .map((p) => `<option value="${p.id}">${esc(p.unit)}</option>`).join("");
  } catch {}
}

document.addEventListener("DOMContentLoaded", async () => {
  if (document.body.dataset.page !== "browse") return;   // card helpers are reused on other pages

  document.getElementById("filters").addEventListener("click", (e) => {
    const btn = e.target.closest(".filter-btn");
    if (!btn) return;
    document.querySelectorAll(".filter-btn").forEach((b) => b.classList.remove("filter-btn--active"));
    btn.classList.add("filter-btn--active");
    state.category = btn.dataset.filter;
    loadOpportunities();
  });

  document.getElementById("search").addEventListener("input", (e) => {
    clearTimeout(searchTimer);   // wait until the user stops typing
    searchTimer = setTimeout(() => { state.q = e.target.value.trim(); loadOpportunities(); }, 300);
  });
  document.getElementById("postedBy").addEventListener("change", (e) => { state.postedBy = e.target.value; loadOpportunities(); });
  document.getElementById("sort").addEventListener("change", (e) => { state.sort = e.target.value; loadOpportunities(); });

  document.getElementById("listings").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-save]");
    if (btn) toggleSave(btn);
  });

  await refreshUser();
  renderLayout();
  loadPosters();
  loadOpportunities();
});
