import type { Lesson } from '../components/LessonPanel.vue'

const lesson: Lesson = {
  id: 'history',
  title: '回退与修改历史',
  description: '掌握 reset 三模式、revert、amend、reflog——学会"后悔药"',
  steps: [
    {
      instruction: '先建立 3 个 commit。创建文件：`touch app.js`',
      expectedCommand: 'touch app.js',
    },
    {
      instruction: '`git add .` → `git commit -m "创建 app.js"`',
      expectedCommand: 'git commit',
    },
    {
      instruction: '`touch utils.js` → `git add .` → `git commit -m "添加 utils.js"`',
      expectedCommand: 'git commit',
    },
    {
      instruction: '`touch config.js` → `git add .` → `git commit -m "添加 config.js"`',
      expectedCommand: 'git commit',
    },
    {
      instruction: '查看历史确认有 3 个 commit：`git log --oneline`',
      explanation: '你应该能看到 3 个 commit，最新的在最上面。记住最新 commit 的 hash，接下来我们要回退。',
      expectedCommand: 'git log',
    },
    {
      instruction: '🟢 reset --soft：只移动 HEAD：`git reset --soft HEAD~1`',
      hint: 'HEAD~1 表示"HEAD 的上一个 commit"',
      explanation:
        '`--soft` 只移动 HEAD 指针到上一个 commit，暂存区和工作目录不变。config.js 的更改仍在暂存区中——你可以直接重新 commit。适用于：修改最近的 commit message 或合并多个 commit。注意三态视图中暂存区还有 config.js！',
      expectedCommand: 'git reset --soft',
    },
    {
      instruction: '确认暂存区还有内容：`git status`',
      explanation: 'config.js 显示为 "staged"——证明 --soft 只回退了指针，暂存区完好无损。',
      expectedCommand: 'git status',
    },
    {
      instruction: '重新提交恢复：`git commit -m "重新提交 config.js"`',
      expectedCommand: 'git commit',
    },
    {
      instruction: '🟡 reset --mixed：移动 HEAD + 清暂存区：`git reset HEAD~1`',
      hint: '--mixed 是默认模式，可以省略不写',
      explanation:
        '`--mixed`（默认）移动 HEAD 并重置暂存区为新 HEAD 的状态，但工作目录不变。文件还在磁盘上，只是需要重新 `git add`。注意三态视图中暂存区的 config.js 消失了，但工作区还有。',
      expectedCommand: 'git reset',
    },
    {
      instruction: '确认工作区文件还在：`git status`',
      explanation: 'config.js 变成了 untracked——工作目录的文件还在，但 Git 暂存区不再追踪它。需要重新 add。',
      expectedCommand: 'git status',
    },
    {
      instruction: '恢复：`git add .` → `git commit -m "再次提交 config.js"`',
      expectedCommand: 'git commit',
    },
    {
      instruction: '🔴 reset --hard：全部回退（危险！）：`git reset --hard HEAD~1`',
      hint: '⚠️ 这会丢弃工作区更改！',
      explanation:
        '`--hard` 移动 HEAD + 清暂存区 + 工作目录恢复为目标 commit 的状态。config.js 从磁盘上消失了！三态视图中所有栏都回到了上一个 commit 的状态。这是唯一会导致"数据丢失"的 reset 模式。',
      expectedCommand: 'git reset --hard',
    },
    {
      instruction: '别慌！查看 reflog 找回丢失的 commit：`git reflog`',
      hint: 'reflog 记录了 HEAD 的每一次移动',
      explanation:
        '虽然 config.js 似乎丢了，但 reflog 记录了 HEAD 的所有移动历史。你可以在输出中找到被 reset 掉的 commit 的 hash。**reflog 是你的安全网**——几乎所有操作都可以通过它恢复！',
      expectedCommand: 'git reflog',
    },
    {
      instruction: '从 reflog 中找到包含 "再次提交 config.js" 的那行 hash，然后执行 `git reset --hard <hash>` 恢复',
      hint: '复制 reflog 输出中对应行开头的 hash 值',
      explanation:
        'config.js 回来了！这证明了 Git 的核心原则：**已经 commit 过的内容几乎永远不会真正丢失**。reflog 默认保留 90 天。这就是为什么 commit 很重要——即使 reset --hard 也能救回来。',
      expectedCommand: 'git reset --hard',
    },
    {
      instruction: '学习安全撤销：先准备一个要撤销的 commit → `touch mistake.txt` → `git add .` → `git commit -m "错误的提交"`',
      expectedCommand: 'git commit',
    },
    {
      instruction: '用 revert 安全撤销：`git revert HEAD`',
      hint: 'revert 创建新 commit 而不是修改历史',
      explanation:
        '`revert` 与 reset 完全不同：它不修改历史，而是创建一个新 commit 来"反转"指定 commit 的更改。提交图中多了一个 Revert 节点。在团队协作中更安全，因为不改变已推送的历史。规则：本地未 push 的用 reset，已 push 的用 revert。',
      expectedCommand: 'git revert',
    },
    {
      instruction: '试试修改最近的 commit：`touch oops.txt` → `git add .` → `git commit -m "临时信息"`',
      expectedCommand: 'git commit',
    },
    {
      instruction: '用 --amend 修正：`git commit --amend -m "正确的提交信息"`',
      hint: 'amend 用新 commit 替换最近一个',
      explanation:
        '`--amend` 用新 commit 替换最近的 commit（新 hash，旧 commit 仍在 reflog 中）。适用于：修改 commit message、补充遗漏的文件。⚠️ 不要 amend 已 push 的 commit。',
      expectedCommand: 'git commit --amend',
    },
    {
      instruction: '最后学 cherry-pick。先创建分支：`git checkout -b pick-source` → `touch cherry.txt` → `git add .` → `git commit -m "想要的功能"`',
      expectedCommand: 'git commit',
    },
    {
      instruction: '记下当前 commit hash，切回 main：`git log --oneline` 然后 `git checkout main`',
      expectedCommand: 'git checkout main',
    },
    {
      instruction: '摘取那个 commit：`git cherry-pick <hash>`（用刚才记下的 hash）',
      hint: '只需要其他分支某一个 commit 时用 cherry-pick',
      explanation:
        'cherry-pick 从其他分支"摘取"一个 commit 的更改应用到当前分支，创建新 commit（新 hash，相同内容）。适用于：只需要某个 bug fix 而不是整个分支的情况。',
      expectedCommand: 'git cherry-pick',
    },
  ],
}

export default lesson
