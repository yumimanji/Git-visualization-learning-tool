"""Tests for git_runner, sandbox, and the full API flow."""

import pytest
from fastapi.testclient import TestClient

from app.git_runner import validate_command
from app.main import app
from app.sandbox import sessions


@pytest.fixture
def client():
    return TestClient(app)


@pytest.fixture
def session(client):
    """Create a session and clean it up after the test."""
    resp = client.post("/api/session")
    assert resp.status_code == 200
    sid = resp.json()["session_id"]
    yield sid
    # Cleanup
    client.delete("/api/session", params={"session_id": sid})


# ---------------------------------------------------------------------------
# validate_command tests
# ---------------------------------------------------------------------------

class TestValidateCommand:
    def test_valid_git_add(self):
        args = validate_command("git add .")
        assert args == ["git", "add", "."]

    def test_valid_git_commit(self):
        args = validate_command('git commit -m "hello world"')
        assert args == ["git", "commit", "-m", "hello world"]

    def test_valid_git_push_force(self):
        """git push --force is allowed because 'push' is in the whitelist."""
        args = validate_command("git push --force")
        assert args == ["git", "push", "--force"]

    def test_valid_git_cherry_pick(self):
        args = validate_command("git cherry-pick abc123")
        assert args == ["git", "cherry-pick", "abc123"]

    def test_reject_non_git_command(self):
        with pytest.raises(Exception) as exc_info:
            validate_command("rm -rf /")
        assert exc_info.value.status_code == 400

    def test_reject_unknown_subcommand(self):
        with pytest.raises(Exception) as exc_info:
            validate_command("git config user.name test")
        assert exc_info.value.status_code == 400

    def test_reject_empty_command(self):
        with pytest.raises(Exception) as exc_info:
            validate_command("")
        assert exc_info.value.status_code == 400

    def test_reject_git_only(self):
        with pytest.raises(Exception) as exc_info:
            validate_command("git")
        assert exc_info.value.status_code == 400

    def test_reject_shell_injection_dollar(self):
        """Commands with $ should be rejected."""
        with pytest.raises(Exception) as exc_info:
            validate_command('git commit -m "$(rm -rf /)"')
        assert exc_info.value.status_code == 400

    def test_reject_shell_injection_backtick(self):
        with pytest.raises(Exception) as exc_info:
            validate_command('git commit -m "`rm -rf /`"')
        assert exc_info.value.status_code == 400

    def test_reject_shell_injection_pipe(self):
        with pytest.raises(Exception) as exc_info:
            validate_command("git log | cat")
        assert exc_info.value.status_code == 400

    def test_reject_shell_injection_semicolon(self):
        with pytest.raises(Exception) as exc_info:
            validate_command("git status; rm -rf /")
        assert exc_info.value.status_code == 400

    def test_reject_shell_injection_ampersand(self):
        with pytest.raises(Exception) as exc_info:
            validate_command("git status && rm -rf /")
        assert exc_info.value.status_code == 400


# ---------------------------------------------------------------------------
# API endpoint tests
# ---------------------------------------------------------------------------

class TestSessionAPI:
    def test_create_session(self, client):
        resp = client.post("/api/session")
        assert resp.status_code == 200
        data = resp.json()
        assert "session_id" in data
        sid = data["session_id"]
        # Cleanup
        client.delete("/api/session", params={"session_id": sid})

    def test_delete_session(self, client, session):
        resp = client.delete("/api/session", params={"session_id": session})
        assert resp.status_code == 200

    def test_delete_nonexistent_session(self, client):
        resp = client.delete("/api/session", params={"session_id": "nonexistent"})
        assert resp.status_code == 404


class TestRunAPI:
    def test_run_valid_command(self, client, session):
        resp = client.post("/api/run", json={
            "session_id": session,
            "command": "git status",
        })
        assert resp.status_code == 200
        data = resp.json()
        assert "stdout" in data
        assert "stderr" in data
        assert "returncode" in data

    def test_run_invalid_command(self, client, session):
        resp = client.post("/api/run", json={
            "session_id": session,
            "command": "rm -rf /",
        })
        assert resp.status_code == 400

    def test_run_nonexistent_session(self, client):
        resp = client.post("/api/run", json={
            "session_id": "nonexistent",
            "command": "git status",
        })
        assert resp.status_code == 404


class TestStateAPI:
    def test_get_empty_state(self, client, session):
        resp = client.get("/api/state", params={"session_id": session})
        assert resp.status_code == 200
        data = resp.json()
        assert "commits" in data
        assert "refs" in data
        assert "head" in data
        assert "index" in data
        assert "workdir" in data
        assert "reflog" in data
        # No commits yet
        assert data["commits"] == []

    def test_get_state_nonexistent_session(self, client):
        resp = client.get("/api/state", params={"session_id": "nonexistent"})
        assert resp.status_code == 404


# ---------------------------------------------------------------------------
# Full flow integration tests
# ---------------------------------------------------------------------------

class TestFullFlow:
    def test_create_add_commit_state(self, client, session):
        """Test: create file -> add -> commit -> verify state."""
        from app.sandbox import get_session_dir
        session_dir = get_session_dir(session)

        # Create a file in the repo
        (session_dir / "hello.txt").write_text("Hello, Git!")

        # git add
        resp = client.post("/api/run", json={
            "session_id": session,
            "command": "git add hello.txt",
        })
        assert resp.status_code == 200
        assert resp.json()["returncode"] == 0

        # git commit
        resp = client.post("/api/run", json={
            "session_id": session,
            "command": 'git commit -m "initial commit"',
        })
        assert resp.status_code == 200
        assert resp.json()["returncode"] == 0

        # Get state
        resp = client.get("/api/state", params={"session_id": session})
        assert resp.status_code == 200
        state = resp.json()

        # Verify commits
        assert len(state["commits"]) == 1
        assert state["commits"][0]["message"] == "initial commit"
        assert state["commits"][0]["author"] == "learner"
        assert state["commits"][0]["parents"] == []

        # Verify refs
        assert "main" in state["refs"]["heads"]

        # Verify HEAD
        assert state["head"]["type"] == "branch"
        assert state["head"]["name"] == "main"
        assert state["head"]["hash"] != ""

        # Verify index
        assert "hello.txt" in state["index"]

        # Verify workdir is clean
        assert state["workdir"]["modified"] == []
        assert state["workdir"]["untracked"] == []
        assert state["workdir"]["staged"] == []

        # Verify reflog has entries
        assert len(state["reflog"]) >= 1

    def test_workdir_status_detection(self, client, session):
        """Test that workdir status correctly detects modified, untracked, staged files."""
        from app.sandbox import get_session_dir
        session_dir = get_session_dir(session)

        # Create and commit a file
        (session_dir / "tracked.txt").write_text("original")
        client.post("/api/run", json={"session_id": session, "command": "git add tracked.txt"})
        client.post("/api/run", json={"session_id": session, "command": 'git commit -m "add tracked"'})

        # Create an untracked file
        (session_dir / "untracked.txt").write_text("new file")

        # Modify the tracked file
        (session_dir / "tracked.txt").write_text("modified content")

        # Stage a new file
        (session_dir / "staged.txt").write_text("will be staged")
        client.post("/api/run", json={"session_id": session, "command": "git add staged.txt"})

        # Get state
        resp = client.get("/api/state", params={"session_id": session})
        state = resp.json()

        assert "untracked.txt" in state["workdir"]["untracked"]
        assert "tracked.txt" in state["workdir"]["modified"]
        assert "staged.txt" in state["workdir"]["staged"]

    def test_reflog_after_reset(self, client, session):
        """Test: commit -> commit -> reset --hard HEAD~1 -> reflog shows both."""
        from app.sandbox import get_session_dir
        session_dir = get_session_dir(session)

        # First commit
        (session_dir / "file1.txt").write_text("first")
        client.post("/api/run", json={"session_id": session, "command": "git add file1.txt"})
        resp = client.post("/api/run", json={"session_id": session, "command": 'git commit -m "first commit"'})
        assert resp.json()["returncode"] == 0

        # Second commit
        (session_dir / "file2.txt").write_text("second")
        client.post("/api/run", json={"session_id": session, "command": "git add file2.txt"})
        resp = client.post("/api/run", json={"session_id": session, "command": 'git commit -m "second commit"'})
        assert resp.json()["returncode"] == 0

        # Get state before reset to capture second commit hash
        resp = client.get("/api/state", params={"session_id": session})
        state_before = resp.json()
        assert len(state_before["commits"]) == 2

        # Reset to first commit
        resp = client.post("/api/run", json={
            "session_id": session,
            "command": "git reset --hard HEAD~1",
        })
        assert resp.json()["returncode"] == 0

        # Get state after reset
        resp = client.get("/api/state", params={"session_id": session})
        state_after = resp.json()

        # The log --all should now show only the first commit
        # (since the second commit's branch was moved back)
        assert len(state_after["commits"]) == 1
        assert state_after["commits"][0]["message"] == "first commit"

        # But reflog should still have entries for both commits and the reset
        reflog = state_after["reflog"]
        assert len(reflog) >= 3  # commit, commit, reset
        # The reflog messages should mention the reset
        reflog_messages = [e["message"] for e in reflog]
        assert any("reset" in msg for msg in reflog_messages)
        # And the original commits
        assert any("first commit" in msg for msg in reflog_messages)
        assert any("second commit" in msg for msg in reflog_messages)

    def test_branch_and_refs(self, client, session):
        """Test that branches show up in refs."""
        from app.sandbox import get_session_dir
        session_dir = get_session_dir(session)

        # Need at least one commit to create branches
        (session_dir / "init.txt").write_text("init")
        client.post("/api/run", json={"session_id": session, "command": "git add init.txt"})
        client.post("/api/run", json={"session_id": session, "command": 'git commit -m "init"'})

        # Create a feature branch
        client.post("/api/run", json={"session_id": session, "command": "git branch feature"})

        resp = client.get("/api/state", params={"session_id": session})
        state = resp.json()

        assert "main" in state["refs"]["heads"]
        assert "feature" in state["refs"]["heads"]
        # Both should point to the same commit
        assert state["refs"]["heads"]["main"] == state["refs"]["heads"]["feature"]

    def test_push_to_remote(self, client, session):
        """Test pushing to the bare remote repo and seeing remote refs."""
        from app.sandbox import get_session_dir
        session_dir = get_session_dir(session)

        # Create a commit
        (session_dir / "remote_test.txt").write_text("push me")
        client.post("/api/run", json={"session_id": session, "command": "git add remote_test.txt"})
        client.post("/api/run", json={"session_id": session, "command": 'git commit -m "for remote"'})

        # Push to origin
        resp = client.post("/api/run", json={"session_id": session, "command": "git push origin main"})
        assert resp.json()["returncode"] == 0

        # Check state has remote refs
        resp = client.get("/api/state", params={"session_id": session})
        state = resp.json()
        assert "origin/main" in state["refs"]["remotes"]
