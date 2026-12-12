"""
calendar_file.py
Builds a small .ics file (the format Google Calendar, Outlook and phones import)
for a deadline, as an all-day event.
"""

from datetime import date, datetime, timedelta


def _escape(text: str) -> str:
    return text.replace("\\", "\\\\").replace(";", "\\;").replace(",", "\\,").replace("\n", "\\n")


def make_ics(uid: str, title: str, day: str, description: str) -> str:
    start = date.fromisoformat(day)
    end = start + timedelta(days=1)
    stamp = datetime.utcnow().strftime("%Y%m%dT%H%M%SZ")
    lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//OpporTune//Campus Opportunities Hub//EN",
        "BEGIN:VEVENT",
        f"UID:{uid}@opportune",
        f"DTSTAMP:{stamp}",
        f"DTSTART;VALUE=DATE:{start:%Y%m%d}",
        f"DTEND;VALUE=DATE:{end:%Y%m%d}",
        f"SUMMARY:{_escape(title)}",
        f"DESCRIPTION:{_escape(description)}",
        "END:VEVENT",
        "END:VCALENDAR",
    ]
    return "\r\n".join(lines) + "\r\n"
