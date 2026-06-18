# Git Visual Lab

[简体中文](README.md) · **English**

> An interactive Git learning tool: type commands and watch the commit graph, branch pointers, and the "working directory / staging area / repository" three stages change in real time. Built for people who can do `add` / `commit` / `push` but want to truly understand what Git is doing under the hood.

<p align="center">
  <img alt="Vue" src="https://img.shields.io/badge/Vue-3.5-42b883?logo=vue.js&logoColor=white">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-6.0-3178c6?logo=typescript&logoColor=white">
  <img alt="Vite" src="https://img.shields.io/badge/Vite-8.0-646cff?logo=vite&logoColor=white">
  <img alt="FastAPI" src="https://img.shields.io/badge/FastAPI-Python-009688?logo=fastapi&logoColor=white">
  <img alt="License" src="https://img.shields.io/badge/license-MIT-green">
</p>

---

## ✨ What is this

Plenty of people can use Git but can't explain how `merge` differs from `rebase`, what `reset --soft/--mixed/--hard` actually move, or why `reflog` can save your day. **Git Visual Lab** draws all of these abstract concepts out:

- every `commit` is a node on the graph; branches and `HEAD` are colored pointers;
- every `add` / `commit` / `reset` makes files flow between the three stages;
- click any commit to see which files it changed and the per-line `+/-` diff;
- want to experiment freely? Sandbox mode resets in one click. Want the real thing? Switch to Real Git mode, backed by an actual `git`.

It ships with **6 progressive lessons**, from the three stages all the way to a complete "feature development → review → merge → tag" workflow, with Chinese explanations and command validation at every step.

> The in-app UI is in Chinese (Git terms kept in English). This document is the English guide to the project.

---

## 🎯 Key Features

| Feature | Description |
|---|---|
| 🪜 **Dual mode** | **Sandbox**: a pure front-end simulation engine — refresh to reset, zero dependencies, zero network. **Real Git**: a FastAPI backend runs a real `git` inside an isolated temp directory, with identical state. |
| 🌳 **Commit graph** | An SVG commit graph with colored branch / `HEAD` labels, merge two-parent edges, and golden `tag` markers. **Click any node** to inspect that commit's changed files and per-line diff. |
| 📦 **Three-stage view** | "Working directory / staging area / repository" laid out side by side; file states are color-coded (new / modified / staged / conflicted) so you can feel the data flow. |
| 🧪 **Conflict simulation** | Fully reproduces merge conflicts: conflict markers `<<<<<<<` / `=======` / `>>>>>>>`, and resolving them produces a two-parent merge commit. |
| 🎓 **6 interactive lessons** | Each step has a three-part "instruction / hint / why" explanation, automatic command validation, and locally persisted progress. |
| ⌨️ **Command autocomplete** | Type `git c` to get a live ghost hint and candidates (`commit` / `checkout` / `cherry-pick`); `Tab` to complete, `→` to accept the suggestion. |
| 💾 **Progress persistence** | Lesson progress, terminal history, and repo state are written to `localStorage` — close the page and pick up where you left off. |
| 📱 **Responsive layout** | Three columns on desktop, auto-stacked on mobile. |
| 🔒 **Secure sandbox** | Real Git mode: subcommand allowlist + `shlex` parsing + rejection of shell metacharacters + never `shell=True` + paths locked to the session directory. |

---

## 📸 Screenshots

> Drop your screenshots into the `docs/` directory and update the paths below.

| Commit graph + three-stage view | Click to view commit detail |
|---|---|
| ![overview](docs/overview.png) | ![commit-detail](docs/commit-detail.png) |

---

## 🚀 Getting Started

### Prerequisites

- Node.js ≥ 18
- Python ≥ 3.10 with `git` installed (**Real Git mode only**)

### Sandbox mode (recommended, no backend)

```bash
cd frontend
npm install
npm run dev
```

Open <http://localhost:5173>. It starts in sandbox mode by default, simulating all Git operations in the browser.

### Real Git mode (actual `git`)

Terminal 1 — start the backend:

```bash
cd backend
python -m venv venv
source venv/bin/activate          # Windows: venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

Terminal 2 — start the frontend:

```bash
cd frontend
npm run dev
```

Once the page loads, click the **Real Git** button in the top bar to switch. The backend creates an isolated session in a temp directory and forwards commands to a real `git`; switching back to Sandbox keeps the two states independent.

---

## 📚 Lessons

| # | Title | Topics |
|---|---|---|
| 01 | **Git basics (the three stages)** | working dir / staging / repository, `add`, `commit`, `status`, `diff` |
| 02 | **Branching & merging** | `branch`, `checkout`, `switch`, `merge` (fast-forward & three-way), `rebase` |
| 03 | **Undo & rewriting history** | `reset --soft/--mixed/--hard`, `revert`, `commit --amend`, `reflog`, `cherry-pick` |
| 04 | **Remotes & collaboration** | `remote`, `fetch`, `pull`, `push`, `pull --rebase`, `--force-with-lease` |
| 05 | **Resolving conflicts** | why merge conflicts happen and how to resolve them — the most important everyday skill |
| 06 | **Real-world workflow** | tying it all together: init → tag → feature branch → develop → rebase → merge → release |

---

## 🧩 Supported Commands

**Git commands** (supported by both the sandbox engine and Real Git mode):

```
init   add    rm     mv      status  diff   log    commit
branch checkout switch merge  rebase  reset  revert cherry-pick
reflog remote fetch  push    pull    restore stash  tag    show
```

**In-terminal file operations** (handy for setting up data without a system shell):

```
touch <file>            create an empty file
echo "text" > <file>    write to a file
edit <file> <text>      edit file content
cat <file>              view a file
rm <file>               delete a file
ls                      list files
clear / help            clear screen / help
```

---

## 🏗️ Architecture

The core idea is **one data contract, two execution backends**: the Vue components consume a unified `RepoState` and don't care whether a command was simulated by the front-end engine or executed by a real `git` on the backend.

```
                ┌──────────────────────────────────────┐
                │            Vue 3 component layer       │
                │  GraphView · ThreeStageView · Terminal │
                │            · LessonPanel               │
                └───────────────┬──────────────────────┘
                                │  consumes a unified RepoState
              ┌─────────────────┴──────────────────┐
              ▼                                     ▼
   ┌────────────────────┐              ┌────────────────────────┐
   │   Sandbox engine    │              │  Real Git backend (FastAPI)│
   │  engine/*.ts        │              │  git_runner.py          │
   │  pure front-end sim  │              │  subprocess → real git  │
   └────────────────────┘              └────────────────────────┘
```

`frontend/src/engine/types.ts` and `backend/app/schemas.py` keep **identical fields** — that's the key that lets the two modes switch seamlessly.

### Project structure

```
git_command_learn/
├── frontend/                        # Vue 3 + TypeScript + Vite
│   ├── src/
│   │   ├── components/
│   │   │   ├── GraphView.vue         # SVG commit graph + commit detail panel
│   │   │   ├── ThreeStageView.vue    # working dir / staging / repository
│   │   │   ├── Terminal.vue          # terminal interaction + autocomplete
│   │   │   └── LessonPanel.vue       # lesson panel & step validation
│   │   ├── engine/                   # sandbox mode: pure front-end Git engine
│   │   │   ├── repo.ts               # SimRepo data model (shared contract)
│   │   │   ├── commands.ts           # add/commit/merge/rebase/tag... impl
│   │   │   ├── parser.ts             # command parsing
│   │   │   └── types.ts              # RepoState and shared types
│   │   ├── lessons/                  # 6 lessons
│   │   └── stores/                   # Pinia state + persistence
│   └── package.json
├── backend/                          # FastAPI (Real Git mode)
│   ├── app/
│   │   ├── main.py                   # API routes
│   │   ├── git_runner.py             # git invocation + security allowlist
│   │   ├── sandbox.py                # session / temp repo management
│   │   └── schemas.py                # pydantic data models
│   ├── tests/                        # pytest tests
│   └── requirements.txt
└── README.md
```

### Backend API

| Method | Path | Description |
|---|---|---|
| `GET`    | `/api/health`  | health check |
| `POST`   | `/api/session` | create a session and temp repo |
| `POST`   | `/api/run`     | run a single git command |
| `GET`    | `/api/state`   | return commits / refs / HEAD / working-dir status |
| `POST`   | `/api/file`    | file operations (create/edit/delete/read/list) |
| `DELETE` | `/api/session` | delete a session |

---

## 🔐 Security (Real Git mode)

The backend invokes the system `git` directly, so it has several layers of protection:

- **Subcommand allowlist**: only known-safe subcommands are permitted; everything else is rejected;
- **Argument parsing**: parsed with `shlex.split`, rejecting input containing shell metacharacters such as `; | & $ \``;
- **Never `shell=True`**: `subprocess` is always invoked with an argument list;
- **Path isolation**: `cwd` is locked to the session's temp directory; the file API rejects `..` and absolute paths;
- **"Remotes" are local bare repos**: `remote` / `push` / `pull` are simulated with local bare repositories — **no real network requests are made**.

---

## 🧪 Testing

```bash
# Front-end engine unit tests (Vitest)
cd frontend && npm run test

# Backend API tests (pytest)
cd backend && ./run_tests.sh
```

---

## 🛠️ Adding a New Lesson

1. Create a file under `frontend/src/lessons/`, e.g. `07-advanced.ts`;
2. Define the lesson against the `Lesson` interface. Each step has `instruction` (the prompt), `expectedCommand` (the validation command), and optional `hint` / `explanation`:

   ```ts
   import type { Lesson } from '../components/LessonPanel.vue'

   const lesson: Lesson = {
     id: 'advanced',
     title: 'Advanced Techniques',
     description: 'one-line summary of this chapter',
     steps: [
       {
         instruction: 'Create a file: `touch demo.txt`',
         expectedCommand: 'touch demo.txt',
         hint: 'optional hint',
         explanation: 'optional: show the "why" after completion',
       },
     ],
   }

   export default lesson
   ```

3. Import it in `frontend/src/lessons/index.ts` and add it to the `allLessons` array.

> Command validation uses **token-prefix matching**: `expectedCommand: 'git commit'` is triggered by `git commit -m "..."`, but `git add hello.txt` is not falsely matched by `git add .`.

---

## 🗺️ Non-Goals

To stay focused, the following are intentionally out of scope:

- No real GitHub / no OAuth — "remotes" are all simulated with local bare repos;
- No accounts / no server-side persistence — progress lives only in the browser's `localStorage`;
- No multi-user collaboration — one browser, one session.

---

## 📄 License

[MIT](LICENSE)
