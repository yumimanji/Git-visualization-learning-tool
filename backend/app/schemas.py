# Pydantic schemas for API request/response models

from pydantic import BaseModel


class RunCommandRequest(BaseModel):
    session_id: str
    command: str


class FileOpRequest(BaseModel):
    session_id: str
    type: str  # "create" | "edit" | "delete" | "read" | "list"
    name: str = ""
    content: str = ""


class FileOpResponse(BaseModel):
    stdout: str
    stderr: str
    returncode: int


class RunCommandResponse(BaseModel):
    stdout: str
    stderr: str
    returncode: int


class CommitChange(BaseModel):
    file: str
    type: str  # "A" | "M" | "D"
    diff: list[str] = []


class CommitInfo(BaseModel):
    hash: str
    message: str
    author: str
    timestamp: int
    parents: list[str]
    changes: list[CommitChange] | None = None


class RefsInfo(BaseModel):
    heads: dict[str, str]
    remotes: dict[str, str]
    tags: dict[str, str]


class HeadInfo(BaseModel):
    type: str  # "branch" or "detached"
    name: str | None = None
    hash: str


class WorkdirStatus(BaseModel):
    modified: list[str]
    untracked: list[str]
    deleted: list[str]
    staged: list[str]
    staged_modified: list[str]
    staged_deleted: list[str]
    conflicted: list[str] = []


class ReflogEntry(BaseModel):
    hash: str
    action: str
    message: str


class RepoState(BaseModel):
    commits: list[CommitInfo]
    refs: RefsInfo
    head: HeadInfo
    index: list[str]
    workdir: WorkdirStatus
    reflog: list[ReflogEntry]
