import type { Lesson } from '../components/LessonPanel.vue'

const lesson: Lesson = {
  id: 'conflicts',
  title: '冲突解决',
  description: '掌握 merge 冲突的产生原因和解决方法——这是日常协作最重要的技能',
  steps: [
    {
      instruction: '准备主线。创建共同文件：`touch shared.txt`',
      expectedCommand: 'touch shared.txt',
    },
    {
      instruction: '写入基础内容并提交：`edit shared.txt base-content`',
      hint: 'edit 命令向文件写入指定内容',
      expectedCommand: 'edit shared.txt',
    },
    {
      instruction: '`git add .` → `git commit -m "基础版本"`',
      expectedCommand: 'git commit',
    },
    {
      instruction: '创建 feature 分支并切过去：`git checkout -b feature`',
      hint: '-b 表示创建并切换',
      expectedCommand: 'git checkout -b feature',
    },
    {
      instruction: '在 feature 分支上修改 shared.txt：`edit shared.txt feature-version`',
      explanation:
        'feature 分支把 shared.txt 的内容改成了 "feature-version"。注意提交图中只有一个节点，两个分支还在同一位置。',
      expectedCommand: 'edit shared.txt',
    },
    {
      instruction: '提交 feature 分支的修改：`git add .` → `git commit -m "feature 修改"`',
      expectedCommand: 'git commit',
    },
    {
      instruction: '切回 main 分支：`git checkout main`',
      expectedCommand: 'git checkout main',
    },
    {
      instruction: '在 main 分支也修改同一个文件：`edit shared.txt main-version`',
      explanation:
        '现在两个分支都修改了 shared.txt，但内容不同。这就制造了冲突的条件：从同一个共同祖先出发，两边都改了同一个文件。',
      expectedCommand: 'edit shared.txt',
    },
    {
      instruction: '提交 main 的修改：`git add .` → `git commit -m "main 修改"`',
      explanation:
        '提交图里现在形成了真正的分叉：main 和 feature 从同一个节点分别走了一步。这是三路合并（three-way merge）的前提。',
      expectedCommand: 'git commit',
    },
    {
      instruction: '尝试合并 feature 分支：`git merge feature`',
      hint: '这次会产生冲突！',
      explanation:
        '冲突！Git 无法自动判断应该保留哪个版本。它会在 shared.txt 中写入冲突标记：\n```\n<<<<<<< HEAD\nmain-version\n=======\nfeature-version\n>>>>>>> feature\n```\n`<<<<<<<` 到 `=======` 是你当前分支（HEAD）的内容，`=======` 到 `>>>>>>>` 是被合并分支的内容。',
      expectedCommand: 'git merge feature',
    },
    {
      instruction: '查看冲突状态：`git status`',
      hint: '看看 Git 怎么报告冲突',
      explanation:
        'Git 显示 "both modified: shared.txt"——两边都修改了这个文件，需要手动解决。在解决所有冲突之前，你无法提交。',
      expectedCommand: 'git status',
    },
    {
      instruction: '解决冲突：决定保留哪个版本。输入 `edit shared.txt resolved-content`',
      hint: '在真实场景中你要编辑文件，删掉冲突标记，保留你想要的内容',
      explanation:
        '这一步模拟你"手动解决冲突"——打开文件，删除 `<<<<<<<`、`=======`、`>>>>>>>` 标记，保留（或合并）你想要的内容，保存文件。解决冲突的原则：理解两边各改了什么，判断应保留哪个版本，或者手动合并两者。',
      expectedCommand: 'edit shared.txt',
    },
    {
      instruction: '将解决后的文件标记为已解决：`git add shared.txt`',
      hint: '通过 git add 告诉 Git 这个文件的冲突已解决',
      explanation:
        '`git add` 在冲突解决流程中的含义是"我已解决这个文件的冲突"。Git 会把它从 unmerged 状态移出。如果你 `git add` 了一个还有 `<<<<<<<` 标记的文件，Git 会拒绝并报错——这是一道安全防线。',
      expectedCommand: 'git add shared.txt',
    },
    {
      instruction: '完成合并提交：`git commit -m "合并 feature 分支，解决 shared.txt 冲突"`',
      hint: '所有冲突都 git add 后才能提交',
      explanation:
        '恭喜！你成功完成了一次冲突解决！提交图中出现了 merge commit（有两个父节点）。整个流程总结：\n1. `git merge` → 产生冲突\n2. 编辑冲突文件，删除冲突标记\n3. `git add <file>` 标记解决\n4. `git commit` 完成合并\n\n⭐ 如果冲突太复杂不想继续，可以用 `git merge --abort` 回到合并前的状态。',
      expectedCommand: 'git commit',
    },
  ],
}

export default lesson
