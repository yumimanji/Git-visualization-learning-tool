import { describe, it, expect } from 'vitest'
import { SimRepo } from '../repo'
import { executeCommand } from '../index'
import { parseCommand } from '../parser'
import { createFile, editFile, deleteFile, readFile, listFiles } from '../fileOps'

// ─── Helper ────────────────────────────────────────────────────────────────────

function initRepo(): SimRepo {
  const repo = new SimRepo()
  executeCommand(repo, 'git init')
  return repo
}

function initRepoWithCommit(): SimRepo {
  const repo = initRepo()
  createFile(repo, 'file1.txt', 'hello')
  executeCommand(repo, 'git add .')
  executeCommand(repo, 'git commit -m "initial commit"')
  return repo
}

// ─── 1. Basic flow: init → createFile → add → commit → verify state ───────────

describe('Basic flow', () => {
  it('should init, add file, and commit', () => {
    const repo = new SimRepo()

    const initResult = executeCommand(repo, 'git init')
    expect(initResult.returncode).toBe(0)
    expect(initResult.stdout).toContain('Initialized')
    expect(repo.initialized).toBe(true)

    createFile(repo, 'hello.txt', 'Hello World')
    expect(readFile(repo, 'hello.txt')).toBe('Hello World')

    const addResult = executeCommand(repo, 'git add hello.txt')
    expect(addResult.returncode).toBe(0)

    const commitResult = executeCommand(repo, 'git commit -m "first commit"')
    expect(commitResult.returncode).toBe(0)
    expect(commitResult.stdout).toContain('first commit')

    const state = repo.getState()
    expect(state.commits.length).toBe(1)
    expect(state.commits[0].message).toBe('first commit')
    expect(state.head.type).toBe('branch')
    expect(state.head.name).toBe('main')
    expect(state.head.hash).toBeTruthy()
    expect(state.refs.heads['main']).toBe(state.head.hash)
    expect(state.index).toContain('hello.txt')
    expect(state.workdir.untracked).toEqual([])
    expect(state.workdir.modified).toEqual([])
  })

  it('should track untracked and modified files correctly', () => {
    const repo = initRepoWithCommit()

    createFile(repo, 'new.txt', 'new file')
    editFile(repo, 'file1.txt', 'modified content')

    const state = repo.getState()
    expect(state.workdir.untracked).toContain('new.txt')
    expect(state.workdir.modified).toContain('file1.txt')
  })

  it('should handle git add . to stage all files', () => {
    const repo = initRepo()
    createFile(repo, 'a.txt', 'a')
    createFile(repo, 'b.txt', 'b')

    executeCommand(repo, 'git add .')
    const state = repo.getState()
    expect(state.index).toContain('a.txt')
    expect(state.index).toContain('b.txt')
  })

  it('should handle git status output', () => {
    const repo = initRepoWithCommit()
    createFile(repo, 'new.txt', 'new')

    const statusResult = executeCommand(repo, 'git status')
    expect(statusResult.returncode).toBe(0)
    expect(statusResult.stdout).toContain('On branch main')
    expect(statusResult.stdout).toContain('Untracked files')
    expect(statusResult.stdout).toContain('new.txt')
  })

  it('should show clean status after commit', () => {
    const repo = initRepoWithCommit()

    const statusResult = executeCommand(repo, 'git status')
    expect(statusResult.stdout).toContain('nothing to commit, working tree clean')
  })

  it('should handle git rm', () => {
    const repo = initRepoWithCommit()
    const rmResult = executeCommand(repo, 'git rm file1.txt')
    expect(rmResult.returncode).toBe(0)
    expect(readFile(repo, 'file1.txt')).toBeNull()
    expect(repo.indexFiles.has('file1.txt')).toBe(false)
  })

  it('should handle commit --amend', () => {
    const repo = initRepoWithCommit()
    const oldHash = repo.getHeadHash()

    const amendResult = executeCommand(repo, 'git commit --amend -m "amended commit"')
    expect(amendResult.returncode).toBe(0)
    expect(amendResult.stdout).toContain('amended commit')

    const newHash = repo.getHeadHash()
    expect(newHash).not.toBe(oldHash)
    expect(repo.commits.get(newHash)!.message).toBe('amended commit')
    // Old commit still exists
    expect(repo.commits.has(oldHash)).toBe(true)
  })

  it('should fail commit when nothing staged', () => {
    const repo = initRepoWithCommit()
    const result = executeCommand(repo, 'git commit -m "empty"')
    expect(result.returncode).toBe(1)
    expect(result.stderr).toContain('nothing to commit')
  })

  it('should handle git diff', () => {
    const repo = initRepoWithCommit()
    editFile(repo, 'file1.txt', 'modified content')
    // file1.txt is tracked (in index), so modifying workdir shows diff
    // But we need to NOT re-add so workdir differs from index
    const diffResult = executeCommand(repo, 'git diff')
    expect(diffResult.returncode).toBe(0)
    expect(diffResult.stdout).toContain('file1.txt')
  })

  it('should handle git log', () => {
    const repo = initRepoWithCommit()
    createFile(repo, 'file2.txt', 'two')
    executeCommand(repo, 'git add .')
    executeCommand(repo, 'git commit -m "second commit"')

    const logResult = executeCommand(repo, 'git log --oneline')
    expect(logResult.returncode).toBe(0)
    expect(logResult.stdout).toContain('second commit')
    expect(logResult.stdout).toContain('initial commit')
  })

  it('should handle git log --all', () => {
    const repo = initRepoWithCommit()
    executeCommand(repo, 'git branch feature')
    executeCommand(repo, 'git checkout feature')
    createFile(repo, 'feat.txt', 'feature')
    executeCommand(repo, 'git add .')
    executeCommand(repo, 'git commit -m "feature commit"')

    executeCommand(repo, 'git checkout main')
    const logResult = executeCommand(repo, 'git log --oneline --all')
    expect(logResult.stdout).toContain('feature commit')
    expect(logResult.stdout).toContain('initial commit')
  })
})

// ─── 2. Branching: create → checkout → commit → merge ─────────────────────────

describe('Branching and merging', () => {
  it('should create and list branches', () => {
    const repo = initRepoWithCommit()

    executeCommand(repo, 'git branch feature')
    const listResult = executeCommand(repo, 'git branch')
    expect(listResult.stdout).toContain('* main')
    expect(listResult.stdout).toContain('feature')
  })

  it('should checkout branch', () => {
    const repo = initRepoWithCommit()
    executeCommand(repo, 'git branch feature')

    const result = executeCommand(repo, 'git checkout feature')
    expect(result.returncode).toBe(0)
    expect(result.stdout).toContain("Switched to branch 'feature'")
    expect(repo.head.name).toBe('feature')
  })

  it('should create and checkout with -b flag', () => {
    const repo = initRepoWithCommit()

    const result = executeCommand(repo, 'git checkout -b feature')
    expect(result.returncode).toBe(0)
    expect(result.stdout).toContain("Switched to a new branch 'feature'")
    expect(repo.head.name).toBe('feature')
  })

  it('should use git switch -c', () => {
    const repo = initRepoWithCommit()

    const result = executeCommand(repo, 'git switch -c feature')
    expect(result.returncode).toBe(0)
    expect(repo.head.name).toBe('feature')
  })

  it('should fast-forward merge', () => {
    const repo = initRepoWithCommit()
    executeCommand(repo, 'git checkout -b feature')

    createFile(repo, 'feature.txt', 'feature work')
    executeCommand(repo, 'git add .')
    executeCommand(repo, 'git commit -m "feature work"')
    const featureHash = repo.getHeadHash()

    executeCommand(repo, 'git checkout main')
    const mergeResult = executeCommand(repo, 'git merge feature')
    expect(mergeResult.returncode).toBe(0)
    expect(mergeResult.stdout).toContain('Fast-forward')
    expect(repo.getHeadHash()).toBe(featureHash)
  })

  it('should three-way merge (no conflict)', () => {
    const repo = initRepoWithCommit()

    // Create feature branch and add a file
    executeCommand(repo, 'git checkout -b feature')
    createFile(repo, 'feature.txt', 'feature work')
    executeCommand(repo, 'git add .')
    executeCommand(repo, 'git commit -m "feature work"')

    // Go back to main and add a different file
    executeCommand(repo, 'git checkout main')
    createFile(repo, 'main.txt', 'main work')
    executeCommand(repo, 'git add .')
    executeCommand(repo, 'git commit -m "main work"')

    const mergeResult = executeCommand(repo, 'git merge feature')
    expect(mergeResult.returncode).toBe(0)
    expect(mergeResult.stdout).toContain("Merge made by the 'ort' strategy")

    // Merge commit should have two parents
    const headHash = repo.getHeadHash()
    const mergeCommit = repo.commits.get(headHash)!
    expect(mergeCommit.parents.length).toBe(2)

    // Both files should exist
    expect(repo.files.has('feature.txt')).toBe(true)
    expect(repo.files.has('main.txt')).toBe(true)
  })

  it('should detect merge conflict', () => {
    const repo = initRepoWithCommit()

    // Modify file1.txt on feature
    executeCommand(repo, 'git checkout -b feature')
    editFile(repo, 'file1.txt', 'feature version')
    executeCommand(repo, 'git add .')
    executeCommand(repo, 'git commit -m "feature change"')

    // Modify file1.txt on main differently
    executeCommand(repo, 'git checkout main')
    editFile(repo, 'file1.txt', 'main version')
    executeCommand(repo, 'git add .')
    executeCommand(repo, 'git commit -m "main change"')

    const mergeResult = executeCommand(repo, 'git merge feature')
    expect(mergeResult.returncode).toBe(1)
    expect(mergeResult.stderr).toContain('CONFLICT')
    expect(mergeResult.stderr).toContain('file1.txt')
  })

  it('should resolve merge conflict end-to-end', () => {
    const repo = initRepoWithCommit()

    executeCommand(repo, 'git checkout -b feature')
    editFile(repo, 'file1.txt', 'feature version')
    executeCommand(repo, 'git add .')
    executeCommand(repo, 'git commit -m "feature change"')

    executeCommand(repo, 'git checkout main')
    editFile(repo, 'file1.txt', 'main version')
    executeCommand(repo, 'git add .')
    executeCommand(repo, 'git commit -m "main change"')

    // Merge triggers conflict
    const mergeResult = executeCommand(repo, 'git merge feature')
    expect(mergeResult.returncode).toBe(1)
    expect(mergeResult.stderr).toContain('CONFLICT')

    // Conflicted file has markers
    const content = readFile(repo, 'file1.txt')
    expect(content).toContain('<<<<<<< HEAD')
    expect(content).toContain('main version')
    expect(content).toContain('feature version')
    expect(content).toContain('>>>>>>>')

    // Status shows conflicted
    const state = repo.getState()
    expect(state.workdir.conflicted).toContain('file1.txt')

    // Cannot commit with unresolved conflicts
    const badCommit = executeCommand(repo, 'git commit -m "nope"')
    expect(badCommit.returncode).toBe(1)
    expect(badCommit.stderr).toContain('unmerged')

    // Resolve: edit file, add, commit
    editFile(repo, 'file1.txt', 'resolved version')
    executeCommand(repo, 'git add file1.txt')
    const commitResult = executeCommand(repo, 'git commit -m "resolve conflict"')
    expect(commitResult.returncode).toBe(0)

    // Merge commit has two parents
    const finalState = repo.getState()
    const mergeCommit = finalState.commits[0]
    expect(mergeCommit.parents.length).toBe(2)
    expect(finalState.workdir.conflicted).toEqual([])
  })

  it('should delete branch', () => {
    const repo = initRepoWithCommit()
    executeCommand(repo, 'git branch feature')

    const result = executeCommand(repo, 'git branch -d feature')
    expect(result.returncode).toBe(0)
    expect(result.stdout).toContain('Deleted branch feature')
    expect(repo.branches.has('feature')).toBe(false)
  })

  it('should not delete current branch', () => {
    const repo = initRepoWithCommit()
    const result = executeCommand(repo, 'git branch -d main')
    expect(result.returncode).toBe(1)
    expect(result.stderr).toContain('Cannot delete')
  })

  it('should handle detached HEAD checkout', () => {
    const repo = initRepoWithCommit()
    const hash = repo.getHeadHash()

    createFile(repo, 'second.txt', 'second')
    executeCommand(repo, 'git add .')
    executeCommand(repo, 'git commit -m "second"')

    const result = executeCommand(repo, `git checkout ${hash}`)
    expect(result.returncode).toBe(0)
    expect(result.stdout).toContain('detached HEAD')
    expect(repo.head.type).toBe('detached')
  })
})

// ─── 3. Reset three modes ─────────────────────────────────────────────────────

describe('Git reset', () => {
  function setupThreeCommits() {
    const repo = initRepo()

    createFile(repo, 'file1.txt', 'v1')
    executeCommand(repo, 'git add .')
    executeCommand(repo, 'git commit -m "commit 1"')
    const hash1 = repo.getHeadHash()

    createFile(repo, 'file2.txt', 'v2')
    executeCommand(repo, 'git add .')
    executeCommand(repo, 'git commit -m "commit 2"')
    const hash2 = repo.getHeadHash()

    createFile(repo, 'file3.txt', 'v3')
    executeCommand(repo, 'git add .')
    executeCommand(repo, 'git commit -m "commit 3"')
    const hash3 = repo.getHeadHash()

    return { repo, hash1, hash2, hash3 }
  }

  it('should reset --soft: move HEAD only', () => {
    const { repo, hash1 } = setupThreeCommits()

    const result = executeCommand(repo, `git reset --soft ${hash1}`)
    expect(result.returncode).toBe(0)
    expect(repo.getHeadHash()).toBe(hash1)

    // Index should still have file2 and file3 (from commit 3's state)
    expect(repo.indexFiles.has('file2.txt')).toBe(true)
    expect(repo.indexFiles.has('file3.txt')).toBe(true)

    // Workdir should still have all files
    expect(repo.files.has('file1.txt')).toBe(true)
    expect(repo.files.has('file2.txt')).toBe(true)
    expect(repo.files.has('file3.txt')).toBe(true)

    // Staged changes should show file2 and file3 as new
    const status = repo.computeWorkdirStatus()
    expect(status.staged).toContain('file2.txt')
    expect(status.staged).toContain('file3.txt')
  })

  it('should reset --mixed: move HEAD + reset index', () => {
    const { repo, hash1 } = setupThreeCommits()

    const result = executeCommand(repo, `git reset --mixed ${hash1}`)
    expect(result.returncode).toBe(0)
    expect(repo.getHeadHash()).toBe(hash1)

    // Index should only have file1 (matching commit 1)
    expect(repo.indexFiles.has('file1.txt')).toBe(true)
    expect(repo.indexFiles.has('file2.txt')).toBe(false)
    expect(repo.indexFiles.has('file3.txt')).toBe(false)

    // Workdir should still have all files
    expect(repo.files.has('file1.txt')).toBe(true)
    expect(repo.files.has('file2.txt')).toBe(true)
    expect(repo.files.has('file3.txt')).toBe(true)

    // file2 and file3 should be untracked now
    const status = repo.computeWorkdirStatus()
    expect(status.untracked).toContain('file2.txt')
    expect(status.untracked).toContain('file3.txt')
  })

  it('should reset --hard: move HEAD + reset index + reset workdir', () => {
    const { repo, hash1 } = setupThreeCommits()

    const result = executeCommand(repo, `git reset --hard ${hash1}`)
    expect(result.returncode).toBe(0)
    expect(repo.getHeadHash()).toBe(hash1)

    // Index should only have file1
    expect(repo.indexFiles.has('file1.txt')).toBe(true)
    expect(repo.indexFiles.has('file2.txt')).toBe(false)

    // Workdir should only have file1
    expect(repo.files.has('file1.txt')).toBe(true)
    expect(repo.files.has('file2.txt')).toBe(false)
    expect(repo.files.has('file3.txt')).toBe(false)

    // Status should be clean
    const status = repo.computeWorkdirStatus()
    expect(status.modified).toEqual([])
    expect(status.untracked).toEqual([])
    expect(status.staged).toEqual([])
  })

  it('should default to mixed reset', () => {
    const { repo, hash1 } = setupThreeCommits()

    executeCommand(repo, `git reset ${hash1}`)
    expect(repo.getHeadHash()).toBe(hash1)

    // Index reset but workdir preserved
    expect(repo.indexFiles.has('file2.txt')).toBe(false)
    expect(repo.files.has('file2.txt')).toBe(true)
  })
})

// ─── 4. Rebase ────────────────────────────────────────────────────────────────

describe('Git rebase', () => {
  it('should rebase commits linearly', () => {
    const repo = initRepoWithCommit()

    // Create feature branch
    executeCommand(repo, 'git checkout -b feature')
    createFile(repo, 'feat1.txt', 'feat1')
    executeCommand(repo, 'git add .')
    executeCommand(repo, 'git commit -m "feature 1"')
    createFile(repo, 'feat2.txt', 'feat2')
    executeCommand(repo, 'git add .')
    executeCommand(repo, 'git commit -m "feature 2"')

    // Add a commit on main
    executeCommand(repo, 'git checkout main')
    createFile(repo, 'main2.txt', 'main2')
    executeCommand(repo, 'git add .')
    executeCommand(repo, 'git commit -m "main 2"')
    const mainHash = repo.getHeadHash()

    // Rebase feature onto main
    executeCommand(repo, 'git checkout feature')
    const rebaseResult = executeCommand(repo, 'git rebase main')
    expect(rebaseResult.returncode).toBe(0)
    expect(rebaseResult.stdout).toContain('Successfully rebased')
    expect(rebaseResult.stdout).toContain('2 commit(s) rebased')

    // History should be linear: feature -> feature 2 -> feature 1 -> main 2 -> initial
    const history = repo.getCommitHistory(repo.getHeadHash())
    expect(history.length).toBe(4) // feature2, feature1, main2, initial

    // The first parent of the rebased "feature 1" should be main 2
    const feat1Rebased = history.find(c => c.message === 'feature 1')!
    expect(feat1Rebased.parents[0]).toBe(mainHash)

    // The first parent of "feature 2" should be the rebased "feature 1"
    const feat2Rebased = history.find(c => c.message === 'feature 2')!
    expect(feat2Rebased.parents[0]).toBe(feat1Rebased.hash)
  })

  it('should handle rebase when already up to date', () => {
    const repo = initRepoWithCommit()
    // Feature is at same point as main, rebase should be trivial
    executeCommand(repo, 'git checkout -b feature')
    const result = executeCommand(repo, 'git rebase main')
    expect(result.returncode).toBe(0)
  })
})

// ─── 5. Reflog ────────────────────────────────────────────────────────────────

describe('Git reflog', () => {
  it('should record all HEAD-moving operations', () => {
    const repo = initRepo()

    createFile(repo, 'file.txt', 'hello')
    executeCommand(repo, 'git add .')
    executeCommand(repo, 'git commit -m "commit 1"')
    const hash1 = repo.getHeadHash()

    createFile(repo, 'file2.txt', 'world')
    executeCommand(repo, 'git add .')
    executeCommand(repo, 'git commit -m "commit 2"')

    executeCommand(repo, `git reset --hard ${hash1}`)

    const reflogResult = executeCommand(repo, 'git reflog')
    expect(reflogResult.returncode).toBe(0)

    // Should have: init, commit 1, commit 2, reset
    expect(reflogResult.stdout).toContain('commit: commit 1')
    expect(reflogResult.stdout).toContain('commit: commit 2')
    expect(reflogResult.stdout).toContain('reset: moving to')
  })

  it('should record checkout in reflog', () => {
    const repo = initRepoWithCommit()
    executeCommand(repo, 'git checkout -b feature')
    executeCommand(repo, 'git checkout main')

    const reflogResult = executeCommand(repo, 'git reflog')
    expect(reflogResult.stdout).toContain('checkout: moving from')
  })
})

// ─── 6. Remote operations ─────────────────────────────────────────────────────

describe('Remote operations', () => {
  it('should push and create remote', () => {
    const repo = initRepoWithCommit()

    const pushResult = executeCommand(repo, 'git push -u origin main')
    expect(pushResult.returncode).toBe(0)
    expect(repo.remoteRepo).not.toBeNull()
    expect(repo.remoteRepo!.branches.get('main')).toBe(repo.getHeadHash())
  })

  it('should fetch from remote', () => {
    const repo = initRepoWithCommit()
    executeCommand(repo, 'git push -u origin main')

    // Add a commit directly on remote
    const remote = repo.remoteRepo!
    const remoteTree = new Map(remote.commits.get(remote.getHeadHash())!.tree)
    remoteTree.set('remote-file.txt', 'from remote')
    const remoteHash = remote.generateHash()
    remote.commits.set(remoteHash, {
      hash: remoteHash,
      message: 'remote commit',
      author: 'Remote <remote@example.com>',
      timestamp: Date.now(),
      parents: [remote.getHeadHash()],
      tree: remoteTree,
    })
    remote.branches.set('main', remoteHash)

    const fetchResult = executeCommand(repo, 'git fetch')
    expect(fetchResult.returncode).toBe(0)
    expect(repo.remoteBranches.get('origin/main')).toBe(remoteHash)
    expect(repo.commits.has(remoteHash)).toBe(true)
  })

  it('should pull (fetch + merge)', () => {
    const repo = initRepoWithCommit()
    executeCommand(repo, 'git push -u origin main')

    // Add commit on remote
    const remote = repo.remoteRepo!
    const remoteTree = new Map(remote.commits.get(remote.getHeadHash())!.tree)
    remoteTree.set('remote-file.txt', 'from remote')
    const remoteHash = remote.generateHash()
    remote.commits.set(remoteHash, {
      hash: remoteHash,
      message: 'remote commit',
      author: 'Remote <remote@example.com>',
      timestamp: Date.now(),
      parents: [remote.getHeadHash()],
      tree: remoteTree,
    })
    remote.branches.set('main', remoteHash)

    const pullResult = executeCommand(repo, 'git pull')
    expect(pullResult.returncode).toBe(0)

    // Local should now have the remote commit
    expect(repo.getHeadHash()).toBe(remoteHash)
    expect(repo.files.has('remote-file.txt')).toBe(true)
  })

  it('should pull --rebase', () => {
    const repo = initRepoWithCommit()
    executeCommand(repo, 'git push -u origin main')

    // Add commit locally
    createFile(repo, 'local.txt', 'local')
    executeCommand(repo, 'git add .')
    executeCommand(repo, 'git commit -m "local commit"')

    // Add commit on remote
    const remote = repo.remoteRepo!
    const remoteTree = new Map(remote.commits.get(remote.branches.get('main')!)!.tree)
    remoteTree.set('remote-file.txt', 'from remote')
    const remoteHash = remote.generateHash()
    remote.commits.set(remoteHash, {
      hash: remoteHash,
      message: 'remote commit',
      author: 'Remote <remote@example.com>',
      timestamp: Date.now(),
      parents: [remote.branches.get('main')!],
      tree: remoteTree,
    })
    remote.branches.set('main', remoteHash)

    const pullResult = executeCommand(repo, 'git pull --rebase')
    expect(pullResult.returncode).toBe(0)
    expect(pullResult.stdout).toContain('Successfully rebased')
  })

  it('should show remote info', () => {
    const repo = initRepoWithCommit()
    executeCommand(repo, 'git push -u origin main')

    const remoteResult = executeCommand(repo, 'git remote -v')
    expect(remoteResult.returncode).toBe(0)
    expect(remoteResult.stdout).toContain('origin')
  })
})

// ─── 7. Parser tests ──────────────────────────────────────────────────────────

describe('Command parser', () => {
  it('should parse simple command', () => {
    const parsed = parseCommand('git status')
    expect(parsed.command).toBe('git')
    expect(parsed.subcommand).toBe('status')
    expect(parsed.args).toEqual([])
    expect(parsed.flags).toEqual({})
  })

  it('should parse double-quoted message', () => {
    const parsed = parseCommand('git commit -m "hello world"')
    expect(parsed.command).toBe('git')
    expect(parsed.subcommand).toBe('commit')
    expect(parsed.flags['-m']).toBe('hello world')
  })

  it('should parse single-quoted message', () => {
    const parsed = parseCommand("git commit -m 'hello world'")
    expect(parsed.flags['-m']).toBe('hello world')
  })

  it('should parse boolean flags', () => {
    const parsed = parseCommand('git commit --amend -m "fix"')
    expect(parsed.flags['--amend']).toBe(true)
    expect(parsed.flags['-m']).toBe('fix')
  })

  it('should parse positional args', () => {
    const parsed = parseCommand('git add file1.txt file2.txt')
    expect(parsed.args).toEqual(['file1.txt', 'file2.txt'])
  })

  it('should handle --flag=value syntax', () => {
    const parsed = parseCommand('git log --format=oneline')
    expect(parsed.flags['--format']).toBe('oneline')
  })

  it('should handle empty input', () => {
    const parsed = parseCommand('')
    expect(parsed.command).toBe('')
  })

  it('should handle git log --oneline --all', () => {
    const parsed = parseCommand('git log --oneline --all')
    expect(parsed.subcommand).toBe('log')
    expect(parsed.flags['--oneline']).toBe(true)
    expect(parsed.flags['--all']).toBe(true)
  })
})

// ─── Additional command tests ──────────────────────────────────────────────────

describe('Revert and cherry-pick', () => {
  it('should revert a commit', () => {
    const repo = initRepoWithCommit()

    createFile(repo, 'file2.txt', 'added in commit 2')
    executeCommand(repo, 'git add .')
    executeCommand(repo, 'git commit -m "add file2"')
    const hash2 = repo.getHeadHash()

    const revertResult = executeCommand(repo, `git revert ${hash2}`)
    expect(revertResult.returncode).toBe(0)
    expect(revertResult.stdout).toContain('Revert "add file2"')

    // file2.txt should be removed
    expect(repo.files.has('file2.txt')).toBe(false)
    // file1.txt should still exist
    expect(repo.files.has('file1.txt')).toBe(true)
  })

  it('should cherry-pick a commit', () => {
    const repo = initRepoWithCommit()

    // Create a commit on feature branch
    executeCommand(repo, 'git checkout -b feature')
    createFile(repo, 'cherry.txt', 'cherry content')
    executeCommand(repo, 'git add .')
    executeCommand(repo, 'git commit -m "cherry commit"')
    const cherryHash = repo.getHeadHash()

    // Go to main and cherry-pick
    executeCommand(repo, 'git checkout main')
    expect(repo.files.has('cherry.txt')).toBe(false)

    const pickResult = executeCommand(repo, `git cherry-pick ${cherryHash}`)
    expect(pickResult.returncode).toBe(0)
    expect(pickResult.stdout).toContain('cherry commit')
    expect(repo.files.has('cherry.txt')).toBe(true)
  })
})

describe('Stash', () => {
  it('should stash and pop changes', () => {
    const repo = initRepoWithCommit()

    editFile(repo, 'file1.txt', 'modified')
    executeCommand(repo, 'git add .')

    const stashResult = executeCommand(repo, 'git stash')
    expect(stashResult.returncode).toBe(0)
    expect(stashResult.stdout).toContain('Saved working directory')

    // Workdir should be clean (back to last commit)
    expect(readFile(repo, 'file1.txt')).toBe('hello')

    // List stash
    const listResult = executeCommand(repo, 'git stash list')
    expect(listResult.stdout).toContain('stash@{0}')

    // Pop stash
    const popResult = executeCommand(repo, 'git stash pop')
    expect(popResult.returncode).toBe(0)
    expect(readFile(repo, 'file1.txt')).toBe('modified')
  })

  it('should fail stash when no changes', () => {
    const repo = initRepoWithCommit()
    const result = executeCommand(repo, 'git stash')
    expect(result.returncode).toBe(1)
    expect(result.stderr).toContain('No local changes')
  })
})

describe('Restore', () => {
  it('should restore file from index to workdir', () => {
    const repo = initRepoWithCommit()
    editFile(repo, 'file1.txt', 'modified')

    const result = executeCommand(repo, 'git restore file1.txt')
    expect(result.returncode).toBe(0)
    expect(readFile(repo, 'file1.txt')).toBe('hello')
  })

  it('should unstage with --staged', () => {
    const repo = initRepoWithCommit()
    createFile(repo, 'new.txt', 'new content')
    executeCommand(repo, 'git add new.txt')

    expect(repo.indexFiles.has('new.txt')).toBe(true)

    const result = executeCommand(repo, 'git restore --staged new.txt')
    expect(result.returncode).toBe(0)
    expect(repo.indexFiles.has('new.txt')).toBe(false)
    // File still exists in workdir
    expect(readFile(repo, 'new.txt')).toBe('new content')
  })
})

describe('Error handling', () => {
  it('should reject non-git commands', () => {
    const repo = new SimRepo()
    const result = executeCommand(repo, 'ls -la')
    expect(result.returncode).toBe(127)
    expect(result.stderr).toContain('Command not found')
  })

  it('should reject unknown git subcommands', () => {
    const repo = initRepo()
    const result = executeCommand(repo, 'git foobar')
    expect(result.returncode).toBe(1)
    expect(result.stderr).toContain('is not a git command')
  })

  it('should reject operations on uninitialized repo', () => {
    const repo = new SimRepo()
    const result = executeCommand(repo, 'git add .')
    expect(result.returncode).toBe(1)
    expect(result.stderr).toContain('not a git repository')
  })

  it('should handle empty input', () => {
    const repo = new SimRepo()
    const result = executeCommand(repo, '')
    expect(result.returncode).toBe(0)
  })

  it('should handle git with no subcommand', () => {
    const repo = new SimRepo()
    const result = executeCommand(repo, 'git')
    expect(result.stdout).toContain('usage')
  })
})

describe('File operations', () => {
  it('should create, read, edit, delete, and list files', () => {
    const repo = new SimRepo()

    createFile(repo, 'a.txt', 'aaa')
    createFile(repo, 'b.txt', 'bbb')
    expect(readFile(repo, 'a.txt')).toBe('aaa')
    expect(listFiles(repo)).toEqual(['a.txt', 'b.txt'])

    editFile(repo, 'a.txt', 'edited')
    expect(readFile(repo, 'a.txt')).toBe('edited')

    deleteFile(repo, 'a.txt')
    expect(readFile(repo, 'a.txt')).toBeNull()
    expect(listFiles(repo)).toEqual(['b.txt'])
  })
})

describe('getState consistency', () => {
  it('should return complete RepoState structure', () => {
    const repo = initRepoWithCommit()
    const state = repo.getState()

    // Verify all required fields exist
    expect(state).toHaveProperty('commits')
    expect(state).toHaveProperty('refs')
    expect(state).toHaveProperty('head')
    expect(state).toHaveProperty('index')
    expect(state).toHaveProperty('workdir')
    expect(state).toHaveProperty('reflog')

    // Verify refs structure
    expect(state.refs).toHaveProperty('heads')
    expect(state.refs).toHaveProperty('remotes')
    expect(state.refs).toHaveProperty('tags')

    // Verify head structure
    expect(state.head).toHaveProperty('type')
    expect(state.head).toHaveProperty('name')
    expect(state.head).toHaveProperty('hash')

    // Verify workdir structure
    expect(state.workdir).toHaveProperty('modified')
    expect(state.workdir).toHaveProperty('untracked')
    expect(state.workdir).toHaveProperty('deleted')
    expect(state.workdir).toHaveProperty('staged')
    expect(state.workdir).toHaveProperty('staged_modified')
    expect(state.workdir).toHaveProperty('staged_deleted')
    expect(state.workdir).toHaveProperty('conflicted')

    // Verify data correctness
    expect(state.commits.length).toBe(1)
    expect(state.refs.heads['main']).toBe(state.head.hash)
    expect(state.index).toContain('file1.txt')
    expect(state.reflog.length).toBeGreaterThan(0)
  })

  it('should maintain correct getFileTree results', () => {
    const repo = initRepoWithCommit()

    // Workdir files
    const workdirFiles = repo.getFileTree('workdir')
    expect(workdirFiles.length).toBe(1)
    expect(workdirFiles[0].name).toBe('file1.txt')

    // Index files
    const indexFiles = repo.getFileTree('index')
    expect(indexFiles.length).toBe(1)

    // Commit files
    const commitFiles = repo.getFileTree('commit')
    expect(commitFiles.length).toBe(1)
  })
})
