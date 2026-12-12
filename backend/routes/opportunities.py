"""
routes/opportunities.py
Hackathons, internships and events: anyone can browse, students bookmark and
apply inside the app, verified admins post, edit and delete their own posts and
see who applied.
"""

import csv
import io
import re
import sqlite3
from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response
from pydantic import BaseModel, Field, HttpUrl, field_validator

from backend.auth import optional_user, current_user, current_student, current_admin
from backend.calendar_file import make_ics
from backend.database import get_db

router = APIRouter(prefix="/api/opportunities")


class OpportunityIn(BaseModel):
    title: str = Field(min_length=4, max_length=120)
    category: str = Field(pattern="^(hackathon|internship|event)$")
    organizer: str = Field(min_length=2, max_length=120)
    description: str = Field(min_length=20, max_length=4000)
    location: str = Field(default="", max_length=120)
    stipend: str = Field(default="", max_length=120)
    eligibility: str = Field(default="", max_length=200)
    deadline: date
    link: HttpUrl | None = None   # optional official page; applications happen in the app


class ApplicationIn(BaseModel):
    phone: str
    resume_link: HttpUrl | None = None
    team_name: str = Field(default="", max_length=60)
    team_size: int | None = Field(default=None, ge=1, le=10)
    message: str = Field(default="", max_length=1000)

    @field_validator("phone")
    @classmethod
    def indian_mobile(cls, v):
        v = re.sub(r"[\s-]", "", v)
        if v.startswith("+91"):
            v = v[3:]
        if not re.fullmatch(r"[6-9]\d{9}", v):
            raise ValueError("Enter a valid 10-digit mobile number.")
        return v


# Each opportunity with who posted it and how many people saved it
BASE_QUERY = """
SELECT o.*, u.name AS poster_name, u.unit AS poster_unit,
       (SELECT COUNT(*) FROM bookmarks b WHERE b.opportunity_id = o.id) AS saves,
       (SELECT COUNT(*) FROM opportunity_applications a WHERE a.opportunity_id = o.id) AS applications
FROM opportunities o JOIN users u ON u.id = o.posted_by
"""


def _with_saved_flag(db, rows, user):
    """Add per-user flags: saved and applied (students), and hide applicant counts from students."""
    items = [dict(r) for r in rows]
    if user and items:
        saved = {r["opportunity_id"] for r in db.execute(
            "SELECT opportunity_id FROM bookmarks WHERE user_id = ?", (user["id"],))}
        applied = {r["opportunity_id"]: r["applied_at"] for r in db.execute(
            "SELECT opportunity_id, applied_at FROM opportunity_applications WHERE student_id = ?", (user["id"],))}
        for it in items:
            it["saved"] = it["id"] in saved
            it["applied"] = it["id"] in applied
            it["applied_at"] = applied.get(it["id"])
    if not user or user["role"] != "admin":
        for it in items:
            it.pop("applications", None)
    return items


@router.get("")
def list_opportunities(
    category: str | None = None,
    q: str | None = Query(default=None, max_length=100),
    posted_by: int | None = None,
    sort: str = "deadline",
    include_past: bool = False,
    user=Depends(optional_user),
    db=Depends(get_db),
):
    where, params = [], []
    if category:
        where.append("o.category = ?"); params.append(category)
    if q:
        where.append("(o.title LIKE ? OR o.description LIKE ? OR o.organizer LIKE ?)")
        params += [f"%{q}%"] * 3
    if posted_by:
        where.append("o.posted_by = ?"); params.append(posted_by)
    if not include_past:
        where.append("o.deadline >= ?"); params.append(date.today().isoformat())
    order = {"deadline": "o.deadline ASC", "newest": "o.created_at DESC", "popular": "saves DESC, o.views DESC"}
    sql = BASE_QUERY + (" WHERE " + " AND ".join(where) if where else "") + \
        f" ORDER BY {order.get(sort, order['deadline'])}"
    return _with_saved_flag(db, db.execute(sql, params).fetchall(), user)


@router.get("/posters")
def posters(db=Depends(get_db)):
    """Admins who have posted opportunities, for the 'Posted by' filter."""
    rows = db.execute(
        "SELECT DISTINCT u.id, u.name, u.unit FROM opportunities o "
        "JOIN users u ON u.id = o.posted_by ORDER BY u.unit").fetchall()
    return [dict(r) for r in rows]


@router.get("/saved")
def saved(user=Depends(current_user), db=Depends(get_db)):
    rows = db.execute(
        BASE_QUERY + " JOIN bookmarks bk ON bk.opportunity_id = o.id AND bk.user_id = ? "
        "ORDER BY o.deadline ASC", (user["id"],)).fetchall()
    return _with_saved_flag(db, rows, user)


@router.get("/applied")
def my_applications(student=Depends(current_student), db=Depends(get_db)):
    """Everything this student has applied to, for their profile page."""
    rows = db.execute(
        BASE_QUERY + " JOIN opportunity_applications ap ON ap.opportunity_id = o.id AND ap.student_id = ? "
        "ORDER BY ap.applied_at DESC", (student["id"],)).fetchall()
    return _with_saved_flag(db, rows, student)


def _get_or_404(db, opp_id: int):
    row = db.execute(BASE_QUERY + " WHERE o.id = ?", (opp_id,)).fetchone()
    if not row:
        raise HTTPException(404, "Opportunity not found.")
    return row


@router.get("/{opp_id}")
def get_opportunity(opp_id: int, user=Depends(optional_user), db=Depends(get_db)):
    _get_or_404(db, opp_id)
    db.execute("UPDATE opportunities SET views = views + 1 WHERE id = ?", (opp_id,))
    return _with_saved_flag(db, [_get_or_404(db, opp_id)], user)[0]


@router.get("/{opp_id}/calendar.ics")
def opportunity_calendar(opp_id: int, db=Depends(get_db)):
    o = _get_or_404(db, opp_id)
    ics = make_ics(f"opportunity-{opp_id}", f"Deadline: {o['title']}", o["deadline"],
                   f"{o['organizer']}. Apply on OpporTune before the deadline.")
    return Response(ics, media_type="text/calendar",
                    headers={"Content-Disposition": f'attachment; filename="opportunity-{opp_id}.ics"'})


@router.post("")
def create_opportunity(data: OpportunityIn, admin=Depends(current_admin), db=Depends(get_db)):
    if data.deadline < date.today():
        raise HTTPException(400, "The deadline can't be in the past.")
    cur = db.execute(
        "INSERT INTO opportunities (title, category, organizer, description, location, stipend, "
        "eligibility, deadline, link, posted_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        (data.title, data.category, data.organizer, data.description, data.location,
         data.stipend, data.eligibility, data.deadline.isoformat(), str(data.link) if data.link else None, admin["id"]))
    return {"id": cur.lastrowid}


def _own_or_403(db, opp_id: int, admin: dict):
    row = _get_or_404(db, opp_id)
    if row["posted_by"] != admin["id"]:
        raise HTTPException(403, "You can only change opportunities you posted.")


@router.put("/{opp_id}")
def update_opportunity(opp_id: int, data: OpportunityIn, admin=Depends(current_admin), db=Depends(get_db)):
    _own_or_403(db, opp_id, admin)
    db.execute(
        "UPDATE opportunities SET title=?, category=?, organizer=?, description=?, location=?, "
        "stipend=?, eligibility=?, deadline=?, link=? WHERE id=?",
        (data.title, data.category, data.organizer, data.description, data.location,
         data.stipend, data.eligibility, data.deadline.isoformat(), str(data.link) if data.link else None, opp_id))
    return {"id": opp_id}


@router.delete("/{opp_id}")
def delete_opportunity(opp_id: int, admin=Depends(current_admin), db=Depends(get_db)):
    _own_or_403(db, opp_id, admin)
    db.execute("DELETE FROM opportunities WHERE id = ?", (opp_id,))
    return {"ok": True}


@router.post("/{opp_id}/bookmark")
def add_bookmark(opp_id: int, user=Depends(current_user), db=Depends(get_db)):
    _get_or_404(db, opp_id)
    db.execute("INSERT OR IGNORE INTO bookmarks (user_id, opportunity_id) VALUES (?, ?)", (user["id"], opp_id))
    return {"saved": True}


@router.delete("/{opp_id}/bookmark")
def remove_bookmark(opp_id: int, user=Depends(current_user), db=Depends(get_db)):
    db.execute("DELETE FROM bookmarks WHERE user_id = ? AND opportunity_id = ?", (user["id"], opp_id))
    return {"saved": False}


# ── Applications ────────────────────────────────────────────────────────────
@router.post("/{opp_id}/apply")
def apply(opp_id: int, data: ApplicationIn, student=Depends(current_student), db=Depends(get_db)):
    o = _get_or_404(db, opp_id)
    if o["deadline"] < date.today().isoformat():
        raise HTTPException(400, "Applications for this opportunity have closed.")
    if o["category"] == "internship" and not data.resume_link:
        raise HTTPException(400, "A resume link is required for internships.")
    if o["category"] == "hackathon" and (not data.team_name.strip() or not data.team_size):
        raise HTTPException(400, "Add your team name and team size.")
    try:
        db.execute(
            "INSERT INTO opportunity_applications (opportunity_id, student_id, phone, resume_link, "
            "team_name, team_size, message) VALUES (?, ?, ?, ?, ?, ?, ?)",
            (opp_id, student["id"], data.phone, str(data.resume_link) if data.resume_link else None,
             data.team_name.strip() or None, data.team_size, data.message.strip() or None))
    except sqlite3.IntegrityError:
        raise HTTPException(409, "You have already applied to this opportunity.")
    return {"applied": True}


@router.delete("/{opp_id}/apply")
def withdraw(opp_id: int, student=Depends(current_student), db=Depends(get_db)):
    o = _get_or_404(db, opp_id)
    if o["deadline"] < date.today().isoformat():
        raise HTTPException(400, "The deadline has passed, so the application can't be withdrawn.")
    db.execute("DELETE FROM opportunity_applications WHERE opportunity_id = ? AND student_id = ?",
               (opp_id, student["id"]))
    return {"applied": False}


def _applicant_rows(db, opp_id: int):
    return db.execute(
        "SELECT u.name, u.roll_no, u.email, a.phone, u.programme, u.department, u.admission_year, u.cgpa, "
        "a.resume_link, a.team_name, a.team_size, a.message, a.applied_at "
        "FROM opportunity_applications a JOIN users u ON u.id = a.student_id "
        "WHERE a.opportunity_id = ? ORDER BY a.applied_at", (opp_id,)).fetchall()


@router.get("/{opp_id}/applications")
def applications(opp_id: int, admin=Depends(current_admin), db=Depends(get_db)):
    _own_or_403(db, opp_id, admin)   # only the admin who posted it sees applicants
    from backend.academics import year_of_study
    rows = []
    for r in _applicant_rows(db, opp_id):
        row = dict(r)
        row["year_of_study"] = year_of_study(row.pop("admission_year"))
        rows.append(row)
    return rows


@router.get("/{opp_id}/applications.csv")
def applications_csv(opp_id: int, admin=Depends(current_admin), db=Depends(get_db)):
    _own_or_403(db, opp_id, admin)
    o = _get_or_404(db, opp_id)
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["Name", "Roll No", "Email", "Phone", "Programme", "Department", "Admission year",
                     "CGPA", "Resume", "Team name", "Team size", "Message", "Applied at"])
    for r in _applicant_rows(db, opp_id):
        writer.writerow(list(r))
    filename = re.sub(r"[^A-Za-z0-9]+", "_", o["title"]).strip("_") + "_applicants.csv"
    return Response(buf.getvalue(), media_type="text/csv",
                    headers={"Content-Disposition": f'attachment; filename="{filename}"'})
