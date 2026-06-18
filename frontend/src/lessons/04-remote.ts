import type { Lesson } from '../components/LessonPanel.vue'

const lesson: Lesson = {
  id: 'remote',
  title: '远程与协作',
  description: '理解 remote、fetch、pull、push——掌握团队协作的基础',
  steps: [
    {
      instruction: '先准备本地仓库：`touch README.md` → `git add .` → `git commit -m "初始提交"`',
      expectedCommand: 'git commit',
    },
    {
      instruction: '查看远程仓库：输入 `git remote -v`',
      hint: '沙盒模式下远程仓库会在首次 push 时自动创建',
      explanation:
        '`git remote` 管理远程仓库的连接。`-v` 显示详细地址。在真实项目中，你通常会看到 origin 指向 GitHub/GitLab 的 URL。',
      expectedCommand: 'git remote',
    },
    {
      instruction: '将本地 commit 推送到远程：`git push -u origin main`',
      hint: '-u 设置上游追踪分支，以后只需 git push',
      explanation:
        '`git push` 将本地 commit 复制到远程仓库，并更新远程的 main 指针。`-u`（--set-upstream）建立本地 main 与 origin/main 的追踪关系。注意提交图中出现了 `origin/main` 标签！',
      expectedCommand: 'git push',
    },
    {
      instruction: '本地再提交一次：`touch local.txt` → `git add .` → `git commit -m "本地新提交"`',
      explanation:
        '注意提交图：本地 main 领先了 origin/main 一个 commit。这就是"你有未推送的 commit"的状态。',
      expectedCommand: 'git commit',
    },
    {
      instruction: '推送新 commit：`git push`',
      hint: '已设置过 -u，所以不需要再指定 origin main',
      explanation:
        'origin/main 追上了本地 main。在团队中，如果别人先 push 了，你的 push 会被拒绝——需要先 pull。',
      expectedCommand: 'git push',
    },
    {
      instruction: '理解 fetch：输入 `git fetch`',
      hint: 'fetch 只下载，不修改你的工作',
      explanation:
        '`git fetch` 从远程下载新的 commit 和 ref，更新 `origin/*` 指针，但**不修改你的本地分支和工作区**。它是安全的"先看看远程有什么新东西"操作。目前远程没有新内容，所以没有变化。',
      expectedCommand: 'git fetch',
    },
    {
      instruction: '学习 pull。先创建一个新分支在本地提交：`git checkout -b feature` → `touch feat.txt` → `git add .` → `git commit -m "feature 提交"` → `git push -u origin feature`',
      expectedCommand: 'git push',
    },
    {
      instruction: '切回 main：`git checkout main`',
      expectedCommand: 'git checkout main',
    },
    {
      instruction: '拉取远程更新：`git pull`',
      hint: 'pull = fetch + merge',
      explanation:
        '`git pull` = `git fetch` + `git merge origin/main`。它先下载远程新 commit，再自动合并到当前分支。如果有冲突就需要手动解决。目前 main 是最新的所以没有变化。',
      expectedCommand: 'git pull',
    },
    {
      instruction: '理解 pull --rebase 的区别。先在 main 上提交：`touch main-new.txt` → `git add .` → `git commit -m "main 新提交"`',
      expectedCommand: 'git commit',
    },
    {
      instruction: '尝试 pull --rebase：`git pull --rebase`',
      hint: 'rebase 让历史保持直线',
      explanation:
        '`git pull --rebase` = `git fetch` + `git rebase origin/main`。区别在于：普通 pull 会产生 merge commit（分叉再合并），而 `--rebase` 把你的本地 commit 重新应用在远程最新位置上，保持线性历史。很多团队规定用 `pull --rebase` 来保持干净的历史。',
      expectedCommand: 'git pull --rebase',
    },
    {
      instruction: '推送整理好的历史：`git push`',
      expectedCommand: 'git push',
    },
    {
      instruction: '了解安全的强制推送：假设需要重写历史后推送，使用 `git push --force-with-lease`',
      hint: '永远不要用 --force，用 --force-with-lease',
      explanation:
        '`--force-with-lease` 比 `--force` 安全：它在推送前检查远程分支是否是你上次 fetch 时的状态。如果有人在你之后 push 了新 commit，它会拒绝，防止你覆盖别人的工作。规则：能不用 force 就不用，必须用时用 `--force-with-lease`。',
      expectedCommand: 'git push --force-with-lease',
    },
    {
      instruction: '最后查看完整的提交图和远程追踪分支：`git log --oneline --all`',
      explanation:
        '恭喜！你已经掌握了 Git 远程协作的核心概念。总结：`push` 上传、`fetch` 下载（安全）、`pull` 下载+合并、`pull --rebase` 下载+变基。origin/main 是远程 main 的本地镜像，它在 fetch/pull 时更新。',
      expectedCommand: 'git log',
    },
  ],
}

export default lesson
