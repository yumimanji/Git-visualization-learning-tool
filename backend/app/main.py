from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .git_runner import get_repo_state, run_git
from .sandbox import create_session, delete_session, get_session_dir
from .schemas import FileOpRequest, FileOpResponse, RepoState, RunCommandRequest, RunCommandResponse

app = FastAPI(title="Git Visual Lab API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health_check():
    return {"status": "ok", "message": "Git Visual Lab backend is running"}


@app.post("/api/session")
def create_session_endpoint():
    session_id = create_session()
    return {"session_id": session_id}


@app.post("/api/run", response_model=RunCommandResponse)
def run_command_endpoint(req: RunCommandRequest):
    session_dir = get_session_dir(req.session_id)
    return run_git(session_dir, req.command)


@app.get("/api/state", response_model=RepoState)
def get_state_endpoint(session_id: str):
    session_dir = get_session_dir(session_id)
    return get_repo_state(session_dir)


@app.post("/api/file", response_model=FileOpResponse)
def file_op_endpoint(req: FileOpRequest):
    import os
    session_dir = get_session_dir(req.session_id)

    # Prevent path traversal
    if req.name and (".." in req.name or req.name.startswith("/")):
        return FileOpResponse(stdout="", stderr="非法文件名", returncode=1)

    target = session_dir / req.name if req.name else session_dir

    if req.type == "create":
        if not req.name:
            return FileOpResponse(stdout="", stderr="缺少文件名", returncode=1)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(req.content, encoding="utf-8")
        return FileOpResponse(stdout="", stderr="", returncode=0)

    elif req.type == "edit":
        if not req.name:
            return FileOpResponse(stdout="", stderr="缺少文件名", returncode=1)
        if not target.is_file():
            return FileOpResponse(stdout="", stderr=f"文件不存在: {req.name}", returncode=1)
        target.write_text(req.content, encoding="utf-8")
        return FileOpResponse(stdout="", stderr="", returncode=0)

    elif req.type == "delete":
        if not req.name:
            return FileOpResponse(stdout="", stderr="缺少文件名", returncode=1)
        if not target.is_file():
            return FileOpResponse(stdout="", stderr=f"文件不存在: {req.name}", returncode=1)
        target.unlink()
        return FileOpResponse(stdout=f"已删除 {req.name}", stderr="", returncode=0)

    elif req.type == "read":
        if not req.name:
            return FileOpResponse(stdout="", stderr="缺少文件名", returncode=1)
        if not target.is_file():
            return FileOpResponse(stdout="", stderr=f"文件不存在: {req.name}", returncode=1)
        content = target.read_text(encoding="utf-8")
        return FileOpResponse(stdout=content or "(空文件)", stderr="", returncode=0)

    elif req.type == "list":
        files = []
        for f in sorted(session_dir.iterdir()):
            if f.name == ".git":
                continue
            files.append(f.name)
        if not files:
            return FileOpResponse(stdout="(没有文件)", stderr="", returncode=0)
        return FileOpResponse(stdout="\n".join(files), stderr="", returncode=0)

    return FileOpResponse(stdout="", stderr="不支持的操作", returncode=1)


@app.delete("/api/session")
def delete_session_endpoint(session_id: str):
    delete_session(session_id)
    return {"status": "ok", "message": "Session deleted"}
