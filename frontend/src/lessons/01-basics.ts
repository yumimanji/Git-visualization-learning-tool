import type { Lesson } from '../components/LessonPanel.vue'

const lesson: Lesson = {
  id: 'basics',
  title: 'Git 基础三件套',
  description: '理解工作区、暂存区、仓库三个区域的概念和数据流',
  steps: [
    {
      instruction: '让我们开始！创建一个文件：输入 `touch hello.txt`',
      hint: 'touch 命令会创建一个空文件',
      explanation:
        '文件此时只存在于工作区（Working Directory）。注意右侧三态视图中，只有"工作区"列出现了这个文件，暂存区和仓库都是空的。',
      expectedCommand: 'touch hello.txt',
    },
    {
      instruction: '看看 Git 怎么看待这个新文件：输入 `git status`',
      hint: 'git status 是你最常用的命令之一',
      explanation:
        'Git 告诉你有一个 untracked file（未追踪的文件）。Git 默认不会追踪新文件，你需要用 `git add` 明确告诉它。',
      expectedCommand: 'git status',
    },
    {
      instruction: '将文件添加到暂存区（Staging Area）：输入 `git add hello.txt`',
      hint: 'git add <文件名> 可以将指定文件暂存',
      explanation:
        '`git add` 将文件的当前快照复制到暂存区。注意三态视图中文件从"工作区"出现在了"暂存区"列。暂存区就像一个"待提交清单"。',
      expectedCommand: 'git add hello.txt',
    },
    {
      instruction: '再次查看状态：输入 `git status`',
      hint: '养成多看 status 的好习惯',
      explanation:
        '现在文件显示为 "Changes to be committed"（即将被提交的更改），说明它已经在暂存区中等待提交了。',
      expectedCommand: 'git status',
    },
    {
      instruction: '创建你的第一个 commit：输入 `git commit -m "添加 hello.txt"`',
      hint: '-m 后面跟提交信息，用引号包裹',
      explanation:
        '`git commit` 将暂存区的所有内容保存为一个快照（commit）。这个快照是永久的，你随时可以回到这个状态。注意提交图（Commit Graph）中出现了第一个节点！',
      expectedCommand: 'git commit',
    },
    {
      instruction: '创建更多文件来练习：输入 `touch style.css`',
      hint: '和之前一样使用 touch 命令',
      explanation:
        '新文件 style.css 出现在三态视图的"工作区"列中，状态为 untracked。',
      expectedCommand: 'touch style.css',
    },
    {
      instruction: '修改已有文件：输入 `edit hello.txt Hello World`',
      hint: 'edit 命令可以向文件写入内容',
      explanation:
        '你修改了一个已经被 Git 追踪的文件。注意三态视图中 hello.txt 在工作区显示为黄色（已修改 modified），但暂存区中的版本还是旧的。',
      expectedCommand: 'edit hello.txt',
    },
    {
      instruction: '只暂存 hello.txt 的修改（不暂存 style.css）：输入 `git add hello.txt`',
      hint: '只写要暂存的文件名，不要用 git add .',
      explanation:
        '`git add` 让你精确控制哪些更改进入下次 commit。这就是暂存区存在的意义——你可以把一次工作中的多个修改拆分成多个有意义的 commit。',
      expectedCommand: 'git add hello.txt',
    },
    {
      instruction: '查看工作区与暂存区的差异：输入 `git diff`',
      hint: 'git diff 默认对比工作区和暂存区',
      explanation:
        '`git diff` 显示工作区中尚未暂存的更改。style.css 是新文件还没有被追踪，hello.txt 的修改已经暂存所以不会显示在 diff 中。',
      expectedCommand: 'git diff',
    },
    {
      instruction: '提交已暂存的更改：输入 `git commit -m "更新 hello.txt"`',
      hint: '只有暂存区的内容会被提交',
      explanation:
        '注意：只有 hello.txt 的修改被提交了，style.css 仍然是 untracked 状态。这说明 commit 只包含暂存区中的内容。三态视图中 style.css 依然只出现在工作区。',
      expectedCommand: 'git commit',
    },
    {
      instruction: '用 `.` 一次暂存所有更改：输入 `git add .`',
      hint: '. 代表当前目录下的所有文件',
      explanation:
        '`git add .` 将当前目录下所有未暂存的更改添加到暂存区。在实际项目中要小心使用，确保不会把不需要的文件加进去（比如 .env 密钥文件）。',
      expectedCommand: 'git add .',
    },
    {
      instruction: '完成最后一次提交：输入 `git commit -m "添加 style.css"`',
      hint: '提交信息应该简洁说明这次改了什么',
      explanation:
        '恭喜！你已经理解了 Git 的核心三件套：工作区 → `git add` → 暂存区 → `git commit` → 仓库。提交图中现在有 3 个节点，每个代表一个项目快照。',
      expectedCommand: 'git commit',
    },
    {
      instruction: '查看完整的提交历史：输入 `git log --oneline`',
      hint: '--oneline 让输出更简洁',
      explanation:
        '`--oneline` 让每个 commit 只显示一行。你可以看到所有 commit 按时间倒序排列，每个都有一个唯一的 hash 值（前 7 位）。这就是你的项目时间线！',
      expectedCommand: 'git log',
    },
  ],
}

export default lesson
