/* Student sign-up: programme → department dropdowns, admission year → year of study preview. */

let META = null;

function fillDepartments() {
  const programme = document.getElementById("su-programme").value;
  document.getElementById("su-department").innerHTML = META.programmes[programme]
    .map((d) => `<option value="${esc(d)}">${esc(d)}</option>`).join("");
  fillYears();
}

// Only admission years for students who are still studying can be chosen
function fillYears() {
  const programme = document.getElementById("su-programme").value;
  const duration = META.durations[programme];
  const start = META.academic_year_start;
  const select = document.getElementById("su-year");
  const options = [];
  for (let y = start; y > start - duration; y--) options.push(`<option value="${y}">${y}</option>`);
  select.innerHTML = options.join("");
  updateHint();
}

function updateHint() {
  const programme = document.getElementById("su-programme").value;
  const admission = Number(document.getElementById("su-year").value);
  const year = META.academic_year_start - admission + 1;
  const duration = META.durations[programme];
  document.getElementById("yearHint").textContent =
    `You'll be registered as year ${year} of ${duration}` +
    (year === duration ? " (final year, so placements will be open to you)." : ".") +
    ` Your account stays active until ${admission + duration}.`;
}

document.addEventListener("DOMContentLoaded", async () => {
  if (currentUser()) { window.location.href = "index.html"; return; }
  const form = document.getElementById("signupForm");
  const errorBox = document.getElementById("formError");

  META = await api("/api/meta");
  document.getElementById("su-programme").innerHTML = Object.keys(META.programmes)
    .map((p) => `<option value="${esc(p)}">${esc(p)}</option>`).join("");
  fillDepartments();
  document.getElementById("su-programme").addEventListener("change", fillDepartments);
  document.getElementById("su-year").addEventListener("change", updateHint);

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const data = {
      name: form.name.value.trim(),
      roll_no: form.roll_no.value.trim(),
      email: form.email.value.trim(),
      programme: form.programme.value,
      department: form.department.value,
      admission_year: Number(form.admission_year.value),
      cgpa: Number(form.cgpa.value),
      password: form.password.value,
    };

    let problem = "";
    if (data.name.length < 2) problem = "Enter your full name.";
    else if (!/^[A-Za-z0-9]{6,15}$/.test(data.roll_no)) problem = "Roll number must be 6-15 letters or digits.";
    else if (!/^\S+@\S+\.\S+$/.test(data.email)) problem = "Enter a valid email address.";
    else if (form.cgpa.value === "" || data.cgpa < 0 || data.cgpa > 10) problem = "CGPA must be between 0 and 10.";
    else if (data.password.length < 8) problem = "Password must be at least 8 characters.";
    else if (data.password !== form.confirm.value) problem = "Passwords don't match.";
    if (problem) { showFormError(errorBox, problem); return; }

    const btn = document.getElementById("signupBtn");
    btn.disabled = true;
    try {
      const res = await api("/api/auth/signup", { method: "POST", body: data });
      saveSession(res.token, res.user);
      window.location.href = "announcements.html";
    } catch (err) {
      showFormError(errorBox, err.message);
      btn.disabled = false;
    }
  });
});
