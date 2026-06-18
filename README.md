# Git Visual Lab · Git 可视化学习实验室

**简体中文** · [English](README.en.md)

> 一个交互式的 Git 学习工具：边敲命令，边看提交图、分支指针和「工作区 / 暂存区 / 仓库」三态实时变化。专为「只会 `add` / `commit` / `push`，想真正搞懂 Git 在干什么」的人设计。

<p align="center">
  <img alt="Vue" src="https://img.shields.io/badge/Vue-3.5-42b883?logo=vue.js&logoColor=white">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-6.0-3178c6?logo=typescript&logoColor=white">
  <img alt="Vite" src="https://img.shields.io/badge/Vite-8.0-646cff?logo=vite&logoColor=white">
  <img alt="FastAPI" src="https://img.shields.io/badge/FastAPI-Python-009688?logo=fastapi&logoColor=white">
  <img alt="License" src="https://img.shields.io/badge/license-MIT-green">
</p>

---

## ✨ 这是什么

很多人会用 Git，却说不清 `merge` 和 `rebase` 到底差在哪、`reset --soft/--mixed/--hard` 各动了什么、为什么 `reflog` 能救命。**Git Visual Lab** 把这些抽象概念全部画出来：

- 每个 `commit` 是图上的一个节点，分支和 `HEAD` 是带颜色的指针；
- 每次 `add` / `commit` / `reset`，文件就在三态之间流动；
- 点开任意 commit，能看到它改了哪些文件、每行的 `+/-` diff；
- 想反复试错？沙盒模式一键重来；想要真实手感？切到 Real Git 模式，背后跑的是真正的 `git`。

配套 **6 章渐进式课程**，从三件套一路讲到「功能开发 → 评审 → 合并 → 打标签」的完整工作流，每一步都有中文讲解和命令校验。

---

## 🎯 核心特性

| 特性 | 说明 |
|---|---|
| 🪜 **双模式** | **Sandbox**：纯前端模拟引擎，刷新即重置，零依赖、零网络；**Real Git**：FastAPI 后端在隔离临时目录里调用真实 `git`，状态完全一致 |
| 🌳 **提交图** | SVG 绘制的 commit 图，分支 / `HEAD` 彩色标签、merge 双 parent 连线、`tag` 金色标记；**点击任意节点**查看该提交的改动文件与逐行 diff |
| 📦 **三态可视化** | 「工作区 / 暂存区 / 仓库」三栏并排，文件状态用颜色区分（新增 / 修改 / 暂存 / 冲突），直观感受数据流向 |
| 🧪 **冲突模拟** | 完整重现 merge 冲突：冲突标记 `<<<<<<<` / `=======` / `>>>>>>>`、解决后提交生成双 parent 的 merge commit |
| 🎓 **6 章互动课程** | 每步带「指令 / 提示 / 为什么这么做」三段式讲解，自动校验命令是否正确、进度本地持久化 |
| ⌨️ **命令自动补全** | 输入 `git c` 实时给出 ghost 提示与候选（`commit` / `checkout` / `cherry-pick`），`Tab` 补全、`→` 接受建议 |
| 💾 **进度持久化** | 课程进度、终端历史、仓库状态写入 `localStorage`，关掉页面再回来继续 |
| 📱 **响应式布局** | 桌面三栏、移动端自动堆叠 |
| 🔒 **安全沙箱** | Real Git 模式：子命令白名单 + `shlex` 解析 + 拒绝 shell 元字符 + 绝不 `shell=True` + 路径锁死在 session 目录 |

---

## 📸 截图

> 把运行后的截图放到 `docs/` 目录并替换下面的路径即可。

| 提交图 + 三态视图 | 点击查看 commit 详情 |
|---|---|
| ![overview](docs/overview.png) | ![commit-detail](docs/commit-detail.png) |

---

## 🚀 快速开始

### 前置要求

- Node.js ≥ 18
- Python ≥ 3.10 且系统已安装 `git`（**仅 Real Git 模式需要**）

### 沙盒模式（推荐，零后端）

```bash
cd frontend
npm install
npm run dev
```

打开 <http://localhost:5173>，默认即为沙盒模式，所有 Git 操作在浏览器内模拟。

### Real Git 模式（真实 `git`）

终端 1 — 启动后端：

```bash
cd backend
python -m venv venv
source venv/bin/activate          # Windows: venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

终端 2 — 启动前端：

```bash
cd frontend
npm run dev
```

打开页面后，点击顶栏 **Real Git** 按钮切换。后端会在临时目录创建独立 session，命令转发给真实 `git` 执行；切回 Sandbox 时数据互不干扰、各自保留。

---

## 📚 课程一览

| 章节 | 标题 | 内容 |
|---|---|---|
| 01 | **Git 基础三件套** | 工作区 / 暂存区 / 仓库三态、`add`、`commit`、`status`、`diff` |
| 02 | **分支与合并** | `branch`、`checkout`、`switch`、`merge`（fast-forward 与三路）、`rebase` |
| 03 | **回退与修改历史** | `reset --soft/--mixed/--hard`、`revert`、`commit --amend`、`reflog`、`cherry-pick` |
| 04 | **远程与协作** | `remote`、`fetch`、`pull`、`push`、`pull --rebase`、`--force-with-lease` |
| 05 | **冲突解决** | merge 冲突的产生原因与解决流程——日常协作最重要的技能 |
| 06 | **实战工作流** | 串起所有命令：建仓 → 打标签 → 开 feature 分支 → 开发 → rebase → 合并 → 发版 |

---

## 🧩 支持的命令

**Git 命令**（沙盒引擎与真实模式均支持）：

```
init   add    rm     mv      status  diff   log    commit
branch checkout switch merge  rebase  reset  revert cherry-pick
reflog remote fetch  push    pull    restore stash  tag    show
```

**终端内文件操作**（方便造数据，不依赖系统 shell）：

```
touch <file>            创建空文件
echo "内容" > <file>     写入文件
edit <file> <内容>       编辑文件内容
cat <file>              查看文件
rm <file>               删除文件
ls                      列出文件
clear / help            清屏 / 帮助
```

---

## 🏗️ 架构设计

核心思路是 **一份数据契约，两种执行后端**：前端组件只消费统一的 `RepoState`，完全不关心命令是被前端引擎模拟的，还是被后端真实 `git` 执行的。

```
                ┌──────────────────────────────────────┐
                │            Vue 3 组件层                │
                │  GraphView · ThreeStageView · Terminal │
                │            · LessonPanel               │
                └───────────────┬──────────────────────┘
                                │  消费统一的 RepoState
              ┌─────────────────┴──────────────────┐
              ▼                                     ▼
   ┌────────────────────┐              ┌────────────────────────┐
   │   Sandbox 引擎      │              │   Real Git 后端 (FastAPI)│
   │  engine/*.ts        │              │  git_runner.py          │
   │  纯前端模拟 git      │              │  subprocess 调真实 git   │
   └────────────────────┘              └────────────────────────┘
```

`frontend/src/engine/types.ts` 与 `backend/app/schemas.py` 的字段保持**完全一致**，这是两种模式可以无缝切换的关键。

### 目录结构

```
git_command_learn/
├── frontend/                        # Vue 3 + TypeScript + Vite
│   ├── src/
│   │   ├── components/
│   │   │   ├── GraphView.vue         # SVG 提交图 + commit 详情面板
│   │   │   ├── ThreeStageView.vue    # 工作区/暂存区/仓库三态
│   │   │   ├── Terminal.vue          # 终端交互 + 命令自动补全
│   │   │   └── LessonPanel.vue       # 课程面板与步骤校验
│   │   ├── engine/                   # 沙盒模式：纯前端 Git 模拟引擎
│   │   │   ├── repo.ts               # SimRepo 数据模型（沙盒/真实统一契约）
│   │   │   ├── commands.ts           # add/commit/merge/rebase/tag... 实现
│   │   │   ├── parser.ts             # 命令解析
│   │   │   └── types.ts              # RepoState 等共享类型
│   │   ├── lessons/                  # 6 章课程内容
│   │   └── stores/                   # Pinia 状态管理 + 持久化
│   └── package.json
├── backend/                          # FastAPI（Real Git 模式）
│   ├── app/
│   │   ├── main.py                   # API 路由
│   │   ├── git_runner.py             # git 调用 + 安全白名单
│   │   ├── sandbox.py                # session / 临时仓库管理
│   │   └── schemas.py                # pydantic 数据模型
│   ├── tests/                        # pytest 测试
│   └── requirements.txt
└── README.md
```

### 后端 API

| 方法 | 路径 | 说明 |
|---|---|---|
| `GET`    | `/api/health`  | 健康检查 |
| `POST`   | `/api/session` | 创建 session 与临时仓库 |
| `POST`   | `/api/run`     | 执行单条 git 命令 |
| `GET`    | `/api/state`   | 返回 commits / refs / HEAD / 工作区状态 |
| `POST`   | `/api/file`    | 文件操作（create/edit/delete/read/list） |
| `DELETE` | `/api/session` | 删除 session |

---

## 🔐 安全说明（Real Git 模式）

后端直接调用系统 `git`，因此做了多层防护：

- **子命令白名单**：只放行已知的安全子命令，其余一律拒绝；
- **参数解析**：用 `shlex.split` 解析，拒绝含 `; | & $ \`` 等 shell 元字符的输入；
- **绝不 `shell=True`**：始终以参数列表形式调用 `subprocess`；
- **路径隔离**：`cwd` 锁死在该 session 的临时目录，文件 API 拒绝 `..` 与绝对路径；
- **「远程」为本地裸仓库**：`remote` / `push` / `pull` 用本地 bare 仓库模拟，**不发起任何真实网络请求**。

---

## 🧪 测试

```bash
# 前端引擎单测（Vitest）
cd frontend && npm run test

# 后端 API 测试（pytest）
cd backend && ./run_tests.sh
```

---

## 🛠️ 如何添加新课程

1. 在 `frontend/src/lessons/` 下新建文件，例如 `07-advanced.ts`；
2. 按 `Lesson` 接口定义课程，每个 step 包含 `instruction`（中文指令）、`expectedCommand`（校验命令）、可选的 `hint` 与 `explanation`：

   ```ts
   import type { Lesson } from '../components/LessonPanel.vue'

   const lesson: Lesson = {
     id: 'advanced',
     title: '高级技巧',
     description: '一句话介绍这一章',
     steps: [
       {
         instruction: '创建一个文件：`touch demo.txt`',
         expectedCommand: 'touch demo.txt',
         hint: '可选的提示',
         explanation: '可选：完成后展示「为什么」',
       },
     ],
   }

   export default lesson
   ```

3. 在 `frontend/src/lessons/index.ts` 中导入并加入 `allLessons` 数组。

> 命令校验采用 **token 前缀匹配**：`expectedCommand: 'git commit'` 能被 `git commit -m "..."` 触发，但 `git add hello.txt` 不会被 `git add .` 误判。

---

## 🗺️ 不做的事

为保持聚焦，以下内容刻意不实现：

- 不接真实 GitHub / 不做 OAuth —— 「远程」全部用本地 bare 仓库模拟；
- 不做账号系统 / 服务端持久化 —— 进度只存浏览器 `localStorage`；
- 不做多人协作 —— 一个浏览器一个 session。

---

## 📄 License

[MIT](LICENSE)
