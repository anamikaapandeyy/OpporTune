"""
manage.py
Admins are created by the college, not through public sign-up.

Usage (from the project root):
    python -m backend.manage create-admin --name "Dr. A. Sharma" --email tpo@college.edu \
        --designation "Placement Officer" --unit "Training & Placement Cell"
"""

import argparse
import getpass

from backend.auth import hash_password
from backend.database import connect, init_db


def create_admin(args):
    password = getpass.getpass("Password for the new admin (min 8 characters): ")
    if len(password) < 8:
        raise SystemExit("Password is too short.")
    pw_hash, salt = hash_password(password)
    init_db()
    with connect() as db:
        db.execute(
            "INSERT INTO users (role, name, email, password_hash, salt, designation, unit, about, verified) "
            "VALUES ('admin', ?, ?, ?, ?, ?, ?, ?, 1)",
            (args.name, args.email.lower(), pw_hash, salt, args.designation, args.unit, args.about))
    print(f"Verified admin created: {args.name} ({args.unit})")


def main():
    parser = argparse.ArgumentParser(description="OpporTune admin tools")
    sub = parser.add_subparsers(dest="command", required=True)
    p = sub.add_parser("create-admin", help="create a verified admin account")
    p.add_argument("--name", required=True)
    p.add_argument("--email", required=True)
    p.add_argument("--designation", required=True)
    p.add_argument("--unit", required=True)
    p.add_argument("--about", default="")
    args = parser.parse_args()
    if args.command == "create-admin":
        create_admin(args)


if __name__ == "__main__":
    main()
