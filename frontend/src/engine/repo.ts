import type {
  CommitInfo,
  CommitChange,
  RefsInfo,
  HeadInfo,
  WorkdirStatus,
  ReflogEntry,
  RepoState,
  FileContent,
} from './types'

export interface CommitData {
  hash: string
  message: string
  author: string
  timestamp: number
  parents: string[]
  tree: Map<string, string>  // filename -> content snapshot at commit time
}

export interface StashEntry {
  message: string
  files: Map<string, string>       // workdir snapshot
  indexFiles: Map<string, string>  // index snapshot
  baseBranch: string
  baseHash: string
}

export class SimRepo {
  files: Map<string, string> = new Map()
  indexFiles: Map<string, string> = new Map()
  commits: Map<string, CommitData> = new Map()
  branches: Map<string, string> = new Map()
  remoteBranches: Map<string, string> = new Map()
  tags: Map<string, string> = new Map()
  head: HeadInfo = { type: 'branch', name: 'main', hash: '' }
  reflog: ReflogEntry[] = []
  remoteRepo: SimRepo | null = null
  stash: StashEntry[] = []
  initialized: boolean = false
  /** 当前待解决的冀的文件内容 */
  mergeConflicts: Map<string, { ours: string; theirs: string }> = new Map()
  /** MERGE_HEAD：正在典入的 commit hash，null 表示没有进行中的 merge */
  mergeHead: string | null = null

  generateHash(): string {
    return Math.random().toString(16).slice(2, 9)
  }

  addReflog(action: string, message: string): void {
    this.reflog.unshift({
      hash: this.head.hash,
      action,
      message,
    })
  }

  /**
   * Get the commit hash that HEAD currently points to.
   */
  getHeadHash(): string {
    if (this.head.type === 'branch') {
      return this.branches.get(this.head.name) ?? ''
    }
    return this.head.hash
  }

  /**
   * Resolve a ref (branch name, tag, hash, HEAD, HEAD~N) to a commit hash.
   */
  resolveRef(ref: string): string | null {
    if (ref === 'HEAD') {
      const h = this.getHeadHash()
      return h || null
    }

    // HEAD~N notation
    const headTildeMatch = ref.match(/^HEAD~(\d+)$/)
    if (headTildeMatch) {
      let current = this.getHeadHash()
      const n = parseInt(headTildeMatch[1], 10)
      for (let i = 0; i < n; i++) {
        const commit = this.commits.get(current)
        if (!commit || commit.parents.length === 0) return null
        current = commit.parents[0]
      }
      return current
    }

    // Branch name
    if (this.branches.has(ref)) {
      return this.branches.get(ref)!
    }

    // Remote branch (origin/xxx)
    if (this.remoteBranches.has(ref)) {
      return this.remoteBranches.get(ref)!
    }

    // Tag
    if (this.tags.has(ref)) {
      return this.tags.get(ref)!
    }

    // Direct hash (check if it exists)
    if (this.commits.has(ref)) {
      return ref
    }

    // Partial hash match
    for (const hash of this.commits.keys()) {
      if (hash.startsWith(ref)) {
        return hash
      }
    }

    return null
  }

  /**
   * Get all ancestors of a commit (including itself).
   */
  getAncestors(hash: string): Set<string> {
    const ancestors = new Set<string>()
    const stack = [hash]
    while (stack.length > 0) {
      const current = stack.pop()!
      if (ancestors.has(current)) continue
      ancestors.add(current)
      const commit = this.commits.get(current)
      if (commit) {
        for (const parent of commit.parents) {
          stack.push(parent)
        }
      }
    }
    return ancestors
  }

  /**
   * Find the merge base (common ancestor) of two commits.
   */
  findMergeBase(hash1: string, hash2: string): string | null {
    const ancestors1 = this.getAncestors(hash1)
    // BFS from hash2 to find the first common ancestor
    const visited = new Set<string>()
    const queue = [hash2]
    while (queue.length > 0) {
      const current = queue.shift()!
      if (visited.has(current)) continue
      visited.add(current)
      if (ancestors1.has(current)) return current
      const commit = this.commits.get(current)
      if (commit) {
        for (const parent of commit.parents) {
          queue.push(parent)
        }
      }
    }
    return null
  }

  /**
   * Get ordered commit history from a starting hash.
   */
  getCommitHistory(startHash: string): CommitData[] {
    const result: CommitData[] = []
    const visited = new Set<string>()
    const stack = [startHash]
    while (stack.length > 0) {
      const current = stack.pop()!
      if (!current || visited.has(current)) continue
      visited.add(current)
      const commit = this.commits.get(current)
      if (commit) {
        result.push(commit)
        for (const parent of commit.parents) {
          stack.push(parent)
        }
      }
    }
    // Sort by timestamp descending
    result.sort((a, b) => b.timestamp - a.timestamp)
    return result
  }

  /**
   * Compute working directory status.
   */
  computeWorkdirStatus(): WorkdirStatus {
    const modified: string[] = []
    const untracked: string[] = []
    const deleted: string[] = []
    const staged: string[] = []
    const staged_modified: string[] = []
    const staged_deleted: string[] = []
    const conflicted: string[] = []

    const headHash = this.getHeadHash()
    const headCommit = headHash ? this.commits.get(headHash) : null
    const headTree = headCommit?.tree ?? new Map<string, string>()

    // Compare index vs HEAD tree (staged changes)
    for (const [name, content] of this.indexFiles) {
      if (!headTree.has(name)) {
        staged.push(name)
      } else if (headTree.get(name) !== content) {
        staged_modified.push(name)
      }
    }
    for (const name of headTree.keys()) {
      if (!this.indexFiles.has(name)) {
        if (!this.mergeConflicts.has(name)) {
          staged_deleted.push(name)
        }
      }
    }

    // Compare workdir vs index (unstaged changes)
    for (const [name, content] of this.files) {
      if (this.mergeConflicts.has(name)) {
        conflicted.push(name)
        continue
      }
      if (!this.indexFiles.has(name)) {
        if (!headTree.has(name)) {
          untracked.push(name)
        } else {
          untracked.push(name)
        }
      } else if (this.indexFiles.get(name) !== content) {
        modified.push(name)
      }
    }
    for (const name of this.indexFiles.keys()) {
      if (!this.files.has(name)) {
        deleted.push(name)
      }
    }

    return {
      modified: modified.sort(),
      untracked: untracked.sort(),
      deleted: deleted.sort(),
      staged: staged.sort(),
      staged_modified: staged_modified.sort(),
      staged_deleted: staged_deleted.sort(),
      conflicted: conflicted.sort(),
    }
  }

  /**
   * Compute the files changed by a commit vs its first parent (or vs empty for root).
   * Produces a simple line-based diff for each changed file.
   */
  computeCommitChanges(commit: CommitData): CommitChange[] {
    const parentHash = commit.parents[0]
    const parentTree = parentHash
      ? (this.commits.get(parentHash)?.tree ?? new Map<string, string>())
      : new Map<string, string>()
    const tree = commit.tree

    const changes: CommitChange[] = []
    const allNames = new Set<string>([...tree.keys(), ...parentTree.keys()])

    for (const name of allNames) {
      const newContent = tree.get(name)
      const oldContent = parentTree.get(name)

      if (newContent !== undefined && oldContent === undefined) {
        changes.push({ file: name, type: 'A', diff: this.lineDiff('', newContent) })
      } else if (newContent === undefined && oldContent !== undefined) {
        changes.push({ file: name, type: 'D', diff: this.lineDiff(oldContent, '') })
      } else if (newContent !== oldContent) {
        changes.push({ file: name, type: 'M', diff: this.lineDiff(oldContent ?? '', newContent ?? '') })
      }
    }

    changes.sort((a, b) => a.file.localeCompare(b.file))
    return changes
  }

  /** Very small line-based diff: lines only in old get '-', only in new get '+'. */
  lineDiff(oldContent: string, newContent: string): string[] {
    const oldLines = oldContent === '' ? [] : oldContent.split('\n')
    const newLines = newContent === '' ? [] : newContent.split('\n')
    const lines: string[] = []
    for (const l of oldLines) {
      if (!newLines.includes(l)) lines.push(`-${l}`)
    }
    for (const l of newLines) {
      if (!oldLines.includes(l)) lines.push(`+${l}`)
    }
    if (lines.length === 0 && (oldLines.length > 0 || newLines.length > 0)) {
      // Content identical at line level (e.g. reordering) — show nothing meaningful
      return []
    }
    return lines
  }

  /**
   * Export the complete repo state matching RepoState interface.
   */
  getState(): RepoState {
    // Build commits list from all reachable commits
    const allCommitHashes = new Set<string>()

    // Collect from all branches
    for (const hash of this.branches.values()) {
      for (const h of this.getAncestors(hash)) {
        allCommitHashes.add(h)
      }
    }
    // Also from remote branches
    for (const hash of this.remoteBranches.values()) {
      for (const h of this.getAncestors(hash)) {
        allCommitHashes.add(h)
      }
    }
    // Also from HEAD if detached
    if (this.head.hash) {
      for (const h of this.getAncestors(this.head.hash)) {
        allCommitHashes.add(h)
      }
    }

    const commits: CommitInfo[] = []
    for (const hash of allCommitHashes) {
      const c = this.commits.get(hash)
      if (c) {
        commits.push({
          hash: c.hash,
          message: c.message,
          author: c.author,
          timestamp: c.timestamp,
          parents: [...c.parents],
          changes: this.computeCommitChanges(c),
        })
      }
    }
    commits.sort((a, b) => b.timestamp - a.timestamp)

    const heads: Record<string, string> = {}
    for (const [name, hash] of this.branches) {
      heads[name] = hash
    }

    const remotes: Record<string, string> = {}
    for (const [name, hash] of this.remoteBranches) {
      remotes[name] = hash
    }

    const tagsObj: Record<string, string> = {}
    for (const [name, hash] of this.tags) {
      tagsObj[name] = hash
    }

    const refs: RefsInfo = { heads, remotes, tags: tagsObj }

    const head: HeadInfo = {
      type: this.head.type,
      name: this.head.name,
      hash: this.getHeadHash(),
    }

    const index = Array.from(this.indexFiles.keys()).sort()

    const workdir = this.computeWorkdirStatus()

    return {
      commits,
      refs,
      head,
      index,
      workdir,
      reflog: [...this.reflog],
    }
  }

  /**
   * Get file tree from a specific source.
   */
  serialize(): string {
    const mapToObj = (m: Map<string, string>) => Object.fromEntries(m)
    const serializeCommits = (m: Map<string, CommitData>) => {
      const obj: Record<string, any> = {}
      for (const [k, v] of m) {
        obj[k] = { ...v, tree: Object.fromEntries(v.tree) }
      }
      return obj
    }
    const serializeStash = (arr: StashEntry[]) =>
      arr.map((s) => ({
        ...s,
        files: Object.fromEntries(s.files),
        indexFiles: Object.fromEntries(s.indexFiles),
      }))

    return JSON.stringify({
      files: mapToObj(this.files),
      indexFiles: mapToObj(this.indexFiles),
      commits: serializeCommits(this.commits),
      branches: mapToObj(this.branches),
      remoteBranches: mapToObj(this.remoteBranches),
      tags: mapToObj(this.tags),
      head: this.head,
      reflog: this.reflog,
      stash: serializeStash(this.stash),
      initialized: this.initialized,
      remoteRepo: this.remoteRepo ? this.remoteRepo.serialize() : null,
      mergeHead: this.mergeHead,
      mergeConflicts: Object.fromEntries(
        Array.from(this.mergeConflicts.entries()).map(([k, v]) => [k, v])
      ),
    })
  }

  static deserialize(json: string): SimRepo {
    const objToMap = (o: Record<string, string>) => new Map(Object.entries(o ?? {}))
    const data = JSON.parse(json)
    const repo = new SimRepo()

    repo.files = objToMap(data.files)
    repo.indexFiles = objToMap(data.indexFiles)
    repo.branches = objToMap(data.branches)
    repo.remoteBranches = objToMap(data.remoteBranches)
    repo.tags = objToMap(data.tags)
    repo.head = data.head
    repo.reflog = data.reflog ?? []
    repo.initialized = data.initialized ?? false

    repo.commits = new Map()
    for (const [k, v] of Object.entries(data.commits ?? {})) {
      const c = v as any
      repo.commits.set(k, { ...c, tree: new Map(Object.entries(c.tree ?? {})) })
    }

    repo.stash = (data.stash ?? []).map((s: any) => ({
      ...s,
      files: new Map(Object.entries(s.files ?? {})),
      indexFiles: new Map(Object.entries(s.indexFiles ?? {})),
    }))

    repo.mergeHead = data.mergeHead ?? null
    repo.mergeConflicts = new Map(
      Object.entries(data.mergeConflicts ?? {}).map(([k, v]) => [k, v as { ours: string; theirs: string }])
    )

    if (data.remoteRepo) {
      repo.remoteRepo = SimRepo.deserialize(data.remoteRepo)
    }

    return repo
  }

  getFileTree(source: 'workdir' | 'index' | 'commit'): FileContent[] {
    const result: FileContent[] = []

    if (source === 'workdir') {
      for (const [name, content] of this.files) {
        result.push({ name, content })
      }
    } else if (source === 'index') {
      for (const [name, content] of this.indexFiles) {
        result.push({ name, content })
      }
    } else if (source === 'commit') {
      const headHash = this.getHeadHash()
      const commit = headHash ? this.commits.get(headHash) : null
      if (commit) {
        for (const [name, content] of commit.tree) {
          result.push({ name, content })
        }
      }
    }

    return result.sort((a, b) => a.name.localeCompare(b.name))
  }
}
