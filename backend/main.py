"""
main.py
OpporTune API and website. Run from the project root:
    python -m uvicorn backend.main:app --reload
"""

import os
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles

from backend.database import BASE_DIR, init_db
from backend.seed import seed_if_empty
from backend.routes import accounts, opportunities, announcements, placements


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    seed_if_empty()
    yield


app = FastAPI(title="OpporTune – Campus Opportunities Hub", lifespan=lifespan)

app.include_router(accounts.router)
app.include_router(opportunities.router)
app.include_router(announcements.router)
app.include_router(placements.router)


@app.get("/api/health")
def health():
    return {"status": "ok"}


# The frontend (HTML, CSS, JS) is served from the same server, so no CORS setup is needed.
# Mounted last so /api routes take priority.
app.mount("/", StaticFiles(directory=os.path.join(BASE_DIR, "frontend"), html=True), name="frontend")


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("backend.main:app", host="0.0.0.0", port=int(os.getenv("PORT", 8000)))
