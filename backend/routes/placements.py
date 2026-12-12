"""
routes/placements.py
Campus placement drives.

- Only final-year students see placements, and each student only sees the drives
  they are eligible for (programme, department, minimum CGPA). No more filling a
  form first and being filtered out later.
- Students apply inside the app; admins see the applicant list and can export it.
"""

import csv
import io
import sqlite3
from datetime import date

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import Response
from pydantic import BaseModel, Field, HttpUrl

from backend.academics import PROGRAMMES, ALL_DEPARTMENTS, drive_eligibility, join_list, split_list
from backend.auth import current_user, current_student, current_admin
from backend.calendar_file import make_ics
from backend.database import get_db

router = APIRouter(prefix="/api/placements")


class DriveIn(BaseModel):
    company: str = Field(min_length=2, max_length=100)
    role: str = Field(min_length=2, max_length=100)
    ctc: str = Field(min_length=1, max_length=60)
    location: str = Field(default="", max_length=100)
    description: str = Field(min_length=20, max_length=4000)
    deadline: date
    programmes: list[str] = []    # empty = all programmes
    departments: list[str] = []   # empty = all departments
    min_cgpa: float = Field(default=0, ge=0, le=10)


class ApplyIn(BaseModel):
    resume_link: HttpUrl
    note: str = Field(default="", max_length=500)


def _shape(row) -> dict:
    d = dict(row)
    d["programme_list"] = split_list(d["programmes"])
    d["department_list"] = split_list(d["departments"])
    return d


DRIVE_QUERY = """
SELECT d.*, u.name AS poster_name, u.unit AS poster_unit,
       (SELECT COUNT(*) FROM applications a WHERE a.drive_id = d.id) AS applicants
FROM drives d JOIN users u ON u.id = d.posted_by
"""


@router.get("")
def list_drives(user=Depends(current_user), db=Depends(get_db)):
    drives = [_shape(r) for r in db.execute(DRIVE_QUERY + " ORDER BY d.deadline ASC").fetchall()]

    if user["role"] == "admin":
        return {"access": "admin", "drives": drives}

    if not user["is_final_year"]:
        return {"access": "locked", "drives": [],
                "message": f"Placements open in your final year. You are in year {user['year_of_study']}."}

    applied = {r["drive_id"]: r["applied_at"] for r in db.execute(
        "SELECT drive_id, applied_at FROM applications WHERE student_id = ?", (user["id"],))}
    visible = []
    for d in drives:
        eligible, _ = drive_eligibility(d, user)
        if not eligible:
            continue
        d.pop("applicants", None)   # students don't need applicant counts
        d["applied"] = d["id"] in applied
        d["applied_at"] = applied.get(d["id"])
        d["closed"] = d["deadline"] < date.today().isoformat()
        visible.append(d)
    return {"access": "student", "drives": visible}


def _drive_or_404(db, drive_id: int) -> dict:
    row = db.execute(DRIVE_QUERY + " WHERE d.id = ?", (drive_id,)).fetchone()
    if not row:
        raise HTTPException(404, "Placement drive not found.")
    return _shape(row)


@router.post("")
def create_drive(data: DriveIn, admin=Depends(current_admin), db=Depends(get_db)):
    if data.deadline < date.today():
        raise HTTPException(400, "The deadline can't be in the past.")
    bad = [p for p in data.programmes if p not in PROGRAMMES] + \
          [d for d in data.departments if d not in ALL_DEPARTMENTS]
    if bad:
        raise HTTPException(400, f"Unknown programme or department: {', '.join(bad)}")
    cur = db.execute(
        "INSERT INTO drives (company, role, ctc, location, description, deadline, programmes, "
        "departments, min_cgpa, posted_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        (data.company, data.role, data.ctc, data.location, data.description, data.deadline.isoformat(),
         join_list(data.programmes), join_list(data.departments), data.min_cgpa, admin["id"]))
    return {"id": cur.lastrowid}


@router.delete("/{drive_id}")
def delete_drive(drive_id: int, admin=Depends(current_admin), db=Depends(get_db)):
    drive = _drive_or_404(db, drive_id)
    if drive["posted_by"] != admin["id"]:
        raise HTTPException(403, "You can only delete drives you posted.")
    db.execute("DELETE FROM drives WHERE id = ?", (drive_id,))
    return {"ok": True}


@router.post("/{drive_id}/apply")
def apply(drive_id: int, data: ApplyIn, student=Depends(current_student), db=Depends(get_db)):
    drive = _drive_or_404(db, drive_id)
    eligible, reason = drive_eligibility(drive, student)
    if not eligible:
        raise HTTPException(403, reason)
    if drive["deadline"] < date.today().isoformat():
        raise HTTPException(400, "Applications for this drive have closed.")
    try:
        db.execute("INSERT INTO applications (drive_id, student_id, resume_link, note) VALUES (?, ?, ?, ?)",
                   (drive_id, student["id"], str(data.resume_link), data.note.strip()))
    except sqlite3.IntegrityError:
        raise HTTPException(409, "You have already applied to this drive.")
    return {"applied": True}


@router.delete("/{drive_id}/apply")
def withdraw(drive_id: int, student=Depends(current_student), db=Depends(get_db)):
    drive = _drive_or_404(db, drive_id)
    if drive["deadline"] < date.today().isoformat():
        raise HTTPException(400, "The deadline has passed, so the application can't be withdrawn.")
    db.execute("DELETE FROM applications WHERE drive_id = ? AND student_id = ?", (drive_id, student["id"]))
    return {"applied": False}


def _applicants(db, drive_id: int):
    return db.execute(
        "SELECT u.name, u.roll_no, u.email, u.programme, u.department, u.cgpa, "
        "a.resume_link, a.note, a.applied_at FROM applications a JOIN users u ON u.id = a.student_id "
        "WHERE a.drive_id = ? ORDER BY a.applied_at", (drive_id,)).fetchall()


@router.get("/{drive_id}/applications")
def applications(drive_id: int, admin=Depends(current_admin), db=Depends(get_db)):
    drive = _drive_or_404(db, drive_id)
    return {"drive": drive, "applicants": [dict(r) for r in _applicants(db, drive_id)]}


@router.get("/{drive_id}/applications.csv")
def applications_csv(drive_id: int, admin=Depends(current_admin), db=Depends(get_db)):
    drive = _drive_or_404(db, drive_id)
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["Name", "Roll No", "Email", "Programme", "Department", "CGPA", "Resume", "Note", "Applied at"])
    for r in _applicants(db, drive_id):
        writer.writerow(list(r))
    filename = f"{drive['company']}-{drive['role']}-applicants.csv".replace(" ", "_")
    return Response(buf.getvalue(), media_type="text/csv",
                    headers={"Content-Disposition": f'attachment; filename="{filename}"'})


@router.get("/{drive_id}/calendar.ics")
def drive_calendar(drive_id: int, user=Depends(current_user), db=Depends(get_db)):
    d = _drive_or_404(db, drive_id)
    ics = make_ics(f"drive-{drive_id}", f"Apply by: {d['company']} – {d['role']}", d["deadline"],
                   f"{d['company']} campus drive for {d['role']} ({d['ctc']}).")
    return Response(ics, media_type="text/calendar",
                    headers={"Content-Disposition": f'attachment; filename="drive-{drive_id}.ics"'})
