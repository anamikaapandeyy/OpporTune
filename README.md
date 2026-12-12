# OpporTune – Campus Opportunities Hub

In most colleges, important updates are spread across dozens of WhatsApp groups: placement notices, hackathons, exam dates, fee deadlines, club events. Messages get buried, students miss deadlines, and nobody knows which group has the latest version.

OpporTune puts every campus update in one place and shows each student only what applies to them.

- **Opportunities** (hackathons, internships, events) that anyone can browse, filter, search and save, and that students **apply to inside the app**.
- **Announcements** targeted by department and year, so a 2nd-year ECE student never sees a notice meant for final-year CSE.
- **Placements** visible only to final-year students, and only for drives they are eligible for. Students apply inside the app instead of filling forms and emailing resumes.
- **Verified admins**: the placement cell, departments and clubs post with a public profile, so students know every post is genuine.

**Live demo:** https://opportune-w329.onrender.com/
Log in with any demo account on the login page (password: `demo@1234`). The first visit can take about a minute while the free server wakes up.

![Browse page](screenshots/browse.png)

| Announcements for one student (CSE, year 4) | Placement drives that student is eligible for |
|---|---|
| ![Announcements](screenshots/announcements.png) | ![Student placements](screenshots/placements-student.png) |

![Admin view of applicants](screenshots/placements-admin.png)

| A student applying to an internship | The admin who posted it sees every application |
|---|---|
| ![Application form](screenshots/apply-form.png) | ![Applications table](screenshots/admin-applications.png) |

## Features

**Students**
- Register with a roll number, programme, department, admission year and CGPA. Log in with roll number or email.
- Year of study is calculated from the admission year. The account is **disabled automatically when the degree ends**.
- Browse opportunities by category, search, sort by deadline, newest or most saved, and filter by who posted them.
- Save opportunities, see a "closing soon" warning within 7 days, and add any deadline to Google Calendar, Outlook or a phone calendar (.ics file).
- Apply to an opportunity with an in-app form. Profile details (name, roll number, programme, year, CGPA) are attached automatically; the student adds a mobile number, a resume link (required for internships), team name and size (hackathons) and a message. They can withdraw before the deadline and see everything they applied to on their profile.
- See only the announcements meant for their department and year.
- In the final year, see only the placement drives they qualify for (programme, department, minimum CGPA) and apply with a resume link. Withdraw before the deadline if needed.

**Admins (placement cell, departments, clubs)**
- Created and verified by the college, not through public sign-up. Each has a profile page with designation, unit, about and post counts.
- Post, edit and delete their own opportunities, and see every application to them in a table on the opportunity page, with a CSV download.
- Post announcements to chosen departments and years, and filter the list to check who a notice reaches.
- Post placement drives with eligibility rules, view applicants, and download them as a CSV.

## How it works

```mermaid
flowchart LR
    B[Browser: HTML, CSS, JavaScript] -- fetch + login token --> A[FastAPI]
    A --> R{Rules}
    R --> |year of study, graduation| U[(users)]
    R --> |department and year targeting| N[(announcements)]
    R --> |final year + programme + department + CGPA| D[(drives / applications)]
    A --> O[(opportunities / bookmarks)]
```

- **Backend:** FastAPI with SQLite and plain SQL. Every query is parameterised, so user input can never change a query (no SQL injection).
- **Auth:** passwords are stored as salted PBKDF2-SHA256 hashes, never as plain text. Logging in creates a random session token (valid 7 days) that the frontend sends in the `Authorization` header. Logging out deletes it.
- **Permissions:** checked on the server for every request. Students cannot post; admins can only change their own posts and only see applications to their own posts. Hiding a button in the frontend is never the only protection.
- **Validation:** done twice. In the browser for instant feedback, and on the server with Pydantic models (required fields, valid URLs, deadlines not in the past, CGPA 0–10, departments that belong to the programme).
- **Frontend:** plain HTML, CSS and JavaScript. One shared `app.js` handles API calls, the session, the navbar and small helpers; each page has its own script.

## Try it with the demo accounts

The app loads sample data on first start: a fictional college, Northbridge Institute of Technology, with fictional people and companies. Every demo account uses the password **`demo@1234`**, and the login page has one-click buttons for each.

| Account | Login | What it shows |
|---|---|---|
| Aditi, final-year B.Tech CSE, CGPA 8.4 | `NB22CSE014` | Placements she qualifies for, one already applied |
| Karan, final-year B.Tech ECE, CGPA 6.8 | `NB22ECE031` | A different set of drives and announcements |
| Neha, 2nd-year B.Tech AI & ML | `NB25AIML007` | Placements locked until final year |
| Rohit, final-year MBA | `NB25MBA012` | MBA-only drives and notices |
| Vikram, graduated | `NB20ME022` | Login refused: account disabled after graduation |
| Dr. Meera Iyer, Placement Cell (admin) | `tpo@northbridge.edu` | Post drives, view applicants, export CSV |
| Sana Khan, Coding Club (admin) | `codingclub@northbridge.edu` | Post opportunities and announcements |

## Run locally

```bash
git clone https://github.com/anamikaapandeyy/campus-opportunities-hub.git
cd campus-opportunities-hub
python -m venv venv
venv\Scripts\activate          # Mac/Linux: source venv/bin/activate
pip install -r requirements.txt
python -m uvicorn backend.main:app --reload
```

Open http://127.0.0.1:8000. The database is created in `data/opportune.db` with the demo data. Delete that file to start fresh.

To add a real admin account:

```bash
python -m backend.manage create-admin --name "Dr. A. Sharma" --email tpo@college.edu --designation "Placement Officer" --unit "Training & Placement Cell"
```

## Deploy

`render.yaml` deploys the app to Render's free web service: connect the GitHub repo in Render as a Blueprint and it builds and starts automatically. The free tier sleeps after 15 minutes without visitors and takes about a minute to wake up. Its disk is temporary, so the database resets to the demo data whenever the service restarts. That's fine for a demo; a real deployment would use a hosted database such as PostgreSQL.

## API overview

| Area | Endpoints |
|---|---|
| Accounts | `POST /api/auth/signup`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`, `GET /api/admins/{id}`, `PUT /api/admins/me` |
| Opportunities | `GET /api/opportunities` (filters: `category`, `q`, `posted_by`, `sort`), `GET/PUT/DELETE /api/opportunities/{id}`, `POST/DELETE /api/opportunities/{id}/bookmark`, `GET /api/opportunities/saved`, `POST/DELETE /api/opportunities/{id}/apply`, `GET /api/opportunities/applied`, `GET /api/opportunities/{id}/applications(.csv)`, `GET /api/opportunities/{id}/calendar.ics` |
| Announcements | `GET /api/announcements`, `POST /api/announcements`, `DELETE /api/announcements/{id}` |
| Placements | `GET /api/placements`, `POST /api/placements`, `POST/DELETE /api/placements/{id}/apply`, `GET /api/placements/{id}/applications`, `GET /api/placements/{id}/applications.csv` |

FastAPI also generates interactive API docs at `/docs`.

## Project structure

```
campus-opportunities-hub/
├── backend/
│   ├── main.py            # App setup, routers, serves the frontend
│   ├── database.py        # SQLite schema and connection
│   ├── auth.py            # Password hashing, sessions, role checks
│   ├── academics.py       # Programmes, year of study, graduation, eligibility rules
│   ├── calendar_file.py   # .ics calendar files for deadlines
│   ├── seed.py            # Fictional demo data
│   ├── manage.py          # Create verified admin accounts
│   └── routes/            # accounts, opportunities, announcements, placements
├── frontend/
│   ├── *.html             # Browse, details, post, announcements, placements, saved, profile, admin, login, signup
│   ├── css/styles.css     # Design tokens and all styles
│   └── js/                # app.js (shared) + one script per page
├── screenshots/
├── render.yaml
└── requirements.txt
```

## Limitations and next steps

- Roll numbers aren't checked against official college records; a real deployment would import the student list from the college system.
- No email or push notifications yet. A next step would be a daily digest of new announcements and approaching deadlines.
- SQLite suits a single server; many concurrent users would need PostgreSQL.

## Tech stack

Python, FastAPI, SQLite, Pydantic, HTML, CSS, JavaScript
