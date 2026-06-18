# Sandbox environment manager - creates isolated git repos for practice

import shutil
import subprocess
import uuid
from pathlib import Path

from fastapi import HTTPException

DATA_DIR = Path(__file__).resolve().parent.parent / "data" / "sessions"
DATA_DIR.mkdir(parents=True, exist_ok=True)

# In-memory session store: session_id -> repo directory path
sessions: dict[str, Path] = {}


def _recover_sessions() -> None:
    """Scan DATA_DIR for existing session repos and rebuild the session map."""
    if not DATA_DIR.is_dir():
        return
    for entry in DATA_DIR.iterdir():
        if entry.name.endswith("-remote"):
            continue
        if entry.is_dir() and (entry / ".git").is_dir():
            sessions[entry.name] = entry


_recover_sessions()


def create_session() -> str:
    """Create a new sandbox session with a local repo and a bare remote repo."""
    session_id = uuid.uuid4().hex
    repo_dir = DATA_DIR / session_id
    remote_dir = DATA_DIR / f"{session_id}-remote"

    # Create the bare remote repo
    remote_dir.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        ["git", "init", "--bare", str(remote_dir)],
        capture_output=True, text=True, timeout=10,
        check=True,
    )

    # Create the local repo
    repo_dir.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        ["git", "init", str(repo_dir)],
        capture_output=True, text=True, timeout=10,
        check=True,
    )

    # Configure user identity so commits work
    subprocess.run(
        ["git", "config", "user.name", "learner"],
        cwd=str(repo_dir), capture_output=True, text=True, timeout=10,
        check=True,
    )
    subprocess.run(
        ["git", "config", "user.email", "learner@git-visual-lab.local"],
        cwd=str(repo_dir), capture_output=True, text=True, timeout=10,
        check=True,
    )

    # Set default branch name to main
    subprocess.run(
        ["git", "checkout", "-b", "main"],
        cwd=str(repo_dir), capture_output=True, text=True, timeout=10,
    )

    # Add the bare repo as origin remote
    subprocess.run(
        ["git", "remote", "add", "origin", str(remote_dir)],
        cwd=str(repo_dir), capture_output=True, text=True, timeout=10,
        check=True,
    )

    sessions[session_id] = repo_dir
    return session_id


def get_session_dir(session_id: str) -> Path:
    """Get the repo directory for a session; raise 404 if not found."""
    if session_id not in sessions:
        raise HTTPException(status_code=404, detail=f"Session not found: {session_id}")
    repo_dir = sessions[session_id]
    if not repo_dir.is_dir():
        del sessions[session_id]
        raise HTTPException(status_code=404, detail=f"Session directory missing: {session_id}")
    return repo_dir


def delete_session(session_id: str) -> None:
    """Delete a session and its directories."""
    if session_id not in sessions:
        raise HTTPException(status_code=404, detail=f"Session not found: {session_id}")

    repo_dir = sessions.pop(session_id)
    remote_dir = DATA_DIR / f"{repo_dir.name}-remote"

    if repo_dir.is_dir():
        shutil.rmtree(repo_dir, ignore_errors=True)
    if remote_dir.is_dir():
        shutil.rmtree(remote_dir, ignore_errors=True)
