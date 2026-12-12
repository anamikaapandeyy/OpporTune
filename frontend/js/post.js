/* Post or edit an opportunity (verified admins only). ?edit=<id> loads an existing post. */

const FIELDS = ["title", "organizer", "description", "category", "deadline", "location", "stipend", "eligibility", "link"];

function field(name) {
  return document.querySelector(`#oppForm [name="${name}"]`);
}

// Check the form in the browser first, so the user gets instant feedback
function validate(data) {
  if (data.title.length < 4) return "Title should be at least 4 characters.";
  if (data.organizer.length < 2) return "Add the organiser or company.";
  if (data.description.length < 20) return "Description should be at least 20 characters.";
  if (!data.category) return "Choose a category.";
  if (!data.deadline) return "Choose a deadline.";
  if (daysLeft(data.deadline) < 0) return "The deadline can't be in the past.";
  if (data.link && !/^https?:\/\/\S+\.\S+/.test(data.link)) return "The official page link should start with http:// or https://";
  return "";
}

document.addEventListener("DOMContentLoaded", async () => {
  const user = requireLogin("admin");
  if (!user) return;

  const form = document.getElementById("oppForm");
  const errorBox = document.getElementById("formError");
  const editId = param("edit");
  field("deadline").min = new Date().toISOString().slice(0, 10);

  if (editId) {
    document.getElementById("formTitle").textContent = "Edit Opportunity";
    document.getElementById("submitBtn").textContent = "Save Changes";
    try {
      const o = await api(`/api/opportunities/${editId}`);
      if (o.posted_by !== user.id) { window.location.href = `opportunity-details.html?id=${editId}`; return; }
      FIELDS.forEach((f) => { if (field(f)) field(f).value = o[f] ?? ""; });
    } catch (err) {
      showFormError(errorBox, err.message);
    }
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const data = {};
    FIELDS.forEach((f) => { data[f] = (field(f).value || "").trim(); });
    if (!data.link) data.link = null;   // optional

    const problem = validate(data);
    if (problem) { showFormError(errorBox, problem); return; }
    showFormError(errorBox, "");

    const btn = document.getElementById("submitBtn");
    btn.disabled = true;
    try {
      const res = await api(editId ? `/api/opportunities/${editId}` : "/api/opportunities",
                            { method: editId ? "PUT" : "POST", body: data });
      window.location.href = `opportunity-details.html?id=${res.id}`;
    } catch (err) {
      showFormError(errorBox, err.message);
      btn.disabled = false;
    }
  });
});
