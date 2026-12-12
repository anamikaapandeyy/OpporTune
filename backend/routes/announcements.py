"""
routes/announcements.py
Notices targeted by department and year, so a 2nd-year ECE student
only sees what is meant for them instead of every message in every group.
"""

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from backend.academics import ALL_DEPARTMENTS, announcement_visible_to, join_list, split_list
from backend.auth import current_user, current_admin
from backend.database import get_db

router = APIRouter(prefix="/api/announcements")


class AnnouncementIn(BaseModel):
    title: str = Field(min_length=4, max_length=120)
    body: str = Field(min_length=10, max_length=3000)
    departments: list[str] = []   # empty = all departments
    years: list[int] = []         # empty = all years


def _shape(row) -> dict:
    a = dict(row)
    a["department_list"] = split_list(a["departments"])
    a["year_list"] = [int(y) for y in split_list(a["years"])]
    return a


@router.get("")
def list_announcements(department: str | None = None, year: int | None = None,
                       user=Depends(current_user), db=Depends(get_db)):
    rows = db.execute(
        "SELECT a.*, u.name AS poster_name, u.unit AS poster_unit FROM announcements a "
        "JOIN users u ON u.id = a.posted_by ORDER BY a.created_at DESC, a.id DESC").fetchall()
    items = [_shape(r) for r in rows]

    if user["role"] == "student":
        # Students only ever receive announcements meant for their department and year
        items = [a for a in items if announcement_visible_to(a, user)]
    else:
        # Admins can filter the full list to check who a notice reaches
        if department:
            items = [a for a in items if not a["department_list"] or department in a["department_list"]]
        if year:
            items = [a for a in items if not a["year_list"] or year in a["year_list"]]
    return items


@router.post("")
def create_announcement(data: AnnouncementIn, admin=Depends(current_admin), db=Depends(get_db)):
    bad = [d for d in data.departments if d not in ALL_DEPARTMENTS]
    if bad:
        raise HTTPException(400, f"Unknown department: {', '.join(bad)}")
    if any(y < 1 or y > 4 for y in data.years):
        raise HTTPException(400, "Years must be between 1 and 4.")
    cur = db.execute(
        "INSERT INTO announcements (title, body, departments, years, posted_by) VALUES (?, ?, ?, ?, ?)",
        (data.title, data.body, join_list(data.departments), join_list(sorted(set(data.years))), admin["id"]))
    return {"id": cur.lastrowid}


@router.delete("/{ann_id}")
def delete_announcement(ann_id: int, admin=Depends(current_admin), db=Depends(get_db)):
    row = db.execute("SELECT posted_by FROM announcements WHERE id = ?", (ann_id,)).fetchone()
    if not row:
        raise HTTPException(404, "Announcement not found.")
    if row["posted_by"] != admin["id"]:
        raise HTTPException(403, "You can only delete announcements you posted.")
    db.execute("DELETE FROM announcements WHERE id = ?", (ann_id,))
    return {"ok": True}
