import type { Lesson } from '../components/LessonPanel.vue'

const lesson: Lesson = {
  id: 'branching',
  title: '分支与合并',
  description: '学习 branch、checkout、merge、rebase——理解 Git 最强大的特性',
  steps: [
    {
      instruction: '先准备一个初始 commit：`touch index.html`',
      expectedCommand: 'touch index.html',
    },
    {
      instruction: '暂存并提交：`git add .` 然后 `git commit -m "初始提交"`',
      expectedCommand: 'git commit',
    },
    {
      instruction: '查看当前分支：输入 `git branch`',
      hint: '目前只有一个分支',
      explanation:
        '`*` 标记表示当前所在分支。目前只有 main。在提交图中，main 标签指向唯一的 commit 节点。',
      expectedCommand: 'git branch',
    },
    {
      instruction: '创建新分支：输入 `git branch feature`',
      hint: 'git branch <名称> 创建分支但不切换',
      explanation:
        '创建了 feature 分支，它指向与 main 相同的 commit。注意提交图中同一个节点上出现了两个标签。分支本质上只是一个指向 commit 的指针。',
      expectedCommand: 'git branch feature',
    },
    {
      instruction: '切换到 feature 分支：输入 `git checkout feature`',
      hint: '也可以用更新的 git switch feature',
      explanation:
        'HEAD 现在指向 feature 分支。小技巧：`git checkout -b name` = `git branch name` + `git checkout name`，一步到位。',
      expectedCommand: 'git checkout feature',
    },
    {
      instruction: '在 feature 分支上创建文件并提交：`touch feature.js`',
      expectedCommand: 'touch feature.js',
    },
    {
      instruction: '`git add .` 然后 `git commit -m "添加 feature.js"`',
      explanation:
        '注意提交图：feature 分支向前移动了一步，但 main 还在原处。两个标签现在指向不同的节点——分支正式分叉了。',
      expectedCommand: 'git commit',
    },
    {
      instruction: '切回 main 分支：输入 `git checkout main`',
      hint: '注意工作区文件的变化',
      explanation:
        '切换分支时工作目录恢复为该分支最新 commit 的内容。feature.js 消失了——它只在 feature 分支的快照中。三态视图也随之更新。',
      expectedCommand: 'git checkout main',
    },
    {
      instruction: '合并 feature 分支：输入 `git merge feature`',
      hint: '当前在 main 上，把 feature 合并进来',
      explanation:
        '因为 main 没有新 commit（仍在分叉点），Git 执行 **fast-forward** 合并——直接把 main 指针移到 feature 所在的 commit，没有创建新节点。这是最简单的合并方式。',
      expectedCommand: 'git merge feature',
    },
    {
      instruction: '现在制造一个三路合并场景。创建并切到新分支：`git checkout -b hotfix`',
      expectedCommand: 'git checkout -b hotfix',
    },
    {
      instruction: '在 hotfix 上提交：`touch fix.css` → `git add .` → `git commit -m "紧急修复"`',
      expectedCommand: 'git commit',
    },
    {
      instruction: '切回 main 也做一次提交：`git checkout main`',
      expectedCommand: 'git checkout main',
    },
    {
      instruction: '`touch main.js` → `git add .` → `git commit -m "main 新功能"`',
      explanation:
        '现在 main 和 hotfix 都有各自的新 commit，形成了真正的分叉。看提交图——两条线从同一个点各走了一步。',
      expectedCommand: 'git commit',
    },
    {
      instruction: '合并 hotfix 分支：输入 `git merge hotfix`',
      hint: '这次不是 fast-forward 了',
      explanation:
        'Git 执行**三路合并（three-way merge）**——找到共同祖先，合并两边的更改，创建一个 **merge commit**（有两个 parent）。注意提交图中新节点有两条入边汇聚！这就是合并的可视化表现。',
      expectedCommand: 'git merge hotfix',
    },
    {
      instruction: '（合并冲突是另一个重要主题，已单独放在"冲突解决"课程中。）试试 rebase。创建新分支：`git checkout -b rebase-demo`',
      expectedCommand: 'git checkout -b rebase-demo',
    },
    {
      instruction: '提交一个文件：`touch demo.txt` → `git add .` → `git commit -m "demo 提交"`',
      expectedCommand: 'git commit',
    },
    {
      instruction: '回到 main 也提交：`git checkout main` → `touch extra.txt` → `git add .` → `git commit -m "额外提交"`',
      expectedCommand: 'git commit',
    },
    {
      instruction: '切到 rebase-demo 执行 rebase：`git checkout rebase-demo` 然后 `git rebase main`',
      hint: 'rebase 把你的 commit "嫁接"到 main 最新位置上',
      explanation:
        '`rebase` 与 merge 不同：它把你分支独有的 commit 重新应用到目标分支顶端，创建全新 commit（新 hash），让历史保持**一条直线**。适合 push 前整理历史。⚠️ 不要对已 push 的 commit 做 rebase。',
      expectedCommand: 'git rebase main',
    },
    {
      instruction: '清理不需要的分支：`git checkout main` 然后 `git branch -d hotfix`',
      explanation:
        '合并后分支指针已完成使命。删除分支只是删掉标签，commit 本身不会丢失。保持分支列表干净是好习惯。',
      expectedCommand: 'git branch -d',
    },
  ],
}

export default lesson
