import type { SimRepo, CommitData } from './repo'
import type { CommandResult } from './types'
import type { ParsedCommand } from './parser'

function ok(stdout: string): CommandResult {
  return { stdout, stderr: '', returncode: 0 }
}

function err(stderr: string): CommandResult {
  return { stdout: '', stderr, returncode: 1 }
}

// ─── git init ──────────────────────────────────────────────────────────────────

export function gitInit(repo: SimRepo, _parsed: ParsedCommand): CommandResult {
  if (repo.initialized) {
    return err('Reinitialized existing Git repository')
  }
  repo.initialized = true
  repo.head = { type: 'branch', name: 'main', hash: '' }
  repo.addReflog('init', 'initialized repository')
  return ok('Initialized empty Git repository')
}

// ─── git add ───────────────────────────────────────────────────────────────────

export function gitAdd(repo: SimRepo, parsed: ParsedCommand): CommandResult {
  if (!repo.initialized) return err('fatal: not a git repository')

  const targets = parsed.args
  if (targets.length === 0) {
    return err('Nothing specified, nothing added.')
  }

  if (targets.includes('.') || targets.includes('-A')) {
    // Add all files from workdir to index
    const workdirNames = new Set(repo.files.keys())
    for (const [name, content] of repo.files) {
      repo.indexFiles.set(name, content)
      // 如果该文件包含冀的标记且内容已被用户修改（不包含冀的标记），清除冀的
      if (repo.mergeConflicts.has(name) && !content.includes('<<<<<<<')) {
        repo.mergeConflicts.delete(name)
      }
    }
    for (const name of repo.indexFiles.keys()) {
      if (!workdirNames.has(name)) {
        repo.indexFiles.delete(name)
      }
    }
    return ok('')
  }

  for (const target of targets) {
    if (repo.files.has(target)) {
      repo.indexFiles.set(target, repo.files.get(target)!)
      // 标记冀的文件为已解决（如果内容不再包含冀的标记）
      if (repo.mergeConflicts.has(target)) {
        const content = repo.files.get(target)!
        if (!content.includes('<<<<<<<')) {
          repo.mergeConflicts.delete(target)
        } else {
          return err(`error: Adding files with merge conflicts is not possible.\nfix conflicts first`)
        }
      }
    } else if (repo.indexFiles.has(target)) {
      repo.indexFiles.delete(target)
    } else {
      return err(`fatal: pathspec '${target}' did not match any files`)
    }
  }

  return ok('')
}

// ─── git rm ────────────────────────────────────────────────────────────────────

export function gitRm(repo: SimRepo, parsed: ParsedCommand): CommandResult {
  if (!repo.initialized) return err('fatal: not a git repository')

  const targets = parsed.args
  if (targets.length === 0) {
    return err('fatal: No pathspec was given. Which files do you want to remove?')
  }

  for (const target of targets) {
    if (!repo.indexFiles.has(target) && !repo.files.has(target)) {
      return err(`fatal: pathspec '${target}' did not match any files`)
    }
    repo.files.delete(target)
    repo.indexFiles.delete(target)
  }

  return ok(`rm '${targets.join("', '")}'`)
}

// ─── git commit ────────────────────────────────────────────────────────────────

export function gitCommit(repo: SimRepo, parsed: ParsedCommand): CommandResult {
  if (!repo.initialized) return err('fatal: not a git repository')

  // 有冀的未解决时不允许普通提交
  if (repo.mergeConflicts.size > 0) {
    const files = [...repo.mergeConflicts.keys()].join(', ')
    return err(`error: Committing is not possible because you have unmerged files.\nhint: Fix them up in the work tree, and then use 'git add <file>'\nhint: as appropriate to mark resolution and make a commit.\nfatal: Exiting because of an unresolved conflict.\nUnresolved: ${files}`)
  }

  const message = (parsed.flags['-m'] ?? parsed.flags['--message']) as string | undefined
  if (!message) {
    return err('error: switch `m\' requires a value')
  }

  const isAmend = parsed.flags['--amend'] === true
  if (isAmend) {
    return gitCommitAmend(repo, message)
  }

  // 如果存在 mergeHead，创建 merge commit
  if (repo.mergeHead) {
    const currentHash = repo.getHeadHash()!
    const mergeHash = repo.mergeHead
    const hash = repo.generateHash()
    const tree = new Map(repo.indexFiles)
    const commit: CommitData = {
      hash,
      message,
      author: 'User <user@example.com>',
      timestamp: Date.now(),
      parents: [currentHash, mergeHash],
      tree,
    }
    repo.commits.set(hash, commit)
    if (repo.head.type === 'branch') repo.branches.set(repo.head.name, hash)
    repo.head.hash = hash
    repo.mergeHead = null
    repo.mergeConflicts.clear()
    repo.addReflog('commit (merge)', `commit (merge): ${message}`)
    const branchName = repo.head.type === 'branch' ? repo.head.name : 'HEAD'
    return ok(`[${branchName} ${hash}] ${message}\n Merge commit created`)
  }

  // Check if there's anything staged
  const status = repo.computeWorkdirStatus()
  const hasStagedChanges =
    status.staged.length > 0 ||
    status.staged_modified.length > 0 ||
    status.staged_deleted.length > 0

  if (!hasStagedChanges) {
    return err('nothing to commit, working tree clean')
  }

  const hash = repo.generateHash()
  const parentHash = repo.getHeadHash()
  const parents = parentHash ? [parentHash] : []

  const tree = new Map(repo.indexFiles)
  const commit: CommitData = {
    hash,
    message,
    author: 'User <user@example.com>',
    timestamp: Date.now(),
    parents,
    tree,
  }

  repo.commits.set(hash, commit)

  if (repo.head.type === 'branch') {
    repo.branches.set(repo.head.name, hash)
  }
  repo.head.hash = hash

  repo.addReflog('commit', `commit: ${message}`)

  const changedCount = status.staged.length + status.staged_modified.length + status.staged_deleted.length
  const branchName = repo.head.type === 'branch' ? repo.head.name : 'HEAD'
  return ok(`[${branchName} ${hash}] ${message}\n ${changedCount} file(s) changed`)
}

function gitCommitAmend(repo: SimRepo, message: string): CommandResult {
  const currentHash = repo.getHeadHash()
  if (!currentHash) {
    return err('fatal: You have nothing to amend.')
  }

  const oldCommit = repo.commits.get(currentHash)!
  const hash = repo.generateHash()

  const tree = new Map(repo.indexFiles)
  const commit: CommitData = {
    hash,
    message,
    author: oldCommit.author,
    timestamp: Date.now(),
    parents: [...oldCommit.parents],
    tree,
  }

  repo.commits.set(hash, commit)

  if (repo.head.type === 'branch') {
    repo.branches.set(repo.head.name, hash)
  }
  repo.head.hash = hash

  repo.addReflog('commit (amend)', `commit (amend): ${message}`)

  const branchName = repo.head.type === 'branch' ? repo.head.name : 'HEAD'
  return ok(`[${branchName} ${hash}] ${message}`)
}

// ─── git status ────────────────────────────────────────────────────────────────

export function gitStatus(repo: SimRepo, _parsed: ParsedCommand): CommandResult {
  if (!repo.initialized) return err('fatal: not a git repository')

  const branchName = repo.head.type === 'branch' ? repo.head.name : `HEAD detached at ${repo.head.hash}`
  const lines: string[] = [`On branch ${branchName}`]

  // 冲突状态提示
  if (repo.mergeHead) {
    if (repo.mergeConflicts.size > 0) {
      lines.push(`You have unmerged paths.`)
      lines.push(`  (fix conflicts and run "git commit")`)
      lines.push(`  (use "git merge --abort" to abort the merge)`)
      lines.push('')
      lines.push('Unmerged paths:')
      lines.push('  (use "git add <file>..." to mark resolution)')
      for (const name of repo.mergeConflicts.keys()) {
        lines.push(`\tboth modified:   ${name}`)
      }
      lines.push('')
    } else {
      lines.push('All conflicts fixed but you are still merging.')
      lines.push('  (use "git commit" to conclude merge)')
      lines.push('')
    }
  }


  const status = repo.computeWorkdirStatus()

  if (
    status.staged.length > 0 ||
    status.staged_modified.length > 0 ||
    status.staged_deleted.length > 0
  ) {
    lines.push('')
    lines.push('Changes to be committed:')
    lines.push('  (use "git restore --staged <file>..." to unstage)')
    for (const f of status.staged) {
      lines.push(`\tnew file:   ${f}`)
    }
    for (const f of status.staged_modified) {
      lines.push(`\tmodified:   ${f}`)
    }
    for (const f of status.staged_deleted) {
      lines.push(`\tdeleted:    ${f}`)
    }
  }

  if (status.modified.length > 0 || status.deleted.length > 0) {
    lines.push('')
    lines.push('Changes not staged for commit:')
    lines.push('  (use "git add <file>..." to update what will be committed)')
    for (const f of status.modified) {
      lines.push(`\tmodified:   ${f}`)
    }
    for (const f of status.deleted) {
      lines.push(`\tdeleted:    ${f}`)
    }
  }

  if (status.untracked.length > 0) {
    lines.push('')
    lines.push('Untracked files:')
    lines.push('  (use "git add <file>..." to include in what will be committed)')
    for (const f of status.untracked) {
      lines.push(`\t${f}`)
    }
  }

  const noChanges =
    status.staged.length === 0 &&
    status.staged_modified.length === 0 &&
    status.staged_deleted.length === 0 &&
    status.modified.length === 0 &&
    status.deleted.length === 0 &&
    status.untracked.length === 0

  if (noChanges && !repo.mergeHead) {
    lines.push('nothing to commit, working tree clean')
  }

  return ok(lines.join('\n'))
}

// ─── git log ───────────────────────────────────────────────────────────────────

export function gitLog(repo: SimRepo, parsed: ParsedCommand): CommandResult {
  if (!repo.initialized) return err('fatal: not a git repository')

  const oneline = parsed.flags['--oneline'] === true
  const all = parsed.flags['--all'] === true

  let startHashes: string[] = []

  if (all) {
    // All branches
    for (const hash of repo.branches.values()) {
      startHashes.push(hash)
    }
    for (const hash of repo.remoteBranches.values()) {
      startHashes.push(hash)
    }
  } else {
    const headHash = repo.getHeadHash()
    if (headHash) {
      startHashes.push(headHash)
    }
  }

  if (startHashes.length === 0) {
    return err('fatal: your current branch does not have any commits yet')
  }

  // Collect all reachable commits
  const visited = new Set<string>()
  const commits: CommitData[] = []
  const stack = [...startHashes]
  while (stack.length > 0) {
    const h = stack.pop()!
    if (visited.has(h)) continue
    visited.add(h)
    const c = repo.commits.get(h)
    if (c) {
      commits.push(c)
      for (const p of c.parents) stack.push(p)
    }
  }
  commits.sort((a, b) => b.timestamp - a.timestamp)

  // Build decorations map: hash -> decoration labels
  const decorations = new Map<string, string[]>()
  for (const [name, hash] of repo.branches) {
    if (!decorations.has(hash)) decorations.set(hash, [])
    decorations.get(hash)!.push(name)
  }
  for (const [name, hash] of repo.remoteBranches) {
    if (!decorations.has(hash)) decorations.set(hash, [])
    decorations.get(hash)!.push(name)
  }
  // Add tags to decorations
  for (const [name, hash] of repo.tags) {
    if (!decorations.has(hash)) decorations.set(hash, [])
    decorations.get(hash)!.push(`tag: ${name}`)
  }
  // Mark HEAD
  const headHash = repo.getHeadHash()
  if (headHash && repo.head.type === 'branch') {
    if (!decorations.has(headHash)) decorations.set(headHash, [])
    const decs = decorations.get(headHash)!
    const branchIdx = decs.indexOf(repo.head.name)
    if (branchIdx !== -1) {
      decs[branchIdx] = `HEAD -> ${repo.head.name}`
    } else {
      decs.unshift(`HEAD -> ${repo.head.name}`)
    }
  }


  if (oneline) {
    const lines = commits.map((c) => {
      const dec = decorations.get(c.hash)
      const decStr = dec ? ` (${dec.join(', ')})` : ''
      return `${c.hash}${decStr} ${c.message}`
    })
    return ok(lines.join('\n'))
  }

  const lines: string[] = []
  for (const c of commits) {
    const dec = decorations.get(c.hash)
    const decStr = dec ? ` (${dec.join(', ')})` : ''
    lines.push(`commit ${c.hash}${decStr}`)
    lines.push(`Author: ${c.author}`)
    lines.push(`Date:   ${new Date(c.timestamp).toLocaleString()}`)
    lines.push('')
    lines.push(`    ${c.message}`)
    lines.push('')
  }

  return ok(lines.join('\n'))
}

// ─── git diff ──────────────────────────────────────────────────────────────────

export function gitDiff(repo: SimRepo, parsed: ParsedCommand): CommandResult {
  if (!repo.initialized) return err('fatal: not a git repository')

  const isStaged = parsed.flags['--staged'] === true || parsed.flags['--cached'] === true

  const lines: string[] = []

  if (isStaged) {
    // 对比暂存区 vs HEAD
    const headHash = repo.getHeadHash()
    const headTree = headHash ? (repo.commits.get(headHash)?.tree ?? new Map<string, string>()) : new Map<string, string>()

    for (const [name, indexContent] of repo.indexFiles) {
      const headContent = headTree.get(name) ?? ''
      if (indexContent !== headContent) {
        lines.push(`diff --git a/${name} b/${name}`)
        lines.push(`--- a/${name}`)
        lines.push(`+++ b/${name}`)
        const oldLines = headContent ? headContent.split('\n') : []
        const newLines = indexContent.split('\n')
        for (const l of oldLines) { if (!newLines.includes(l)) lines.push(`-${l}`) }
        for (const l of newLines) { if (!oldLines.includes(l)) lines.push(`+${l}`) }
        lines.push('')
      }
    }
    // 删除的文件
    for (const name of headTree.keys()) {
      if (!repo.indexFiles.has(name)) {
        lines.push(`diff --git a/${name} b/${name}`)
        lines.push(`deleted file mode`)
        lines.push(`--- a/${name}`)
        lines.push(`+++ /dev/null`)
        lines.push('')
      }
    }
  } else {
    // 对比工作区 vs 暂存区
    for (const [name, content] of repo.files) {
      if (repo.indexFiles.has(name)) {
        const indexContent = repo.indexFiles.get(name)!
        if (content !== indexContent) {
          lines.push(`diff --git a/${name} b/${name}`)
          lines.push(`--- a/${name}`)
          lines.push(`+++ b/${name}`)
          const oldLines = indexContent.split('\n')
          const newLines = content.split('\n')
          for (const l of oldLines) { if (!newLines.includes(l)) lines.push(`-${l}`) }
          for (const l of newLines) { if (!oldLines.includes(l)) lines.push(`+${l}`) }
          lines.push('')
        }
      } else if (repo.mergeConflicts.has(name)) {
        // 冲突文件：在工作区但不在暂存区，显示完整内容
        lines.push(`diff --git a/${name} b/${name}`)
        lines.push(`--- a/${name}`)
        lines.push(`+++ b/${name} (conflict)`)
        for (const l of content.split('\n')) lines.push(`+${l}`)
        lines.push('')
      }
    }
  }

  if (lines.length === 0) return ok('')
  return ok(lines.join('\n'))
}

// ─── git branch ────────────────────────────────────────────────────────────────

export function gitBranch(repo: SimRepo, parsed: ParsedCommand): CommandResult {
  if (!repo.initialized) return err('fatal: not a git repository')

  const deleteFlag = parsed.flags['-d'] as string | boolean | undefined
  const deleteFlagForce = parsed.flags['-D'] as string | boolean | undefined

  // git branch -d <name>
  if (deleteFlag && typeof deleteFlag === 'string') {
    return deleteBranch(repo, deleteFlag)
  }
  if (deleteFlagForce && typeof deleteFlagForce === 'string') {
    return deleteBranch(repo, deleteFlagForce)
  }
  // git branch -d name (where name is in args due to parser)
  if ((deleteFlag === true || deleteFlagForce === true) && parsed.args.length > 0) {
    return deleteBranch(repo, parsed.args[0])
  }

  // git branch <name> — create branch
  if (parsed.args.length > 0) {
    const name = parsed.args[0]
    if (repo.branches.has(name)) {
      return err(`fatal: A branch named '${name}' already exists.`)
    }
    const headHash = repo.getHeadHash()
    if (!headHash) {
      return err('fatal: Not a valid object name: no commits yet.')
    }
    repo.branches.set(name, headHash)
    return ok('')
  }

  // git branch — list branches
  const lines: string[] = []
  const branchNames = Array.from(repo.branches.keys()).sort()
  for (const name of branchNames) {
    const prefix = repo.head.type === 'branch' && repo.head.name === name ? '* ' : '  '
    lines.push(`${prefix}${name}`)
  }

  return ok(lines.join('\n'))
}

function deleteBranch(repo: SimRepo, name: string): CommandResult {
  if (!repo.branches.has(name)) {
    return err(`error: branch '${name}' not found.`)
  }
  if (repo.head.type === 'branch' && repo.head.name === name) {
    return err(`error: Cannot delete branch '${name}' checked out at current HEAD`)
  }
  const hash = repo.branches.get(name)!
  repo.branches.delete(name)
  return ok(`Deleted branch ${name} (was ${hash}).`)
}

// ─── git checkout ──────────────────────────────────────────────────────────────

export function gitCheckout(repo: SimRepo, parsed: ParsedCommand): CommandResult {
  if (!repo.initialized) return err('fatal: not a git repository')

  const createBranch = parsed.flags['-b'] as string | boolean | undefined

  // git checkout -b <name>
  if (createBranch === true && parsed.args.length > 0) {
    return checkoutNewBranch(repo, parsed.args[0])
  }
  if (typeof createBranch === 'string') {
    return checkoutNewBranch(repo, createBranch)
  }

  if (parsed.args.length === 0) {
    return err('error: you must specify a branch or commit to checkout')
  }

  const target = parsed.args[0]
  return checkoutTarget(repo, target)
}

function checkoutNewBranch(repo: SimRepo, name: string): CommandResult {
  if (repo.branches.has(name)) {
    return err(`fatal: A branch named '${name}' already exists.`)
  }
  const headHash = repo.getHeadHash()
  if (!headHash) {
    return err('fatal: Not a valid object name: no commits yet.')
  }
  repo.branches.set(name, headHash)
  const oldRef = repo.head.type === 'branch' ? repo.head.name : repo.head.hash
  repo.head = { type: 'branch', name, hash: headHash }

  // Restore workdir from the commit tree
  restoreWorkdirFromCommit(repo, headHash)

  repo.addReflog('checkout', `checkout: moving from ${oldRef} to ${name}`)
  return ok(`Switched to a new branch '${name}'`)
}

function checkoutTarget(repo: SimRepo, target: string): CommandResult {
  const oldRef = repo.head.type === 'branch' ? repo.head.name : repo.head.hash

  if (repo.branches.has(target)) {
    const hash = repo.branches.get(target)!
    repo.head = { type: 'branch', name: target, hash }
    restoreWorkdirFromCommit(repo, hash)
    repo.addReflog('checkout', `checkout: moving from ${oldRef} to ${target}`)
    return ok(`Switched to branch '${target}'`)
  }

  const resolved = repo.resolveRef(target)
  if (resolved) {
    repo.head = { type: 'detached', name: resolved, hash: resolved }
    restoreWorkdirFromCommit(repo, resolved)
    repo.addReflog('checkout', `checkout: moving from ${oldRef} to ${resolved}`)
    return ok(`Note: switching to '${resolved}'.\nYou are in 'detached HEAD' state.`)
  }

  return err(`error: pathspec '${target}' did not match any file(s) known to git`)
}

function restoreWorkdirFromCommit(repo: SimRepo, hash: string): void {
  const commit = repo.commits.get(hash)
  if (!commit) return
  repo.files.clear()
  repo.indexFiles.clear()
  for (const [name, content] of commit.tree) {
    repo.files.set(name, content)
    repo.indexFiles.set(name, content)
  }
}

// ─── git switch ────────────────────────────────────────────────────────────────

export function gitSwitch(repo: SimRepo, parsed: ParsedCommand): CommandResult {
  if (!repo.initialized) return err('fatal: not a git repository')

  const createFlag = parsed.flags['-c'] as string | boolean | undefined

  // git switch -c <name>
  if (createFlag === true && parsed.args.length > 0) {
    return checkoutNewBranch(repo, parsed.args[0])
  }
  if (typeof createFlag === 'string') {
    return checkoutNewBranch(repo, createFlag)
  }

  if (parsed.args.length === 0) {
    return err('fatal: missing branch name')
  }

  const target = parsed.args[0]
  if (!repo.branches.has(target)) {
    return err(`fatal: invalid reference: ${target}`)
  }

  return checkoutTarget(repo, target)
}

// ─── git merge ─────────────────────────────────────────────────────────────────

export function gitMerge(repo: SimRepo, parsed: ParsedCommand): CommandResult {
  if (!repo.initialized) return err('fatal: not a git repository')

  // 支持 --abort
  if (parsed.flags['--abort'] === true) {
    if (!repo.mergeHead) return err('fatal: There is no merge in progress (MERGE_HEAD missing).')
    // 恢复到冀的前的状态
    const currentHash = repo.getHeadHash()!
    restoreWorkdirFromCommit(repo, currentHash)
    repo.mergeHead = null
    repo.mergeConflicts.clear()
    repo.addReflog('merge --abort', 'merge: aborting')
    return ok('Merge aborted. Working tree restored.')
  }

  if (parsed.args.length === 0) {
    return err('fatal: No branch specified to merge.')
  }

  if (repo.mergeHead) {
    return err('error: You have not concluded your merge (MERGE_HEAD exists).\nhint: Please, commit your changes before you merge.')
  }

  const targetBranch = parsed.args[0]
  const targetHash = repo.resolveRef(targetBranch)
  if (!targetHash) {
    return err(`merge: ${targetBranch} - not something we can merge`)
  }

  const currentHash = repo.getHeadHash()
  if (!currentHash) {
    return err('fatal: no commits on current branch')
  }

  if (currentHash === targetHash) return ok('Already up to date.')

  const targetAncestors = repo.getAncestors(targetHash)
  if (targetAncestors.has(currentHash)) {
    // Fast-forward
    if (repo.head.type === 'branch') repo.branches.set(repo.head.name, targetHash)
    repo.head.hash = targetHash
    restoreWorkdirFromCommit(repo, targetHash)
    repo.addReflog('merge', `merge ${targetBranch}: Fast-forward`)
    return ok(`Updating ${currentHash}..${targetHash}\nFast-forward`)
  }

  const currentAncestors = repo.getAncestors(currentHash)
  if (currentAncestors.has(targetHash)) return ok('Already up to date.')

  // Three-way merge
  const mergeBase = repo.findMergeBase(currentHash, targetHash)
  const baseCommit = mergeBase ? repo.commits.get(mergeBase) : null
  const currentCommit = repo.commits.get(currentHash)!
  const targetCommit = repo.commits.get(targetHash)!
  const baseTree = baseCommit?.tree ?? new Map<string, string>()

  const conflicts = new Map<string, { ours: string; theirs: string }>()
  const mergedTree = new Map(currentCommit.tree)

  for (const [name, targetContent] of targetCommit.tree) {
    const baseContent = baseTree.get(name) ?? ''
    const currentContent = currentCommit.tree.get(name)

    if (currentContent === undefined) {
      mergedTree.set(name, targetContent)
    } else if (currentContent !== targetContent) {
      if (baseContent !== currentContent && baseContent !== targetContent) {
        // 两边都修改了——真冀的
        conflicts.set(name, { ours: currentContent, theirs: targetContent })
      } else if (baseContent === currentContent) {
        mergedTree.set(name, targetContent)
      }
    }
  }

  if (conflicts.size > 0) {
    // 设置冀的状态：写入冀的标记并防止提交
    repo.mergeHead = targetHash
    repo.mergeConflicts = conflicts

    // 把冀的文件内容写入工作区（包含冀的标记）
    // 先展开已典入的非冀的文件
    repo.files.clear()
    repo.indexFiles.clear()
    for (const [name, content] of mergedTree) {
      if (!conflicts.has(name)) {
        repo.files.set(name, content)
        repo.indexFiles.set(name, content)
      }
    }
    // 写入冀的文件（含冀的标记）
    for (const [name, { ours, theirs }] of conflicts) {
      const conflictContent =
        `<<<<<<< HEAD\n${ours}\n=======\n${theirs}\n>>>>>>> ${targetBranch}`
      repo.files.set(name, conflictContent)
      // 冀的文件不入暂存区（需用户手动 add 解决）
    }

    const conflictFiles = [...conflicts.keys()].join(', ')
    return err(
      `Auto-merging ${conflictFiles}\n` +
      `CONFLICT (content): Merge conflict in ${conflictFiles}\n` +
      `Automatic merge failed; fix conflicts and then commit the result.`
    )
  }

  // 无冀的，创建 merge commit
  const hash = repo.generateHash()
  const commit: CommitData = {
    hash,
    message: `Merge branch '${targetBranch}'`,
    author: 'User <user@example.com>',
    timestamp: Date.now(),
    parents: [currentHash, targetHash],
    tree: mergedTree,
  }

  repo.commits.set(hash, commit)
  if (repo.head.type === 'branch') repo.branches.set(repo.head.name, hash)
  repo.head.hash = hash

  repo.files.clear()
  repo.indexFiles.clear()
  for (const [name, content] of mergedTree) {
    repo.files.set(name, content)
    repo.indexFiles.set(name, content)
  }

  repo.addReflog('merge', `merge ${targetBranch}: Merge made by the 'ort' strategy.`)
  return ok(`Merge made by the 'ort' strategy.`)
}

// ─── git rebase ────────────────────────────────────────────────────────────────

export function gitRebase(repo: SimRepo, parsed: ParsedCommand): CommandResult {
  if (!repo.initialized) return err('fatal: not a git repository')

  if (parsed.args.length === 0) {
    return err('fatal: No branch specified to rebase onto.')
  }

  const targetBranch = parsed.args[0]
  const targetHash = repo.resolveRef(targetBranch)
  if (!targetHash) {
    return err(`fatal: invalid upstream '${targetBranch}'`)
  }

  const currentHash = repo.getHeadHash()
  if (!currentHash) {
    return err('fatal: no commits on current branch')
  }

  // Find merge base
  const mergeBase = repo.findMergeBase(currentHash, targetHash)
  if (!mergeBase) {
    return err('fatal: no common ancestor found')
  }

  // Already up to date
  if (mergeBase === currentHash) {
    // Current is behind target, just fast-forward
    if (repo.head.type === 'branch') {
      repo.branches.set(repo.head.name, targetHash)
    }
    repo.head.hash = targetHash
    restoreWorkdirFromCommit(repo, targetHash)
    repo.addReflog('rebase', `rebase: checkout ${targetBranch}`)
    return ok(`Successfully rebased and updated refs/heads/${repo.head.name}.`)
  }

  // Collect commits unique to current branch (from HEAD back to merge base, excluding merge base)
  const commitsToReplay: CommitData[] = []
  let walk: string | null = currentHash
  while (walk && walk !== mergeBase) {
    const c = repo.commits.get(walk)
    if (!c) break
    commitsToReplay.unshift(c)
    walk = c.parents[0] || null
  }

  // Replay commits on top of target
  let base = targetHash
  for (const oldCommit of commitsToReplay) {
    const newHash = repo.generateHash()
    const newCommit: CommitData = {
      hash: newHash,
      message: oldCommit.message,
      author: oldCommit.author,
      timestamp: Date.now(),
      parents: [base],
      tree: new Map(oldCommit.tree),
    }
    repo.commits.set(newHash, newCommit)
    base = newHash
  }

  // Update branch pointer
  if (repo.head.type === 'branch') {
    repo.branches.set(repo.head.name, base)
  }
  repo.head.hash = base

  restoreWorkdirFromCommit(repo, base)
  repo.addReflog('rebase (finish)', `rebase finished: refs/heads/${repo.head.name} onto ${targetHash}`)

  return ok(
    `Successfully rebased and updated refs/heads/${repo.head.name}.\n` +
    `${commitsToReplay.length} commit(s) rebased.`
  )
}

// ─── git reset ─────────────────────────────────────────────────────────────────

export function gitReset(repo: SimRepo, parsed: ParsedCommand): CommandResult {
  if (!repo.initialized) return err('fatal: not a git repository')

  const soft = parsed.flags['--soft'] === true
  const hard = parsed.flags['--hard'] === true

  // Determine mode
  let mode: 'soft' | 'mixed' | 'hard' = 'mixed'  // default is mixed
  if (soft) mode = 'soft'
  if (hard) mode = 'hard'

  // Determine target
  let target = parsed.args[0] || 'HEAD'
  const targetHash = repo.resolveRef(target)
  if (!targetHash) {
    return err(`fatal: ambiguous argument '${target}': unknown revision`)
  }

  // Move HEAD
  if (repo.head.type === 'branch') {
    repo.branches.set(repo.head.name, targetHash)
  }
  repo.head.hash = targetHash

  if (mode === 'mixed' || mode === 'hard') {
    // Reset index to match the target commit
    const commit = repo.commits.get(targetHash)
    repo.indexFiles.clear()
    if (commit) {
      for (const [name, content] of commit.tree) {
        repo.indexFiles.set(name, content)
      }
    }
  }

  if (mode === 'hard') {
    // Reset workdir to match the target commit
    const commit = repo.commits.get(targetHash)
    repo.files.clear()
    if (commit) {
      for (const [name, content] of commit.tree) {
        repo.files.set(name, content)
      }
    }
  }

  repo.addReflog('reset', `reset: moving to ${target}`)

  return ok(`HEAD is now at ${targetHash}`)
}

// ─── git revert ────────────────────────────────────────────────────────────────

export function gitRevert(repo: SimRepo, parsed: ParsedCommand): CommandResult {
  if (!repo.initialized) return err('fatal: not a git repository')

  if (parsed.args.length === 0) {
    return err('fatal: no commit specified to revert')
  }

  const targetRef = parsed.args[0]
  const targetHash = repo.resolveRef(targetRef)
  if (!targetHash) {
    return err(`fatal: bad revision '${targetRef}'`)
  }

  const targetCommit = repo.commits.get(targetHash)
  if (!targetCommit) {
    return err(`fatal: bad revision '${targetRef}'`)
  }

  // Get parent tree to compute what the commit changed
  const parentHash = targetCommit.parents[0]
  const parentCommit = parentHash ? repo.commits.get(parentHash) : null
  const parentTree = parentCommit?.tree ?? new Map<string, string>()

  // Current tree
  const currentHash = repo.getHeadHash()
  const currentCommit = currentHash ? repo.commits.get(currentHash) : null
  if (!currentCommit) {
    return err('fatal: no commits on current branch')
  }

  const newTree = new Map(currentCommit.tree)

  // Revert: undo changes introduced by targetCommit
  // Files added by the commit -> remove them
  for (const [name] of targetCommit.tree) {
    if (!parentTree.has(name)) {
      newTree.delete(name)
    }
  }
  // Files deleted by the commit -> restore them
  for (const [name, content] of parentTree) {
    if (!targetCommit.tree.has(name)) {
      newTree.set(name, content)
    }
  }
  // Files modified by the commit -> restore to parent version
  for (const [name, content] of parentTree) {
    if (targetCommit.tree.has(name) && targetCommit.tree.get(name) !== content) {
      newTree.set(name, content)
    }
  }

  const hash = repo.generateHash()
  const commit: CommitData = {
    hash,
    message: `Revert "${targetCommit.message}"`,
    author: 'User <user@example.com>',
    timestamp: Date.now(),
    parents: [currentHash!],
    tree: newTree,
  }

  repo.commits.set(hash, commit)

  if (repo.head.type === 'branch') {
    repo.branches.set(repo.head.name, hash)
  }
  repo.head.hash = hash

  // Restore workdir
  repo.files.clear()
  repo.indexFiles.clear()
  for (const [name, content] of newTree) {
    repo.files.set(name, content)
    repo.indexFiles.set(name, content)
  }

  repo.addReflog('revert', `revert: ${targetCommit.message}`)

  return ok(`[${repo.head.type === 'branch' ? repo.head.name : 'HEAD'} ${hash}] Revert "${targetCommit.message}"`)
}

// ─── git cherry-pick ───────────────────────────────────────────────────────────

export function gitCherryPick(repo: SimRepo, parsed: ParsedCommand): CommandResult {
  if (!repo.initialized) return err('fatal: not a git repository')

  if (parsed.args.length === 0) {
    return err('fatal: no commit specified to cherry-pick')
  }

  const targetRef = parsed.args[0]
  const targetHash = repo.resolveRef(targetRef)
  if (!targetHash) {
    return err(`fatal: bad revision '${targetRef}'`)
  }

  const targetCommit = repo.commits.get(targetHash)
  if (!targetCommit) {
    return err(`fatal: bad revision '${targetRef}'`)
  }

  const currentHash = repo.getHeadHash()
  const currentCommit = currentHash ? repo.commits.get(currentHash) : null
  if (!currentCommit) {
    return err('fatal: no commits on current branch')
  }

  // Get parent tree of the cherry-picked commit
  const parentHash = targetCommit.parents[0]
  const parentCommit = parentHash ? repo.commits.get(parentHash) : null
  const parentTree = parentCommit?.tree ?? new Map<string, string>()

  // Apply the diff (targetCommit tree - parentTree) onto current tree
  const newTree = new Map(currentCommit.tree)

  // Files added by the commit
  for (const [name, content] of targetCommit.tree) {
    if (!parentTree.has(name)) {
      newTree.set(name, content)
    }
  }
  // Files deleted by the commit
  for (const name of parentTree.keys()) {
    if (!targetCommit.tree.has(name)) {
      newTree.delete(name)
    }
  }
  // Files modified by the commit
  for (const [name, content] of targetCommit.tree) {
    if (parentTree.has(name) && parentTree.get(name) !== content) {
      newTree.set(name, content)
    }
  }

  const hash = repo.generateHash()
  const commit: CommitData = {
    hash,
    message: targetCommit.message,
    author: targetCommit.author,
    timestamp: Date.now(),
    parents: [currentHash!],
    tree: newTree,
  }

  repo.commits.set(hash, commit)

  if (repo.head.type === 'branch') {
    repo.branches.set(repo.head.name, hash)
  }
  repo.head.hash = hash

  // Restore workdir
  repo.files.clear()
  repo.indexFiles.clear()
  for (const [name, content] of newTree) {
    repo.files.set(name, content)
    repo.indexFiles.set(name, content)
  }

  repo.addReflog('cherry-pick', `cherry-pick: ${targetCommit.message}`)

  return ok(`[${repo.head.type === 'branch' ? repo.head.name : 'HEAD'} ${hash}] ${targetCommit.message}`)
}

// ─── git reflog ────────────────────────────────────────────────────────────────

export function gitReflog(repo: SimRepo, _parsed: ParsedCommand): CommandResult {
  if (!repo.initialized) return err('fatal: not a git repository')

  if (repo.reflog.length === 0) {
    return ok('')
  }

  const lines = repo.reflog.map((entry, i) => {
    return `${entry.hash} HEAD@{${i}}: ${entry.action}: ${entry.message}`
  })

  return ok(lines.join('\n'))
}

// ─── git remote ────────────────────────────────────────────────────────────────

export function gitRemote(repo: SimRepo, parsed: ParsedCommand): CommandResult {
  if (!repo.initialized) return err('fatal: not a git repository')

  if (repo.remoteRepo === null) {
    return ok('')
  }

  const verbose = parsed.flags['-v'] === true || parsed.flags['--verbose'] === true

  if (verbose) {
    return ok(
      'origin\thttps://github.com/user/repo.git (fetch)\n' +
      'origin\thttps://github.com/user/repo.git (push)'
    )
  }

  return ok('origin')
}

// ─── git fetch ─────────────────────────────────────────────────────────────────

export function gitFetch(repo: SimRepo, _parsed: ParsedCommand): CommandResult {
  if (!repo.initialized) return err('fatal: not a git repository')

  if (!repo.remoteRepo) {
    return err("fatal: 'origin' does not appear to be a git repository")
  }

  const remote = repo.remoteRepo

  // Copy all commits from remote
  for (const [hash, commit] of remote.commits) {
    if (!repo.commits.has(hash)) {
      repo.commits.set(hash, {
        ...commit,
        tree: new Map(commit.tree),
      })
    }
  }

  // Update remote branch refs
  for (const [name, hash] of remote.branches) {
    repo.remoteBranches.set(`origin/${name}`, hash)
  }

  const lines: string[] = ['From https://github.com/user/repo.git']
  for (const [name] of remote.branches) {
    lines.push(` * [updated]        ${name} -> origin/${name}`)
  }

  return ok(lines.join('\n'))
}

// ─── git push ──────────────────────────────────────────────────────────────────

export function gitPush(repo: SimRepo, parsed: ParsedCommand): CommandResult {
  if (!repo.initialized) return err('fatal: not a git repository')

  if (!repo.remoteRepo) {
    // If -u flag, create remote
    const setUpstream = parsed.flags['-u'] !== undefined || parsed.flags['--set-upstream'] !== undefined
    if (setUpstream || parsed.args.includes('origin')) {
      repo.remoteRepo = new (repo.constructor as typeof SimRepo)()
      repo.remoteRepo.initialized = true
    } else {
      return err("fatal: 'origin' does not appear to be a git repository")
    }
  }

  const remote = repo.remoteRepo

  const branchName = repo.head.type === 'branch' ? repo.head.name : ''
  if (!branchName) {
    return err('fatal: You are not currently on a branch.')
  }

  const currentHash = repo.getHeadHash()
  if (!currentHash) {
    return err('error: src refspec does not match any')
  }

  // Check for non-fast-forward (unless force)
  const forceWithLease = parsed.flags['--force-with-lease'] === true
  const remoteBranchHash = remote.branches.get(branchName)
  if (remoteBranchHash && !forceWithLease) {
    const localAncestors = repo.getAncestors(currentHash)
    if (!localAncestors.has(remoteBranchHash)) {
      return err(
        'error: failed to push some refs\n' +
        "hint: Updates were rejected because the tip of your current branch is behind\n" +
        'hint: its remote counterpart.'
      )
    }
  }

  // Copy all reachable commits to remote
  const ancestors = repo.getAncestors(currentHash)
  for (const hash of ancestors) {
    const commit = repo.commits.get(hash)
    if (commit && !remote.commits.has(hash)) {
      remote.commits.set(hash, {
        ...commit,
        tree: new Map(commit.tree),
      })
    }
  }

  // Update remote branch
  remote.branches.set(branchName, currentHash)
  remote.head = { type: 'branch', name: branchName, hash: currentHash }

  // Update local remote tracking branch
  repo.remoteBranches.set(`origin/${branchName}`, currentHash)

  return ok(
    `To https://github.com/user/repo.git\n` +
    `   ${remoteBranchHash ? remoteBranchHash + '..' : ''}${currentHash} ${branchName} -> ${branchName}`
  )
}

// ─── git pull ──────────────────────────────────────────────────────────────────

export function gitPull(repo: SimRepo, parsed: ParsedCommand): CommandResult {
  if (!repo.initialized) return err('fatal: not a git repository')

  if (!repo.remoteRepo) {
    return err("fatal: 'origin' does not appear to be a git repository")
  }

  // First fetch
  const fetchResult = gitFetch(repo, parsed)
  if (fetchResult.returncode !== 0) return fetchResult

  const branchName = repo.head.type === 'branch' ? repo.head.name : ''
  if (!branchName) {
    return err('fatal: You are not currently on a branch.')
  }

  const remoteBranchKey = `origin/${branchName}`
  const remoteBranchHash = repo.remoteBranches.get(remoteBranchKey)
  if (!remoteBranchHash) {
    return ok('Already up to date.')
  }

  const currentHash = repo.getHeadHash()
  if (currentHash === remoteBranchHash) {
    return ok('Already up to date.')
  }

  const useRebase = parsed.flags['--rebase'] === true

  if (useRebase) {
    // Simulate rebase onto remote branch
    const rebaseParsed: ParsedCommand = {
      command: 'git',
      subcommand: 'rebase',
      args: [remoteBranchKey],
      flags: {},
    }
    return gitRebase(repo, rebaseParsed)
  }

  // Merge
  const mergeParsed: ParsedCommand = {
    command: 'git',
    subcommand: 'merge',
    args: [remoteBranchKey],
    flags: {},
  }
  return gitMerge(repo, mergeParsed)
}

// ─── git stash ─────────────────────────────────────────────────────────────────

export function gitStash(repo: SimRepo, parsed: ParsedCommand): CommandResult {
  if (!repo.initialized) return err('fatal: not a git repository')

  const subAction = parsed.args[0]

  if (subAction === 'list') {
    if (repo.stash.length === 0) {
      return ok('')
    }
    const lines = repo.stash.map((entry, i) => {
      return `stash@{${i}}: On ${entry.baseBranch}: ${entry.message}`
    })
    return ok(lines.join('\n'))
  }

  if (subAction === 'pop') {
    if (repo.stash.length === 0) {
      return err('error: No stash entries found.')
    }

    const entry = repo.stash.shift()!

    // Restore files
    for (const [name, content] of entry.files) {
      repo.files.set(name, content)
    }
    for (const [name, content] of entry.indexFiles) {
      repo.indexFiles.set(name, content)
    }

    return ok(`On branch ${repo.head.type === 'branch' ? repo.head.name : 'HEAD'}\nDropped stash@{0}`)
  }

  // Default: stash push
  const status = repo.computeWorkdirStatus()
  const hasChanges =
    status.modified.length > 0 ||
    status.staged.length > 0 ||
    status.staged_modified.length > 0 ||
    status.staged_deleted.length > 0 ||
    status.deleted.length > 0

  if (!hasChanges) {
    return err('No local changes to save')
  }

  const entry = {
    message: 'WIP on ' + (repo.head.type === 'branch' ? repo.head.name : 'HEAD'),
    files: new Map(repo.files),
    indexFiles: new Map(repo.indexFiles),
    baseBranch: repo.head.type === 'branch' ? repo.head.name : 'HEAD',
    baseHash: repo.getHeadHash(),
  }

  repo.stash.unshift(entry)

  // Restore workdir/index to HEAD commit state
  const headHash = repo.getHeadHash()
  if (headHash) {
    restoreWorkdirFromCommit(repo, headHash)
  }

  return ok(`Saved working directory and index state ${entry.message}`)
}

// ─── git restore ───────────────────────────────────────────────────────────────

export function gitRestore(repo: SimRepo, parsed: ParsedCommand): CommandResult {
  if (!repo.initialized) return err('fatal: not a git repository')

  if (parsed.args.length === 0) {
    return err('fatal: you must specify path(s) to restore')
  }

  const staged = parsed.flags['--staged'] === true

  for (const fileName of parsed.args) {
    if (staged) {
      // Restore from HEAD commit to index (unstage)
      const headHash = repo.getHeadHash()
      const headCommit = headHash ? repo.commits.get(headHash) : null
      if (headCommit && headCommit.tree.has(fileName)) {
        repo.indexFiles.set(fileName, headCommit.tree.get(fileName)!)
      } else {
        // File was new (not in HEAD), remove from index
        repo.indexFiles.delete(fileName)
      }
    } else {
      // Restore from index to workdir
      if (repo.indexFiles.has(fileName)) {
        repo.files.set(fileName, repo.indexFiles.get(fileName)!)
      } else {
        return err(`error: pathspec '${fileName}' did not match any file(s) known to git`)
      }
    }
  }

  return ok('')
}

// ─── git tag ───────────────────────────────────────────────────────────────────

export function gitTag(repo: SimRepo, parsed: ParsedCommand): CommandResult {
  if (!repo.initialized) return err('fatal: not a git repository')

  const deleteFlag = parsed.flags['-d'] as string | boolean | undefined

  // git tag -d <name>
  if (deleteFlag) {
    const name = typeof deleteFlag === 'string' ? deleteFlag : parsed.args[0]
    if (!name) return err('error: tag name required')
    if (!repo.tags.has(name)) {
      return err(`error: tag '${name}' not found.`)
    }
    const hash = repo.tags.get(name)!
    repo.tags.delete(name)
    return ok(`Deleted tag '${name}' (was ${hash}).`)
  }

  // git tag <name> [<ref>] — create tag
  if (parsed.args.length > 0) {
    const name = parsed.args[0]
    if (repo.tags.has(name)) {
      return err(`fatal: tag '${name}' already exists`)
    }
    // Optional target ref (defaults to HEAD)
    const targetRef = parsed.args[1]
    const targetHash = targetRef ? repo.resolveRef(targetRef) : repo.getHeadHash()
    if (!targetHash) {
      return err(
        targetRef
          ? `fatal: Failed to resolve '${targetRef}' as a valid ref.`
          : 'fatal: Failed to resolve HEAD as a valid ref.'
      )
    }
    repo.tags.set(name, targetHash)
    return ok('')
  }

  // git tag — list tags
  const names = Array.from(repo.tags.keys()).sort()
  return ok(names.join('\n'))
}

// ─── Command dispatcher ────────────────────────────────────────────────────────

const COMMAND_MAP: Record<string, (repo: SimRepo, parsed: ParsedCommand) => CommandResult> = {
  'init': gitInit,
  'add': gitAdd,
  'rm': gitRm,
  'commit': gitCommit,
  'status': gitStatus,
  'log': gitLog,
  'diff': gitDiff,
  'branch': gitBranch,
  'checkout': gitCheckout,
  'switch': gitSwitch,
  'merge': gitMerge,
  'rebase': gitRebase,
  'reset': gitReset,
  'revert': gitRevert,
  'cherry-pick': gitCherryPick,
  'reflog': gitReflog,
  'remote': gitRemote,
  'fetch': gitFetch,
  'push': gitPush,
  'pull': gitPull,
  'stash': gitStash,
  'restore': gitRestore,
  'tag': gitTag,
}

export function dispatchCommand(repo: SimRepo, parsed: ParsedCommand): CommandResult {
  const handler = COMMAND_MAP[parsed.subcommand]
  if (!handler) {
    return {
      stdout: '',
      stderr: `git: '${parsed.subcommand}' is not a git command. See 'git --help'.`,
      returncode: 1,
    }
  }
  return handler(repo, parsed)
}
