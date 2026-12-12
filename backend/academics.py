"""
academics.py
Programmes, departments and the rules that depend on a student's year:
year of study, final year, graduation (account disabled) and placement eligibility.
"""

from datetime import date

PROGRAMMES = {
    "B.Tech": {"years": 4, "departments": ["CSE", "CSE (AI & ML)", "IT", "ECE", "ME"]},
    "MBA": {"years": 2, "departments": ["MBA"]},
    "MCA": {"years": 2, "departments": ["MCA"]},
}

ALL_DEPARTMENTS = [d for p in PROGRAMMES.values() for d in p["departments"]]
CATEGORIES = ["hackathon", "internship", "event"]


def academic_year_start(today: date | None = None) -> int:
    """The academic year starts in July: Dec 2026 belongs to 2026-27, Mar 2027 too."""
    today = today or date.today()
    return today.year if today.month >= 7 else today.year - 1


def year_of_study(admission_year: int, today: date | None = None) -> int:
    return academic_year_start(today) - admission_year + 1


def graduation_year(programme: str, admission_year: int) -> int:
    return admission_year + PROGRAMMES[programme]["years"]


def student_status(programme: str, admission_year: int, today: date | None = None) -> dict:
    duration = PROGRAMMES[programme]["years"]
    year = year_of_study(admission_year, today)
    return {
        "year_of_study": year,
        "graduation_year": graduation_year(programme, admission_year),
        "is_final_year": year == duration,
        "graduated": year > duration,   # degree completed: account is disabled
    }


def split_list(value: str | None) -> list[str]:
    """Stored lists are comma-separated; 'ALL' means everyone."""
    if not value or value == "ALL":
        return []
    return [v.strip() for v in value.split(",") if v.strip()]


def join_list(values: list) -> str:
    values = [str(v) for v in values if str(v).strip()]
    return ",".join(values) if values else "ALL"


def announcement_visible_to(ann: dict, student: dict) -> bool:
    depts = split_list(ann["departments"])
    years = split_list(ann["years"])
    return ((not depts or student["department"] in depts)
            and (not years or str(student["year_of_study"]) in years))


def drive_eligibility(drive: dict, student: dict) -> tuple[bool, str]:
    """Return (eligible, reason). Only final-year students who match every rule are eligible."""
    if not student["is_final_year"]:
        return False, "Placements are open to final-year students only."
    programmes = split_list(drive["programmes"])
    if programmes and student["programme"] not in programmes:
        return False, "This drive is not open to your programme."
    departments = split_list(drive["departments"])
    if departments and student["department"] not in departments:
        return False, "This drive is not open to your department."
    if student["cgpa"] is None or student["cgpa"] < (drive["min_cgpa"] or 0):
        return False, f"Minimum CGPA required is {drive['min_cgpa']}."
    return True, ""
