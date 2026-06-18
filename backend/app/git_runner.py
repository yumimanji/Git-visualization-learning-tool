# Git command runner - executes git commands in sandbox or real mode

import re
import shlex
import subprocess
from pathlib import Path

from fastapi import HTTPException

from .schemas import (
    CommitInfo,
    HeadInfo,
    ReflogEntry,
    RefsInfo,
    RepoState,
    RunCommandResponse,
    WorkdirStatus,
)

ALLOWED_SUBCOMMANDS = {
    "init", "add", "rm", "mv", "status", "diff", "log", "commit",
    "branch", "checkout", "switch", "merge", "rebase", "reset", "revert",
    "cherry-pick", "reflog", "remote", "fetch", "push", "pull", "restore",
    "stash", "tag", "show",
}

# Shell metacharacters that must never appear in any argument
SHELL_META_CHARS = re.compile(r"[;|&$`]")


def validate_command(command: str) -> list[str]:
    """Parse and validate a git command string. Returns the args list.

    Raises HTTPException(400) if the command is invalid or disallowed.
    """
    # Check for shell metacharacters in the raw command
    # We need to be careful: $ and ` can appear in shlex-quoted strings
    # but we reject them outright for safety
    if SHELL_META_CHARS.search(command):
        raise HTTPException(
            status_code=400,
            detail="Shell metacharacters are not allowed in commands",
        )

    try:
        args = shlex.split(command)
    except ValueError as e:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid command syntax: {e}",
        )

    if not args:
        raise HTTPException(status_code=400, detail="Empty command")

    if args[0] != "git":
        raise HTTPException(
            status_code=400,
            detail="Only git commands are allowed",
        )

    if len(args) < 2:
        raise HTTPException(
            status_code=400,
            detail="Missing git subcommand",
        )

    subcommand = args[1]
    if subcommand not in ALLOWED_SUBCOMMANDS:
        raise HTTPException(
            status_code=400,
            detail=f"Git subcommand not allowed: {subcommand}",
        )

    return args


def run_git(session_dir: Path, command: str) -> RunCommandResponse:
    """Validate and execute a git command in the given session directory."""
    args = validate_command(command)

    try:
        result = subprocess.run(
            args,
            cwd=str(session_dir),
            capture_output=True,
            text=True,
            timeout=10,
        )
    except subprocess.TimeoutExpired:
        raise HTTPException(
            status_code=500,
            detail="Command timed out after 10 seconds",
        )
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Command execution failed: {e}",
        )

    return RunCommandResponse(
        stdout=result.stdout,
        stderr=result.stderr,
        returncode=result.returncode,
    )


def _run_internal(session_dir: Path, args: list[str]) -> subprocess.CompletedProcess:
    """Run a git command internally (no validation needed, used for state queries)."""
    return subprocess.run(
        args,
        cwd=str(session_dir),
        capture_output=True,
        text=True,
        timeout=10,
    )


def _get_commits(session_dir: Path) -> list[CommitInfo]:
    """Get all commits from all branches."""
    result = _run_internal(
        session_dir,
        ["git", "log", "--all", "--format=%H|%P|%s|%an|%at", "--topo-order"],
    )
    commits = []
    if result.returncode != 0 or not result.stdout.strip():
        return commits

    for line in result.stdout.strip().split("\n"):
        if not line.strip():
            continue
        parts = line.split("|", 4)
        if len(parts) < 5:
            continue
        hash_val, parents_str, message, author, timestamp_str = parts
        parents = parents_str.split() if parents_str.strip() else []
        try:
            timestamp = int(timestamp_str)
        except ValueError:
            timestamp = 0
        commits.append(CommitInfo(
            hash=hash_val,
            message=message,
            author=author,
            timestamp=timestamp,
            parents=parents,
            changes=_get_commit_changes(session_dir, hash_val, parents),
        ))
    return commits


def _get_commit_changes(session_dir: Path, commit_hash: str, parents: list[str]):
    """Compute files changed by a commit vs its first parent, with a unified diff."""
    from .schemas import CommitChange

    # For root commit (no parents), diff against the empty tree
    base = parents[0] if parents else "4b825dc642cb6eb9a060e54bf8d69288fbee4904"
    name_status = _run_internal(
        session_dir,
        ["git", "diff", "--name-status", base, commit_hash],
    )
    if name_status.returncode != 0 or not name_status.stdout.strip():
        return []

    changes = []
    for line in name_status.stdout.strip().split("\n"):
        parts = line.split("\t")
        if len(parts) < 2:
            continue
        status = parts[0][0]  # A / M / D (ignore rename scores)
        filename = parts[-1]
        if status not in ("A", "M", "D"):
            status = "M"

        diff_out = _run_internal(
            session_dir,
            ["git", "diff", base, commit_hash, "--", filename],
        )
        diff_lines = [
            ln for ln in diff_out.stdout.split("\n")
            if ln.startswith("+") or ln.startswith("-")
            if not ln.startswith("+++") and not ln.startswith("---")
        ]
        changes.append(CommitChange(file=filename, type=status, diff=diff_lines))
    return changes


def _get_refs(session_dir: Path) -> RefsInfo:
    """Get all refs (branches, remotes, tags)."""
    heads: dict[str, str] = {}
    remotes: dict[str, str] = {}
    tags: dict[str, str] = {}

    # Local branches
    result = _run_internal(
        session_dir,
        ["git", "branch", "--format=%(refname:short) %(objectname:short)"],
    )
    if result.returncode == 0 and result.stdout.strip():
        for line in result.stdout.strip().split("\n"):
            line = line.strip()
            if not line:
                continue
            parts = line.rsplit(" ", 1)
            if len(parts) == 2:
                heads[parts[0]] = parts[1]

    # Remote branches
    result = _run_internal(
        session_dir,
        ["git", "branch", "-r", "--format=%(refname:short) %(objectname:short)"],
    )
    if result.returncode == 0 and result.stdout.strip():
        for line in result.stdout.strip().split("\n"):
            line = line.strip()
            if not line:
                continue
            parts = line.rsplit(" ", 1)
            if len(parts) == 2:
                name = parts[0]
                if name.endswith("/HEAD"):
                    continue
                remotes[name] = parts[1]

    # Tags
    result = _run_internal(
        session_dir,
        ["git", "tag", "--format=%(refname:short) %(objectname:short)"],
    )
    if result.returncode == 0 and result.stdout.strip():
        for line in result.stdout.strip().split("\n"):
            line = line.strip()
            if not line:
                continue
            parts = line.rsplit(" ", 1)
            if len(parts) == 2:
                tags[parts[0]] = parts[1]

    return RefsInfo(heads=heads, remotes=remotes, tags=tags)


def _get_head(session_dir: Path) -> HeadInfo:
    """Get the current HEAD reference."""
    # Try to get the symbolic ref (branch name)
    result = _run_internal(
        session_dir,
        ["git", "symbolic-ref", "HEAD"],
    )
    if result.returncode == 0:
        ref = result.stdout.strip()
        # refs/heads/main -> main
        branch_name = ref.replace("refs/heads/", "")
        # Get the hash
        hash_result = _run_internal(
            session_dir,
            ["git", "rev-parse", "HEAD"],
        )
        hash_val = hash_result.stdout.strip() if hash_result.returncode == 0 else ""
        return HeadInfo(type="branch", name=branch_name, hash=hash_val)

    # Detached HEAD
    hash_result = _run_internal(
        session_dir,
        ["git", "rev-parse", "HEAD"],
    )
    if hash_result.returncode == 0:
        return HeadInfo(type="detached", name=None, hash=hash_result.stdout.strip())

    # No commits yet
    return HeadInfo(type="branch", name="main", hash="")


def _get_index(session_dir: Path) -> list[str]:
    """Get the list of files in the index (staging area)."""
    result = _run_internal(
        session_dir,
        ["git", "ls-files"],
    )
    if result.returncode != 0 or not result.stdout.strip():
        return []
    return [f for f in result.stdout.strip().split("\n") if f.strip()]


def _get_workdir_status(session_dir: Path) -> WorkdirStatus:
    """Get working directory and staging area status using git status --porcelain."""
    result = _run_internal(
        session_dir,
        ["git", "status", "--porcelain"],
    )

    modified: list[str] = []
    untracked: list[str] = []
    deleted: list[str] = []
    staged: list[str] = []
    staged_modified: list[str] = []
    staged_deleted: list[str] = []
    conflicted: list[str] = []

    if result.returncode != 0 or not result.stdout.strip():
        return WorkdirStatus(
            modified=modified,
            untracked=untracked,
            deleted=deleted,
            staged=staged,
            staged_modified=staged_modified,
            staged_deleted=staged_deleted,
            conflicted=conflicted,
        )

    for line in result.stdout.split("\n"):
        if len(line) < 3:
            continue
        # Porcelain format: XY filename
        # X = index status, Y = working tree status
        x = line[0]  # staged status
        y = line[1]  # working tree status
        filename = line[3:]

        # Unmerged (conflict) states: UU, AA, DD, AU, UA, DU, UD
        if x == "U" or y == "U" or (x == "A" and y == "A") or (x == "D" and y == "D"):
            conflicted.append(filename)
            continue

        # Working tree changes
        if y == "M":
            modified.append(filename)
        elif y == "D":
            deleted.append(filename)
        elif y == "?":
            untracked.append(filename)

        # Staged changes
        if x == "A":
            staged.append(filename)
        elif x == "M":
            staged_modified.append(filename)
        elif x == "D":
            staged_deleted.append(filename)

    return WorkdirStatus(
        modified=modified,
        untracked=untracked,
        deleted=deleted,
        staged=staged,
        staged_modified=staged_modified,
        staged_deleted=staged_deleted,
        conflicted=conflicted,
    )


def _get_reflog(session_dir: Path) -> list[ReflogEntry]:
    """Get the reflog entries."""
    result = _run_internal(
        session_dir,
        ["git", "reflog", "--format=%H|%gd|%gs"],
    )
    entries: list[ReflogEntry] = []
    if result.returncode != 0 or not result.stdout.strip():
        return entries

    for line in result.stdout.strip().split("\n"):
        if not line.strip():
            continue
        parts = line.split("|", 2)
        if len(parts) < 3:
            continue
        hash_val, ref_selector, action = parts
        message = f"{ref_selector}: {action}"
        entries.append(ReflogEntry(
            hash=hash_val,
            action=action,
            message=message,
        ))
    return entries


def get_repo_state(session_dir: Path) -> RepoState:
    """Collect the complete repository state."""
    return RepoState(
        commits=_get_commits(session_dir),
        refs=_get_refs(session_dir),
        head=_get_head(session_dir),
        index=_get_index(session_dir),
        workdir=_get_workdir_status(session_dir),
        reflog=_get_reflog(session_dir),
    )
