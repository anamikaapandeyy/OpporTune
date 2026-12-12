"""
auth.py
Password hashing, login sessions and "who is making this request".

- Passwords are never stored. We store a random salt and a PBKDF2-SHA256 hash.
- Logging in creates a random session token (valid 7 days) that the browser
  sends back in the Authorization header on every request.
"""

import hashlib
import hmac
import secrets
from datetime import datetime, timedelta

from fastapi import Depends, Header, HTTPException

from backend.academics import student_status
from backend.database import get_db

SESSION_DAYS = 7
HASH_ITERATIONS = 200_000


def hash_password(password: str, salt: str | None = None) -> tuple[str, str]:
    salt = salt or secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), HASH_ITERATIONS)
    return digest.hex(), salt


def verify_password(password: str, stored_hash: str, salt: str) -> bool:
    candidate, _ = hash_password(password, salt)
    return hmac.compare_digest(candidate, stored_hash)   # constant-time comparison


def create_session(db, user_id: int) -> str:
    token = secrets.token_urlsafe(32)
    expires = (datetime.utcnow() + timedelta(days=SESSION_DAYS)).isoformat()
    db.execute("INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)", (token, user_id, expires))
    return token


def public_user(row) -> dict:
    """The user fields that are safe to send to the browser, plus computed student status."""
    user = dict(row)
    for secret in ("password_hash", "salt"):
        user.pop(secret, None)
    if user["role"] == "student":
        user.update(student_status(user["programme"], user["admission_year"]))
    else:
        for field in ("roll_no", "programme", "department", "admission_year", "cgpa"):
            user.pop(field, None)
        user["verified"] = bool(user["verified"])
    return user


def _token_from_header(authorization: str | None) -> str | None:
    if authorization and authorization.lower().startswith("bearer "):
        return authorization[7:].strip()
    return None


def optional_user(authorization: str | None = Header(default=None), db=Depends(get_db)) -> dict | None:
    token = _token_from_header(authorization)
    if not token:
        return None
    row = db.execute(
        "SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id "
        "WHERE s.token = ? AND s.expires_at > ?",
        (token, datetime.utcnow().isoformat()),
    ).fetchone()
    if not row:
        return None
    user = public_user(row)
    if user["role"] == "student" and user["graduated"]:
        return None   # account disabled after the degree ends
    return user


def current_user(user=Depends(optional_user)) -> dict:
    if not user:
        raise HTTPException(status_code=401, detail="Please log in to continue.")
    return user


def current_student(user=Depends(current_user)) -> dict:
    if user["role"] != "student":
        raise HTTPException(status_code=403, detail="This action is for students.")
    return user


def current_admin(user=Depends(current_user)) -> dict:
    if user["role"] != "admin":
        raise HTTPException(status_code=403, detail="Only college admins can do this.")
    if not user["verified"]:
        raise HTTPException(status_code=403, detail="Your admin account is not verified yet.")
    return user
