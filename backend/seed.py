"""
seed.py
Sample data so the demo is never empty. Everything here is fictional: the college,
the people and the companies. Dates are relative to today so deadlines never go stale.

All demo accounts use the password: demo@1234
"""

from datetime import date, timedelta

from backend.academics import academic_year_start
from backend.auth import hash_password
from backend.database import connect

DEMO_PASSWORD = "demo@1234"


def _days(n: int) -> str:
    return (date.today() + timedelta(days=n)).isoformat()


def seed_if_empty():
    with connect() as db:
        if db.execute("SELECT COUNT(*) FROM users").fetchone()[0]:
            return
        start = academic_year_start()
        pw_hash, salt = hash_password(DEMO_PASSWORD)

        def add_admin(name, email, designation, unit, about):
            return db.execute(
                "INSERT INTO users (role, name, email, password_hash, salt, designation, unit, about, verified) "
                "VALUES ('admin', ?, ?, ?, ?, ?, ?, ?, 1)",
                (name, email, pw_hash, salt, designation, unit, about)).lastrowid

        def add_student(name, email, roll, programme, dept, years_ago, cgpa):
            # years_ago = 0 means admitted this academic year (1st year)
            return db.execute(
                "INSERT INTO users (role, name, email, password_hash, salt, roll_no, programme, department, "
                "admission_year, cgpa) VALUES ('student', ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (name, email, pw_hash, salt, roll, programme, dept, start - years_ago, cgpa)).lastrowid

        tpo = add_admin("Dr. Meera Iyer", "tpo@northbridge.edu", "Training & Placement Officer",
                        "Training & Placement Cell",
                        "Leads campus recruitment and internships. Coordinates with 80+ recruiters each year.")
        hod = add_admin("Prof. Arjun Rao", "hod.cse@northbridge.edu", "Head of Department",
                        "Department of CSE", "Heads the Computer Science department. Research interests: distributed systems.")
        club = add_admin("Sana Khan", "codingclub@northbridge.edu", "Faculty Coordinator",
                         "Coding Club", "Runs weekly contests and hackathon preparation for all branches.")
        dsa = add_admin("Ravi Menon", "studentaffairs@northbridge.edu", "Dean, Student Affairs",
                        "Office of Student Affairs", "Handles academics calendar, fees, hostels and student welfare.")

        aditi = add_student("Aditi Verma", "aditi@student.northbridge.edu", "NB22CSE014", "B.Tech", "CSE", 3, 8.4)
        add_student("Karan Mehta", "karan@student.northbridge.edu", "NB22ECE031", "B.Tech", "ECE", 3, 6.8)
        add_student("Neha Gupta", "neha@student.northbridge.edu", "NB25AIML007", "B.Tech", "CSE (AI & ML)", 1, 9.1)
        add_student("Rohit Singh", "rohit@student.northbridge.edu", "NB25MBA012", "MBA", "MBA", 1, 7.5)
        add_student("Vikram Joshi", "vikram@student.northbridge.edu", "NB20ME022", "B.Tech", "ME", 5, 7.2)  # graduated

        opportunities = [
            ("Northbridge Code Sprint", "hackathon", "Coding Club",
             "A 24-hour on-campus hackathon. Build anything that makes campus life easier. "
             "Teams of 2 to 4, mentors from alumni startups, prizes for the top three teams.",
             "Northbridge campus", "Prizes worth Rs. 50,000", "All branches, all years", 3, club),
            ("Summer Software Engineering Internship", "internship", "Nimbus Systems",
             "A 10-week paid internship working on real product features with a mentor. "
             "Strong fundamentals in data structures and one programming language expected.",
             "Remote", "Rs. 30,000 / month", "B.Tech 3rd year, CSE / IT / AI & ML", 21, tpo),
            ("Data Analytics Winter Internship", "internship", "Quantra Analytics",
             "Six-week internship analysing business data with SQL and Python, ending with a presentation "
             "to the analytics leadership team.", "Pune, IN (hybrid)", "Rs. 20,000 / month",
             "B.Tech and MCA students with SQL basics", 12, tpo),
            ("National Student AI Challenge", "hackathon", "Indian Student Developer Network",
             "Online challenge to build an AI solution for agriculture, health or education. "
             "Shortlisted teams present at the finale.", "Online", "Rs. 1,00,000 prize pool",
             "UG and PG students", 30, club),
            ("Cloud Computing Workshop", "event", "Department of CSE",
             "Two-day hands-on workshop on deploying web apps to the cloud, with containers and CI basics.",
             "Seminar Hall 2", "Free", "CSE, IT and AI & ML students", 9, hod),
            ("Startup Pitch Day", "event", "Office of Student Affairs",
             "Pitch your startup idea to a panel of founders and investors. Top ideas get incubation support.",
             "Main Auditorium", "Incubation support", "All students", 40, dsa),
            ("Open Source Contribution Month", "event", "Coding Club",
             "A month of guided contributions to beginner-friendly open source projects, with weekly review sessions.",
             "Online + Lab 4", "Certificates and swag", "All branches", 18, club),
            ("Product Design Fellowship", "internship", "Bluepeak Consulting",
             "Three-month fellowship covering user research, wireframing and usability testing on client projects.",
             "Bengaluru, IN", "Rs. 25,000 / month", "Any programme; portfolio required", 50, tpo),
        ]
        opp_ids = {}
        for title, cat, org, desc, loc, stipend, elig, days, by in opportunities:
            # Students apply inside the app, so sample posts have no external link
            opp_ids[title] = db.execute(
                "INSERT INTO opportunities (title, category, organizer, description, location, stipend, "
                "eligibility, deadline, posted_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (title, cat, org, desc, loc, stipend, elig, _days(days), by)).lastrowid

        announcements = [
            ("Mid-semester exam schedule released",
             "The mid-semester exam timetable is on the academics notice board and the student portal. "
             "Exams start in two weeks. Check your room allotment a day before each paper.",
             "ALL", "1,2,3", dsa),
            ("Semester fee payment deadline",
             "The last date to pay the even-semester fee without a late charge is the 15th. "
             "Pay through the student portal and keep the receipt.", "ALL", "ALL", dsa),
            ("Final-year project report submission",
             "Submit your major project report (PDF) to your guide by Friday. "
             "Plagiarism check results must be attached.", "CSE,CSE (AI & ML),IT,ECE,ME", "4", hod),
            ("Pre-placement talk: Nimbus Systems",
             "Nimbus Systems will hold a pre-placement talk on Thursday at 11 am in the Main Auditorium. "
             "Attendance is required to apply for their drive.", "CSE,CSE (AI & ML),IT", "4", tpo),
            ("Weekly coding contest this Saturday",
             "90-minute contest on the club's practice platform. Open to everyone; beginners get a separate leaderboard.",
             "CSE,CSE (AI & ML),IT", "ALL", club),
            ("ECE lab session rescheduled",
             "The Digital Electronics lab for 2nd-year ECE moves from Tuesday to Wednesday, 2 to 4 pm.",
             "ECE", "2", hod),
            ("MBA industry visit sign-up",
             "First-year MBA students can sign up for the manufacturing plant visit next month. 40 seats.",
             "MBA", "1", dsa),
        ]
        for title, body, depts, years, by in announcements:
            db.execute("INSERT INTO announcements (title, body, departments, years, posted_by) VALUES (?, ?, ?, ?, ?)",
                       (title, body, depts, years, by))

        drives = [
            ("Nimbus Systems", "Software Engineer", "Rs. 8.5 LPA", "Bengaluru",
             "Two technical rounds and one HR round. Work on backend services for a cloud product.",
             14, "B.Tech", "CSE,CSE (AI & ML),IT", 7.0),
            ("Quantra Analytics", "Data Analyst", "Rs. 6 LPA", "Pune",
             "Aptitude test, SQL case study and interview. Strong Excel and SQL preferred.",
             10, "B.Tech,MCA", "ALL", 6.5),
            ("Bluepeak Consulting", "Business Analyst", "Rs. 7.2 LPA", "Gurugram",
             "Group discussion, case interview and HR round for client-facing analyst roles.",
             20, "MBA", "MBA", 6.0),
            ("Arcline Motors", "Graduate Engineer Trainee", "Rs. 5.5 LPA", "Chennai",
             "Technical interview on core subjects followed by HR. Rotational programme across plants.",
             25, "B.Tech", "ME,ECE", 6.0),
            ("Vertex Cloud", "Cloud Support Associate", "Rs. 4.8 LPA", "Hyderabad",
             "Online test and two interviews. Training on cloud platforms provided after joining.",
             7, "ALL", "ALL", 6.0),
        ]
        ids = []
        for company, role, ctc, loc, desc, days, progs, depts, cgpa in drives:
            ids.append(db.execute(
                "INSERT INTO drives (company, role, ctc, location, description, deadline, programmes, departments, "
                "min_cgpa, posted_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (company, role, ctc, loc, desc, _days(days), progs, depts, cgpa, tpo)).lastrowid)

        # A few existing applications so admins have records to look at in the demo
        karan = db.execute("SELECT id FROM users WHERE roll_no = 'NB22ECE031'").fetchone()[0]
        db.execute("INSERT INTO opportunity_applications (opportunity_id, student_id, phone, resume_link, message) "
                   "VALUES (?, ?, ?, ?, ?)", (opp_ids["Data Analytics Winter Internship"], aditi, "9876543210",
                   "https://example.com/resume/aditi.pdf", "I have used SQL and Python in two college projects."))
        db.execute("INSERT INTO opportunity_applications (opportunity_id, student_id, phone, team_name, team_size, message) "
                   "VALUES (?, ?, ?, ?, ?, ?)", (opp_ids["Northbridge Code Sprint"], karan, "9123456780",
                   "Circuit Breakers", 3, "Building a lab-equipment booking tool."))

        # One placement application so the "Applied" state is visible in the demo
        db.execute("INSERT INTO applications (drive_id, student_id, resume_link, note) VALUES (?, ?, ?, ?)",
                   (ids[1], aditi, "https://example.com/resume/aditi.pdf", "Interested in analytics roles."))
        print("[seed] demo data created")
