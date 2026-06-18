<script setup lang="ts">
import { computed } from 'vue'
import type { RepoState } from '../engine/types'

const props = defineProps<{
  state: RepoState
}>()

// ── Derived file lists ──

/** All files visible in the working directory (union of all workdir categories + index) */
const workdirFiles = computed(() => {
  const w = props.state.workdir
  const fileMap = new Map<string, 'untracked' | 'modified' | 'deleted' | 'clean' | 'conflicted'>()

  // Start with all tracked files (from index) as clean
  for (const f of props.state.index) {
    fileMap.set(f, 'clean')
  }
  // Layer on statuses
  for (const f of w.modified) {
    fileMap.set(f, 'modified')
  }
  for (const f of w.deleted) {
    fileMap.set(f, 'deleted')
  }
  for (const f of w.untracked) {
    fileMap.set(f, 'untracked')
  }
  for (const f of (w.conflicted ?? [])) {
    fileMap.set(f, 'conflicted')
  }

  return Array.from(fileMap.entries())
    .map(([name, status]) => ({ name, status }))
    .sort((a, b) => a.name.localeCompare(b.name))
})

/** Files in the staging area */
const stagingFiles = computed(() => {
  const w = props.state.workdir
  const fileMap = new Map<string, 'staged' | 'staged_modified' | 'staged_deleted'>()

  for (const f of w.staged) {
    fileMap.set(f, 'staged')
  }
  for (const f of w.staged_modified) {
    fileMap.set(f, 'staged_modified')
  }
  for (const f of w.staged_deleted) {
    fileMap.set(f, 'staged_deleted')
  }

  return Array.from(fileMap.entries())
    .map(([name, status]) => ({ name, status }))
    .sort((a, b) => a.name.localeCompare(b.name))
})

/** Files known to HEAD (last commit) = index files that are not newly staged */
const repoFiles = computed(() => {
  const newlyStaged = new Set(props.state.workdir.staged)
  return props.state.index
    .filter(f => !newlyStaged.has(f))
    .sort((a, b) => a.localeCompare(b))
})

// ── Summary stats ──

const workdirStats = computed(() => {
  const w = props.state.workdir
  return {
    total: workdirFiles.value.length,
    modified: w.modified.length,
    untracked: w.untracked.length,
    deleted: w.deleted.length,
    conflicted: (w.conflicted ?? []).length,
  }
})

const stagingCount = computed(() => stagingFiles.value.length)

const headLabel = computed(() => {
  const h = props.state.head
  return h.type === 'branch' ? h.name : h.hash.slice(0, 7)
})

const latestCommitMsg = computed(() => {
  if (props.state.commits.length === 0) return ''
  const msg = props.state.commits[0].message
  return msg.length > 40 ? msg.slice(0, 40) + '...' : msg
})

// ── Status helpers ──

function statusClass(status: string): string {
  return `file-status--${status}`
}

function statusIcon(status: string): string {
  switch (status) {
    case 'untracked': return '?'
    case 'modified': return 'M'
    case 'deleted': return 'D'
    case 'conflicted': return '!'
    case 'staged': return '+'
    case 'staged_modified': return 'M'
    case 'staged_deleted': return 'D'
    case 'clean': return ''
    default: return ''
  }
}
</script>

<template>
  <div class="three-stage-view">
    <!-- ── Arrows row ── -->
    <div class="arrows-row">
      <div class="arrow-spacer"></div>
      <div class="arrow-zone">
        <div class="arrow-forward">
          <span class="arrow-line"></span>
          <span class="arrow-head">&#9654;</span>
        </div>
        <span class="arrow-label forward-label">git add</span>
        <div class="arrow-backward">
          <span class="arrow-head-back">&#9664;</span>
          <span class="arrow-line"></span>
        </div>
        <span class="arrow-label backward-label">git restore</span>
      </div>
      <div class="arrow-zone">
        <div class="arrow-forward">
          <span class="arrow-line"></span>
          <span class="arrow-head">&#9654;</span>
        </div>
        <span class="arrow-label forward-label">git commit</span>
        <div class="arrow-backward">
          <span class="arrow-head-back">&#9664;</span>
          <span class="arrow-line"></span>
        </div>
        <span class="arrow-label backward-label">git reset</span>
      </div>
      <div class="arrow-spacer"></div>
    </div>

    <!-- ── Three columns ── -->
    <div class="columns">
      <!-- Working Directory -->
      <div class="column">
        <div class="column-header">
          <div class="column-title">Working Directory</div>
          <div class="column-subtitle">&#24037;&#20316;&#21306;</div>
          <div class="column-stats">
            <span class="stat-total">{{ workdirStats.total }} files</span>
            <span v-if="workdirStats.modified" class="stat-badge stat-modified">
              {{ workdirStats.modified }} modified
            </span>
            <span v-if="workdirStats.untracked" class="stat-badge stat-untracked">
              {{ workdirStats.untracked }} new
            </span>
            <span v-if="workdirStats.deleted" class="stat-badge stat-deleted">
              {{ workdirStats.deleted }} deleted
            </span>
          </div>
        </div>
        <div class="column-body">
          <!-- Empty state -->
          <div v-if="workdirFiles.length === 0" class="empty-state">
            <div class="empty-border">
              <span class="empty-icon">&#128193;</span>
              <span class="empty-text">No files in working directory</span>
            </div>
          </div>
          <TransitionGroup v-else name="file-list" tag="div" class="file-list">
            <div
              v-for="file in workdirFiles"
              :key="file.name"
              class="file-card"
              :class="statusClass(file.status)"
            >
              <span v-if="statusIcon(file.status)" class="file-icon">{{ statusIcon(file.status) }}</span>
              <span class="file-name" :class="{ 'file-deleted': file.status === 'deleted' }">
                {{ file.name }}
              </span>
            </div>
          </TransitionGroup>
        </div>
      </div>

      <!-- Staging Area -->
      <div class="column">
        <div class="column-header">
          <div class="column-title">Staging Area</div>
          <div class="column-subtitle">&#26242;&#23384;&#21306;</div>
          <div class="column-stats">
            <span class="stat-total">{{ stagingCount }} files staged</span>
          </div>
        </div>
        <div class="column-body">
          <div v-if="stagingFiles.length === 0" class="empty-state">
            <div class="empty-border">
              <span class="empty-icon">&#128230;</span>
              <span class="empty-text">No files staged</span>
              <span class="empty-hint">use git add to stage files</span>
            </div>
          </div>
          <TransitionGroup v-else name="file-list" tag="div" class="file-list">
            <div
              v-for="file in stagingFiles"
              :key="file.name"
              class="file-card"
              :class="statusClass(file.status)"
            >
              <span v-if="statusIcon(file.status)" class="file-icon">{{ statusIcon(file.status) }}</span>
              <span class="file-name" :class="{ 'file-deleted': file.status === 'staged_deleted' }">
                {{ file.name }}
              </span>
            </div>
          </TransitionGroup>
        </div>
      </div>

      <!-- Repository (HEAD) -->
      <div class="column">
        <div class="column-header">
          <div class="column-title">Repository</div>
          <div class="column-subtitle">HEAD</div>
          <div class="column-stats">
            <span class="stat-branch">&#9741; {{ headLabel }}</span>
            <span v-if="latestCommitMsg" class="stat-commit" :title="state.commits[0]?.message">
              {{ latestCommitMsg }}
            </span>
          </div>
        </div>
        <div class="column-body">
          <div v-if="repoFiles.length === 0" class="empty-state">
            <div class="empty-border">
              <span class="empty-icon">&#128451;</span>
              <span class="empty-text">No commits yet</span>
              <span class="empty-hint">use git commit to save changes</span>
            </div>
          </div>
          <TransitionGroup v-else name="file-list" tag="div" class="file-list">
            <div
              v-for="file in repoFiles"
              :key="file"
              class="file-card file-status--clean"
            >
              <span class="file-name">{{ file }}</span>
            </div>
          </TransitionGroup>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.three-stage-view {
  display: flex;
  flex-direction: column;
  height: 100%;
  gap: 0;
  font-family: 'Segoe UI', 'SF Pro Display', -apple-system, BlinkMacSystemFont, sans-serif;
}

/* ── Arrows Row ── */
.arrows-row {
  display: flex;
  align-items: center;
  padding: 8px 0 4px;
  flex-shrink: 0;
}

.arrow-spacer {
  flex: 1;
}

.arrow-zone {
  flex: 0 0 auto;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  width: 120px;
}

.arrow-forward,
.arrow-backward {
  display: flex;
  align-items: center;
  gap: 0;
}

.arrow-line {
  display: inline-block;
  width: 50px;
  height: 2px;
  background: var(--accent-light);
  opacity: 0.5;
}

.arrow-head {
  color: var(--accent-light);
  font-size: 10px;
  opacity: 0.7;
}

.arrow-head-back {
  color: var(--text-muted);
  font-size: 10px;
  opacity: 0.7;
}

.arrow-backward .arrow-line {
  background: var(--text-muted);
  opacity: 0.35;
  width: 50px;
}

.arrow-label {
  font-size: 10px;
  letter-spacing: 0.3px;
  font-weight: 600;
  font-family: 'Cascadia Code', 'Fira Code', 'JetBrains Mono', monospace;
}

.forward-label {
  color: var(--accent-light);
}

.backward-label {
  color: var(--text-muted);
  font-size: 9px;
  font-weight: 400;
}

/* ── Columns ── */
.columns {
  display: flex;
  gap: 10px;
  flex: 1;
  min-height: 0;
}

.column {
  flex: 1;
  display: flex;
  flex-direction: column;
  background: rgba(15, 52, 96, 0.3);
  border: 1px solid var(--border);
  border-radius: 8px;
  overflow: hidden;
  min-width: 0;
}

/* ── Column Header ── */
.column-header {
  padding: 10px 12px 8px;
  border-bottom: 1px solid var(--border);
  flex-shrink: 0;
}

.column-title {
  font-size: 12px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.8px;
  color: var(--accent-light);
}

.column-subtitle {
  font-size: 10px;
  color: var(--text-muted);
  margin-top: 1px;
}

.column-stats {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 6px;
}

.stat-total {
  font-size: 11px;
  color: var(--text-secondary);
}

.stat-badge {
  font-size: 10px;
  padding: 1px 6px;
  border-radius: 3px;
  font-weight: 500;
}

.stat-modified {
  color: #fdcb6e;
  background: rgba(253, 203, 110, 0.12);
}

.stat-untracked {
  color: var(--text-secondary);
  background: rgba(136, 153, 170, 0.12);
}

.stat-deleted {
  color: #ff7675;
  background: rgba(255, 118, 117, 0.12);
}

.stat-branch {
  font-size: 11px;
  color: var(--success);
  font-family: 'Cascadia Code', 'Fira Code', 'JetBrains Mono', monospace;
  font-weight: 600;
}

.stat-commit {
  font-size: 10px;
  color: var(--text-muted);
  font-style: italic;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 100%;
}

/* ── Column Body ── */
.column-body {
  flex: 1;
  overflow-y: auto;
  padding: 8px;
  min-height: 0;
}

/* ── File List ── */
.file-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  position: relative;
}

/* ── File Card ── */
.file-card {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 5px 8px;
  border-radius: 4px;
  background: rgba(26, 26, 46, 0.6);
  border-left: 3px solid transparent;
  transition: background 0.15s ease, transform 0.15s ease;
}

.file-card:hover {
  background: rgba(26, 26, 46, 0.9);
}

.file-icon {
  flex-shrink: 0;
  width: 16px;
  height: 16px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 10px;
  font-weight: 700;
  font-family: 'Cascadia Code', 'Fira Code', 'JetBrains Mono', monospace;
  border-radius: 3px;
}

.file-name {
  font-size: 12px;
  font-family: 'Cascadia Code', 'Fira Code', 'JetBrains Mono', monospace;
  color: var(--text-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.file-deleted {
  text-decoration: line-through;
  opacity: 0.7;
}

/* ── Status Colors ── */

/* Untracked: gray + ? icon */
.file-status--untracked {
  border-left-color: var(--text-muted);
}
.file-status--untracked .file-icon {
  color: var(--text-muted);
  background: rgba(85, 102, 119, 0.2);
}
.file-status--untracked .file-name {
  color: var(--text-muted);
}

/* Modified (unstaged): yellow */
.file-status--modified {
  border-left-color: #fdcb6e;
}
.file-status--modified .file-icon {
  color: #fdcb6e;
  background: rgba(253, 203, 110, 0.15);
}
.file-status--modified .file-name {
  color: #fdcb6e;
}

/* Staged new file: purple */
.file-status--staged {
  border-left-color: #6c5ce7;
}
.file-status--staged .file-icon {
  color: #6c5ce7;
  background: rgba(108, 92, 231, 0.15);
}
.file-status--staged .file-name {
  color: var(--accent-light);
}

/* Staged modified: blue */
.file-status--staged_modified {
  border-left-color: #a29bfe;
}
.file-status--staged_modified .file-icon {
  color: #a29bfe;
  background: rgba(162, 155, 254, 0.15);
}
.file-status--staged_modified .file-name {
  color: #a29bfe;
}

/* Deleted / staged_deleted: red + strikethrough */
.file-status--conflicted {
  border-left-color: #e17055;
  background: rgba(225, 112, 85, 0.08);
}
.file-status--conflicted .file-icon {
  color: #e17055;
  background: rgba(225, 112, 85, 0.2);
  font-weight: 700;
}
.file-status--conflicted .file-name {
  color: #e17055;
  font-weight: 600;
}

.file-status--deleted {
  border-left-color: #ff7675;
}
.file-status--deleted .file-icon {
  color: #ff7675;
  background: rgba(255, 118, 117, 0.15);
}
.file-status--deleted .file-name {
  color: #ff7675;
}

.file-status--staged_deleted {
  border-left-color: #ff7675;
}
.file-status--staged_deleted .file-icon {
  color: #ff7675;
  background: rgba(255, 118, 117, 0.15);
}
.file-status--staged_deleted .file-name {
  color: #ff7675;
}

/* Clean / committed: green */
.file-status--clean {
  border-left-color: #00cec9;
}
.file-status--clean .file-name {
  color: #00cec9;
}

/* ── Empty State ── */
.empty-state {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
  min-height: 60px;
}

.empty-border {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 16px 20px;
  border: 2px dashed var(--border);
  border-radius: 8px;
  width: 100%;
}

.empty-icon {
  font-size: 24px;
  opacity: 0.5;
}

.empty-text {
  font-size: 12px;
  color: var(--text-muted);
  text-align: center;
}

.empty-hint {
  font-size: 10px;
  color: var(--text-muted);
  opacity: 0.6;
  font-family: 'Cascadia Code', 'Fira Code', 'JetBrains Mono', monospace;
}

/* ── TransitionGroup Animations ── */
.file-list-enter-active {
  transition: all 0.3s ease-out;
}

.file-list-leave-active {
  transition: all 0.25s ease-in;
}

.file-list-enter-from {
  opacity: 0;
  transform: translateX(-16px);
}

.file-list-leave-to {
  opacity: 0;
  transform: translateX(16px);
}

.file-list-move {
  transition: transform 0.3s ease;
}
</style>
