"""
routes/accounts.py
Student sign-up, login (by email or roll number), logout, the current user,
and public admin profiles.

Admins cannot sign up here: they are created by the college (see backend/manage.py)
and marked verified, so students can trust who posted something.
"""

import re

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, EmailStr, Field, field_validator

from backend.academics import PROGRAMMES, student_status, academic_year_start
from backend.auth import (
    hash_password, verify_password, create_session, public_user,
    current_user, current_admin,
)
from backend.database import get_db

router = APIRouter(prefix="/api")

ROLL_RE = re.compile(r"^[A-Za-z0-9]{6,15}$")


class SignupIn(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    roll_no: str
    programme: str
    department: str
    admission_year: int
    cgpa: float = Field(ge=0, le=10)

    @field_validator("roll_no")
    @classmethod
    def roll_format(cls, v):
        if not ROLL_RE.match(v):
            raise ValueError("Roll number must be 6-15 letters or digits.")
        return v.upper()


class LoginIn(BaseModel):
    identifier: str = Field(min_length=3)   # email or roll number
    password: str


class ProfileUpdateIn(BaseModel):
    about: str = Field(max_length=600)


@router.post("/auth/signup")
def signup(data: SignupIn, db=Depends(get_db)):
    if data.programme not in PROGRAMMES:
        raise HTTPException(400, "Choose a valid programme.")
    if data.department not in PROGRAMMES[data.programme]["departments"]:
        raise HTTPException(400, f"{data.department} is not a department of {data.programme}.")
    status = student_status(data.programme, data.admission_year)
    if status["year_of_study"] < 1:
        raise HTTPException(400, f"Admission year can't be later than {academic_year_start()}.")
    if status["graduated"]:
        raise HTTPException(400, "This programme has already ended, so a new account can't be created.")

    exists = db.execute("SELECT 1 FROM users WHERE email = ? OR roll_no = ?",
                        (data.email.lower(), data.roll_no)).fetchone()
    if exists:
        raise HTTPException(409, "An account with this email or roll number already exists.")

    pw_hash, salt = hash_password(data.password)
    cur = db.execute(
        "INSERT INTO users (role, name, email, password_hash, salt, roll_no, programme, "
        "department, admission_year, cgpa) VALUES ('student', ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        (data.name.strip(), data.email.lower(), pw_hash, salt, data.roll_no,
         data.programme, data.department, data.admission_year, data.cgpa),
    )
    token = create_session(db, cur.lastrowid)
    user = db.execute("SELECT * FROM users WHERE id = ?", (cur.lastrowid,)).fetchone()
    return {"token": token, "user": public_user(user)}


@router.post("/auth/login")
def login(data: LoginIn, db=Depends(get_db)):
    ident = data.identifier.strip()
    row = db.execute("SELECT * FROM users WHERE email = ? OR roll_no = ?",
                     (ident.lower(), ident.upper())).fetchone()
    if not row or not verify_password(data.password, row["password_hash"], row["salt"]):
        raise HTTPException(401, "Incorrect email/roll number or password.")
    user = public_user(row)
    if user["role"] == "student" and user["graduated"]:
        raise HTTPException(
            403, f"Your programme ended in {user['graduation_year']}. "
                 "Student accounts are disabled after graduation.")
    return {"token": create_session(db, row["id"]), "user": user}


@router.post("/auth/logout")
def logout(authorization: str | None = Header(default=None), db=Depends(get_db)):
    if authorization and authorization.lower().startswith("bearer "):
        db.execute("DELETE FROM sessions WHERE token = ?", (authorization[7:].strip(),))
    return {"ok": True}


@router.get("/auth/me")
def me(user=Depends(current_user)):
    return user


@router.get("/meta")
def meta():
    """Lists the frontend needs for dropdowns and filters."""
    return {
        "programmes": {k: v["departments"] for k, v in PROGRAMMES.items()},
        "durations": {k: v["years"] for k, v in PROGRAMMES.items()},
        "academic_year_start": academic_year_start(),
    }


# ── Admin profiles ──────────────────────────────────────────────────────────
ADMIN_FIELDS = "id, name, designation, unit, about, verified, created_at"


@router.get("/admins")
def list_admins(db=Depends(get_db)):
    rows = db.execute(f"SELECT {ADMIN_FIELDS} FROM users WHERE role = 'admin' ORDER BY unit").fetchall()
    return [{**dict(r), "verified": bool(r["verified"])} for r in rows]


@router.get("/admins/{admin_id}")
def admin_profile(admin_id: int, db=Depends(get_db)):
    row = db.execute(f"SELECT {ADMIN_FIELDS} FROM users WHERE id = ? AND role = 'admin'",
                     (admin_id,)).fetchone()
    if not row:
        raise HTTPException(404, "Admin not found.")
    stats = db.execute(
        "SELECT (SELECT COUNT(*) FROM opportunities WHERE posted_by = ?) AS opportunities, "
        "(SELECT COUNT(*) FROM announcements WHERE posted_by = ?) AS announcements, "
        "(SELECT COUNT(*) FROM drives WHERE posted_by = ?) AS drives",
        (admin_id, admin_id, admin_id)).fetchone()
    recent = db.execute(
        "SELECT id, title, category, deadline FROM opportunities WHERE posted_by = ? "
        "ORDER BY created_at DESC LIMIT 5", (admin_id,)).fetchall()
    return {**dict(row), "verified": bool(row["verified"]), "stats": dict(stats),
            "recent_opportunities": [dict(r) for r in recent]}


@router.put("/admins/me")
def update_my_profile(data: ProfileUpdateIn, user=Depends(current_admin), db=Depends(get_db)):
    db.execute("UPDATE users SET about = ? WHERE id = ?", (data.about.strip(), user["id"]))
    return {"ok": True}
