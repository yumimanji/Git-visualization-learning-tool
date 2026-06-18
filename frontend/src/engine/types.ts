export interface CommitChange {
  file: string
  type: 'A' | 'M' | 'D'   // Added / Modified / Deleted
  diff: string[]          // unified-ish diff lines (with +/- prefixes)
}

export interface CommitInfo {
  hash: string
  message: string
  author: string
  timestamp: number
  parents: string[]
  changes?: CommitChange[]   // changed files vs first parent (sandbox mode only)
}

export interface RefsInfo {
  heads: Record<string, string>    // branch_name -> commit_hash
  remotes: Record<string, string>  // "origin/main" -> commit_hash
  tags: Record<string, string>
}

export interface HeadInfo {
  type: 'branch' | 'detached'
  name: string    // branch name or commit hash
  hash: string
}

export interface WorkdirStatus {
  modified: string[]
  untracked: string[]
  deleted: string[]
  staged: string[]
  staged_modified: string[]
  staged_deleted: string[]
  conflicted: string[]
}

export interface ReflogEntry {
  hash: string
  action: string
  message: string
}

export interface RepoState {
  commits: CommitInfo[]
  refs: RefsInfo
  head: HeadInfo
  index: string[]       // all tracked file names in staging area
  workdir: WorkdirStatus
  reflog: ReflogEntry[]
}

export interface CommandResult {
  stdout: string
  stderr: string
  returncode: number
}

export interface FileContent {
  name: string
  content: string
  isNew?: boolean
}
