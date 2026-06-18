import type { Lesson } from '../components/LessonPanel.vue'

const lesson: Lesson = {
  id: 'workflow',
  title: '实战工作流',
  description: '把所有命令串起来，完整模拟一次"功能开发 → 提交 → 合并 → 打标签"的真实流程',
  steps: [
    {
      instruction: '我们来模拟一个真实项目。先建立项目骨架：`touch main.py`',
      hint: '想象这是一个 Python 项目的入口文件',
      explanation:
        '任何项目都从第一个文件开始。现在 main.py 在工作区，还没被 Git 追踪。',
      expectedCommand: 'touch main.py',
    },
    {
      instruction: '初始化项目首次提交：`git add .` → `git commit -m "init: 项目初始化"`',
      hint: '提交信息用 type: 描述 的格式是业界惯例',
      explanation:
        '这是项目的第一个 commit——基线。注意提交信息前缀 `init:`，遵循 Conventional Commits 规范（feat/fix/docs/refactor...）能让历史更清晰。',
      expectedCommand: 'git commit',
    },
    {
      instruction: '给这个稳定版本打标签：`git tag v0.1.0`',
      hint: 'tag 用来标记重要的版本节点',
      explanation:
        '`git tag` 在当前 commit 上贴一个永久标签。与分支不同，标签不会移动——它永远指向这个 commit。注意提交图中出现了 🏷 v0.1.0。版本发布时打标签是标准做法。',
      expectedCommand: 'git tag v0.1.0',
    },
    {
      instruction: '现在要开发一个新功能。从 main 切出功能分支：`git checkout -b feature/login`',
      hint: 'feature/xxx 是常见的功能分支命名',
      explanation:
        '永远不要直接在 main 上开发！切出独立的功能分支，开发出问题也不会影响主干。这是团队协作的黄金法则。',
      expectedCommand: 'git checkout -b feature/login',
    },
    {
      instruction: '开发登录功能：`touch login.py`',
      explanation: '在功能分支上自由开发，main 分支保持稳定。',
      expectedCommand: 'touch login.py',
    },
    {
      instruction: '提交功能代码：`git add .` → `git commit -m "feat: 添加登录功能"`',
      hint: 'feat: 表示新功能',
      explanation:
        '功能分支领先 main 一个 commit。提交图中两条线开始分叉。',
      expectedCommand: 'git commit',
    },
    {
      instruction: '继续完善，修个 bug：`edit login.py 完善登录逻辑` → `git add .` → `git commit -m "fix: 修复登录边界情况"`',
      explanation:
        '一个功能通常由多个小 commit 组成。每个 commit 只做一件事，方便日后回溯和 review。',
      expectedCommand: 'git commit',
    },
    {
      instruction: '开发期间 main 上有了别人的更新。切回 main：`git checkout main`',
      expectedCommand: 'git checkout main',
    },
    {
      instruction: '模拟同事的提交：`touch readme.md` → `git add .` → `git commit -m "docs: 添加说明文档"`',
      explanation:
        '现在 main 和 feature/login 各自有了新 commit——真正的分叉。这就是多人协作的日常：你开发时主干也在前进。',
      expectedCommand: 'git commit',
    },
    {
      instruction: '回到功能分支，把 main 的最新更改同步过来：`git checkout feature/login` 然后 `git rebase main`',
      hint: 'rebase 让你的功能基于最新的 main',
      explanation:
        '`git rebase main` 把你的功能 commit "嫁接"到 main 最新位置上，保持线性历史。合并前 rebase 是保持历史整洁的常见做法。如果有冲突，解决后用 `git rebase --continue`（本课无冲突）。',
      expectedCommand: 'git rebase main',
    },
    {
      instruction: '功能开发完成，切回 main 准备合并：`git checkout main`',
      expectedCommand: 'git checkout main',
    },
    {
      instruction: '合并功能分支：`git merge feature/login`',
      hint: 'rebase 过了，所以这次是 fast-forward',
      explanation:
        '因为刚才 rebase 过，feature/login 直接领先 main，合并是干净的 fast-forward。功能正式进入主干！这就是 "review 通过后 merge" 的最后一步。',
      expectedCommand: 'git merge feature/login',
    },
    {
      instruction: '功能合并完成，发布新版本标签：`git tag v0.2.0`',
      explanation:
        '新功能上线，打上 v0.2.0。现在提交图上有两个版本标签，清晰标记了项目的演进里程碑。',
      expectedCommand: 'git tag v0.2.0',
    },
    {
      instruction: '清理已合并的功能分支：`git branch -d feature/login`',
      hint: '合并后的功能分支可以安全删除',
      explanation:
        '功能已进入 main，分支指针完成使命。删除它只是去掉标签，commit 本身仍在历史中。保持分支列表干净是好习惯。',
      expectedCommand: 'git branch -d feature/login',
    },
    {
      instruction: '查看完整历史，回顾整个流程：`git log --oneline --all`',
      explanation:
        '🎉 恭喜！你完成了一次完整的真实开发流程：初始化 → 打标签 → 切功能分支 → 开发 → rebase 同步 → 合并 → 发版 → 清理。这正是专业团队每天在做的事。你已经从"只会 add/commit/push"成长为掌握完整 Git 工作流的开发者！',
      expectedCommand: 'git log',
    },
  ],
}

export default lesson
