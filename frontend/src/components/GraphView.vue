<script setup lang="ts">
import { computed, ref } from 'vue'
import type { RepoState, CommitInfo } from '../engine/types'

const props = defineProps<{
  state: RepoState
}>()

/* ── Constants ── */
const NODE_RADIUS = 14
const Y_SPACING = 60
const X_SPACING = 80
const PADDING_TOP = 40
const PADDING_LEFT = 50
const PADDING_RIGHT = 180
const PADDING_BOTTOM = 40
const LANE_COLORS = ['#6c5ce7', '#00cec9', '#fdcb6e', '#ff7675', '#55efc4', '#fd79a8']

/* ── Tooltip state ── */
const tooltip = ref<{ visible: boolean; x: number; y: number; commit: CommitInfo | null }>({
  visible: false, x: 0, y: 0, commit: null
})

/* ── Branch ancestry cache ── */
function buildAncestry(commits: CommitInfo[]): Map<string, Set<string>> {
  // For each commit, find which commits are reachable from it (inclusive).
  // We process in topological order (oldest first) and propagate upward.
  const hashToCommit = new Map<string, CommitInfo>()
  for (const c of commits) hashToCommit.set(c.hash, c)

  // reachable[hash] = set of all commit hashes reachable from hash (inclusive)
  const reachable = new Map<string, Set<string>>()

  // Process oldest first so children are computed before parents
  const sorted = [...commits].sort((a, b) => a.timestamp - b.timestamp)
  for (const c of sorted) {
    const s = new Set<string>([c.hash])
    for (const ph of c.parents) {
      const ps = reachable.get(ph)
      if (ps) for (const h of ps) s.add(h)
    }
    reachable.set(c.hash, s)
  }
  return reachable
}

function canReach(reachable: Map<string, Set<string>>, from: string, target: string): boolean {
  const s = reachable.get(from)
  return s ? s.has(target) : false
}

/* ── Computed layout ── */
const layout = computed(() => {
  const commits = props.state.commits
  if (!commits || commits.length === 0) return null

  const heads = props.state.refs.heads
  const headInfo = props.state.head

  // 1. Sort commits by timestamp descending (newest first)
  const sorted = [...commits].sort((a, b) => b.timestamp - a.timestamp)

  // 2. Determine branch ordering: current HEAD branch first, then 'main'/'master', then others alphabetically
  const branchNames = Object.keys(heads)
  const orderedBranches: string[] = []

  // HEAD branch first
  if (headInfo.type === 'branch' && branchNames.includes(headInfo.name)) {
    // If HEAD is main/master, put it first; otherwise put main/master first then HEAD branch
    const mainName = branchNames.find(b => b === 'main' || b === 'master')
    if (mainName && mainName !== headInfo.name) {
      orderedBranches.push(mainName)
    }
    if (!orderedBranches.includes(headInfo.name)) {
      orderedBranches.push(headInfo.name)
    }
  } else {
    const mainName = branchNames.find(b => b === 'main' || b === 'master')
    if (mainName) orderedBranches.push(mainName)
  }

  // Add remaining branches alphabetically
  for (const b of [...branchNames].sort()) {
    if (!orderedBranches.includes(b)) orderedBranches.push(b)
  }

  // Build branch -> lane index mapping
  const branchLane = new Map<string, number>()
  orderedBranches.forEach((b, i) => branchLane.set(b, i))

  // 3. Build ancestry map
  const reachable = buildAncestry(commits)

  // 4. Assign each commit to a lane based on which branch can reach it
  //    The first matching branch (in orderedBranches order) determines the lane.
  const commitLane = new Map<string, number>()
  const branchHeadHashes = new Map<string, string>()
  for (const [name, hash] of Object.entries(heads)) {
    branchHeadHashes.set(name, hash)
  }

  for (const c of sorted) {
    let assignedLane = 0
    for (const branch of orderedBranches) {
      const branchTip = branchHeadHashes.get(branch)
      if (branchTip && canReach(reachable, branchTip, c.hash)) {
        assignedLane = branchLane.get(branch) ?? 0
        break
      }
    }
    commitLane.set(c.hash, assignedLane)
  }

  // 5. Build node positions
  const totalLanes = Math.max(orderedBranches.length, 1)
  const nodes = sorted.map((c, i) => {
    const lane = commitLane.get(c.hash) ?? 0
    return {
      commit: c,
      x: PADDING_LEFT + lane * X_SPACING,
      y: PADDING_TOP + i * Y_SPACING,
      lane,
      color: LANE_COLORS[lane % LANE_COLORS.length]
    }
  })

  const nodeMap = new Map<string, (typeof nodes)[0]>()
  for (const n of nodes) nodeMap.set(n.commit.hash, n)

  // 6. Build edges (child -> parent lines)
  const edges: Array<{
    from: { x: number; y: number }
    to: { x: number; y: number }
    color: string
    isMerge: boolean
  }> = []

  for (const node of nodes) {
    for (let pi = 0; pi < node.commit.parents.length; pi++) {
      const parentNode = nodeMap.get(node.commit.parents[pi])
      if (!parentNode) continue
      const isMerge = pi > 0
      edges.push({
        from: { x: node.x, y: node.y },
        to: { x: parentNode.x, y: parentNode.y },
        color: isMerge ? parentNode.color : node.color,
        isMerge
      })
    }
  }

  // 7. Collect labels: branch labels, HEAD indicator, remote branches, tags
  const labels: Array<{
    text: string
    x: number
    y: number
    type: 'branch' | 'head' | 'remote' | 'tag' | 'detached'
    color: string
  }> = []

  // Branch labels
  for (const [name, hash] of Object.entries(heads)) {
    const node = nodeMap.get(hash)
    if (!node) continue
    const isHead = headInfo.type === 'branch' && headInfo.name === name
    labels.push({
      text: name,
      x: node.x + NODE_RADIUS + 10,
      y: node.y,
      type: isHead ? 'head' : 'branch',
      color: node.color
    })
  }

  // Detached HEAD
  if (headInfo.type === 'detached') {
    const node = nodeMap.get(headInfo.hash)
    if (node) {
      labels.push({
        text: 'HEAD (detached)',
        x: node.x + NODE_RADIUS + 10,
        y: node.y,
        type: 'detached',
        color: '#6c5ce7'
      })
    }
  }

  // Remote branches
  for (const [name, hash] of Object.entries(props.state.refs.remotes)) {
    const node = nodeMap.get(hash)
    if (!node) continue
    // Offset Y to avoid overlap with local branch labels
    const existingAtSameNode = labels.filter(l => l.x === node.x + NODE_RADIUS + 10 && Math.abs(l.y - node.y) < 20)
    const offsetY = existingAtSameNode.length * 18
    labels.push({
      text: name,
      x: node.x + NODE_RADIUS + 10,
      y: node.y + offsetY,
      type: 'remote',
      color: node.color
    })
  }

  // Tags
  for (const [name, hash] of Object.entries(props.state.refs.tags)) {
    const node = nodeMap.get(hash)
    if (!node) continue
    const existingAtSameNode = labels.filter(l => l.x === node.x + NODE_RADIUS + 10 && Math.abs(l.y - node.y) < 20)
    const offsetY = existingAtSameNode.length * 18
    labels.push({
      text: name,
      x: node.x + NODE_RADIUS + 10,
      y: node.y + offsetY,
      type: 'tag',
      color: '#fdcb6e'
    })
  }

  // 8. SVG dimensions
  const svgWidth = PADDING_LEFT + totalLanes * X_SPACING + PADDING_RIGHT
  const svgHeight = PADDING_TOP + sorted.length * Y_SPACING + PADDING_BOTTOM

  return { nodes, edges, labels, svgWidth, svgHeight, orderedBranches }
})

/* ── Edge path generation ── */
function edgePath(from: { x: number; y: number }, to: { x: number; y: number }): string {
  if (from.x === to.x) {
    // Straight vertical line
    return `M ${from.x} ${from.y + NODE_RADIUS} L ${to.x} ${to.y - NODE_RADIUS}`
  }
  // Curved path for cross-lane connections
  const midY = (from.y + to.y) / 2
  return `M ${from.x} ${from.y + NODE_RADIUS} C ${from.x} ${midY}, ${to.x} ${midY}, ${to.x} ${to.y - NODE_RADIUS}`
}

/* ── Tooltip handlers ── */
function showTooltip(event: MouseEvent, commit: CommitInfo) {
  const container = (event.currentTarget as SVGElement).closest('.graph-view-container')
  if (!container) return
  const rect = container.getBoundingClientRect()
  tooltip.value = {
    visible: true,
    x: event.clientX - rect.left + 15,
    y: event.clientY - rect.top - 10,
    commit
  }
}

function hideTooltip() {
  tooltip.value = { visible: false, x: 0, y: 0, commit: null }
}

/* ── Detail panel ── */
const selectedCommit = ref<CommitInfo | null>(null)

function selectCommit(commit: CommitInfo) {
  selectedCommit.value = commit
  hideTooltip()
}

function closeDetail() {
  selectedCommit.value = null
}

function changeTypeLabel(type: string): string {
  switch (type) {
    case 'A': return '新增'
    case 'M': return '修改'
    case 'D': return '删除'
    default: return type
  }
}

/* ── Helpers ── */
function shortHash(hash: string): string {
  return hash.substring(0, 7)
}

function commitDate(timestamp: number): string {
  // Sandbox uses ms (Date.now()), backend uses seconds (%at). Normalize.
  const ms = timestamp < 1e12 ? timestamp * 1000 : timestamp
  const d = new Date(ms)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function isHeadCommit(hash: string): boolean {
  return props.state.head.hash === hash
}
</script>

<template>
  <div class="graph-view-container">
    <!-- Empty state -->
    <div v-if="!layout" class="empty-state">
      <svg width="80" height="80" viewBox="0 0 80 80" class="empty-icon">
        <circle cx="40" cy="25" r="8" fill="none" stroke="var(--text-muted)" stroke-width="2" />
        <circle cx="40" cy="55" r="8" fill="none" stroke="var(--text-muted)" stroke-width="2" />
        <line x1="40" y1="33" x2="40" y2="47" stroke="var(--text-muted)" stroke-width="2" />
      </svg>
      <p class="empty-title">No commits yet</p>
      <p class="empty-hint">Run <code>git commit</code> to create your first commit and see the graph here.</p>
    </div>

    <!-- Graph -->
    <div v-else class="graph-scroll-area">
      <svg
        :width="layout.svgWidth"
        :height="layout.svgHeight"
        :viewBox="`0 0 ${layout.svgWidth} ${layout.svgHeight}`"
        class="graph-svg"
      >
        <defs>
          <!-- Glow filter for HEAD -->
          <filter id="glow-head" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="4" result="blur" />
            <feFlood flood-color="#6c5ce7" flood-opacity="0.6" result="color" />
            <feComposite in="color" in2="blur" operator="in" result="shadow" />
            <feMerge>
              <feMergeNode in="shadow" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        <!-- Edges -->
        <g class="edges">
          <path
            v-for="(edge, i) in layout.edges"
            :key="'edge-' + i"
            :d="edgePath(edge.from, edge.to)"
            :stroke="edge.color"
            :stroke-width="edge.isMerge ? 2 : 2.5"
            :stroke-dasharray="edge.isMerge ? '6,4' : 'none'"
            fill="none"
            stroke-linecap="round"
            class="edge-line"
          />
        </g>

        <!-- Nodes -->
        <g class="nodes">
          <g
            v-for="node in layout.nodes"
            :key="'node-' + node.commit.hash"
            class="commit-node"
            :class="{ 'is-head': isHeadCommit(node.commit.hash) }"
            @mouseenter="showTooltip($event, node.commit)"
            @mousemove="showTooltip($event, node.commit)"
            @mouseleave="hideTooltip"
            @click="selectCommit(node.commit)"
          >
            <!-- Glow ring for HEAD commit -->
            <circle
              v-if="isHeadCommit(node.commit.hash)"
              :cx="node.x"
              :cy="node.y"
              :r="NODE_RADIUS + 4"
              fill="none"
              stroke="#6c5ce7"
              stroke-width="2"
              opacity="0.5"
              class="head-glow-ring"
            />
            <!-- Node circle -->
            <circle
              :cx="node.x"
              :cy="node.y"
              :r="NODE_RADIUS"
              :fill="node.color"
              :stroke="isHeadCommit(node.commit.hash) ? '#a29bfe' : '#1a1a2e'"
              :stroke-width="isHeadCommit(node.commit.hash) ? 3 : 2"
              :filter="isHeadCommit(node.commit.hash) ? 'url(#glow-head)' : undefined"
              class="node-circle"
            />
            <!-- Short hash text inside node -->
            <text
              :x="node.x"
              :y="node.y + 1"
              text-anchor="middle"
              dominant-baseline="middle"
              class="node-hash-text"
            >{{ shortHash(node.commit.hash).slice(0, 4) }}</text>
          </g>
        </g>

        <!-- Labels -->
        <g class="labels">
          <g
            v-for="(label, i) in layout.labels"
            :key="'label-' + i"
            class="branch-label"
            :class="'label-' + label.type"
          >
            <!-- Label background -->
            <rect
              :x="label.x - 4"
              :y="label.y - 10"
              :width="label.text.length * 8 + 16"
              :height="20"
              rx="4"
              :fill="label.type === 'head' || label.type === 'detached' ? 'rgba(108, 92, 231, 0.2)' : 'rgba(42, 42, 74, 0.8)'"
              :stroke="label.type === 'remote' ? label.color : (label.type === 'head' || label.type === 'detached' ? '#6c5ce7' : label.color)"
              :stroke-width="1"
              :stroke-dasharray="label.type === 'remote' ? '4,3' : 'none'"
              class="label-bg"
            />
            <!-- Tag icon -->
            <text
              v-if="label.type === 'tag'"
              :x="label.x + 2"
              :y="label.y + 1"
              dominant-baseline="middle"
              class="tag-icon"
            >&#x1F3F7;</text>
            <!-- Label text -->
            <text
              :x="label.type === 'tag' ? label.x + 18 : label.x + 4"
              :y="label.y + 1"
              dominant-baseline="middle"
              :fill="label.type === 'head' || label.type === 'detached' ? '#a29bfe' : (label.type === 'remote' ? '#8899aa' : '#e0e0e0')"
              :font-weight="label.type === 'head' || label.type === 'detached' ? 'bold' : 'normal'"
              class="label-text"
            >{{ label.text }}</text>
            <!-- HEAD arrow indicator -->
            <text
              v-if="label.type === 'head'"
              :x="label.x - 16"
              :y="label.y + 1"
              dominant-baseline="middle"
              fill="#a29bfe"
              font-size="11"
              font-weight="bold"
              class="head-arrow"
            >&#9654;</text>
            <!-- Detached HEAD marker -->
            <text
              v-if="label.type === 'detached'"
              :x="label.x - 16"
              :y="label.y + 1"
              dominant-baseline="middle"
              fill="#ff7675"
              font-size="12"
              font-weight="bold"
              class="detached-marker"
            >!</text>
          </g>
        </g>
      </svg>

      <!-- Tooltip -->
      <Transition name="tooltip-fade">
        <div
          v-if="tooltip.visible && tooltip.commit"
          class="graph-tooltip"
          :style="{ left: tooltip.x + 'px', top: tooltip.y + 'px' }"
        >
          <div class="tooltip-hash">{{ tooltip.commit.hash }}</div>
          <div class="tooltip-message">{{ tooltip.commit.message }}</div>
          <div class="tooltip-author">{{ tooltip.commit.author }}</div>
          <div class="tooltip-time">{{ new Date(tooltip.commit.timestamp * 1000).toLocaleString() }}</div>
        </div>
      </Transition>

      <!-- Commit detail panel -->
      <Transition name="detail-slide">
        <div v-if="selectedCommit" class="commit-detail" @click.stop>
          <div class="detail-header">
            <div class="detail-title">
              <span class="detail-hash">{{ shortHash(selectedCommit.hash) }}</span>
              <span v-if="isHeadCommit(selectedCommit.hash)" class="detail-head-badge">HEAD</span>
            </div>
            <button class="detail-close" @click="closeDetail">&times;</button>
          </div>
          <div class="detail-message">{{ selectedCommit.message }}</div>
          <div class="detail-meta">
            <span>{{ selectedCommit.author }}</span>
            <span>{{ commitDate(selectedCommit.timestamp) }}</span>
          </div>
          <div v-if="selectedCommit.parents.length > 0" class="detail-parents">
            父提交：
            <span v-for="p in selectedCommit.parents" :key="p" class="detail-parent-hash">{{ shortHash(p) }}</span>
          </div>

          <div class="detail-divider"></div>

          <!-- Changed files -->
          <template v-if="selectedCommit.changes && selectedCommit.changes.length > 0">
            <div class="detail-section-title">
              改动文件 ({{ selectedCommit.changes.length }})
            </div>
            <div class="detail-files">
              <div
                v-for="change in selectedCommit.changes"
                :key="change.file"
                class="detail-file"
              >
                <div class="detail-file-head">
                  <span class="detail-file-badge" :class="'badge-' + change.type">{{ change.type }}</span>
                  <span class="detail-file-name">{{ change.file }}</span>
                  <span class="detail-file-type">{{ changeTypeLabel(change.type) }}</span>
                </div>
                <div v-if="change.diff.length > 0" class="detail-diff">
                  <div
                    v-for="(line, li) in change.diff"
                    :key="li"
                    class="diff-line"
                    :class="line.startsWith('+') ? 'diff-add' : (line.startsWith('-') ? 'diff-del' : '')"
                  >{{ line }}</div>
                </div>
                <div v-else class="detail-diff-empty">（无文本差异）</div>
              </div>
            </div>
          </template>
          <div v-else-if="selectedCommit.changes" class="detail-no-changes">
            此提交没有文件改动
          </div>
          <div v-else class="detail-no-changes">
            该模式下暂无 diff 详情
          </div>
        </div>
      </Transition>
    </div>
  </div>
</template>

<style scoped>
.graph-view-container {
  position: relative;
  width: 100%;
  height: 100%;
  background: var(--bg-primary, #1a1a2e);
  border-radius: 8px;
  overflow: hidden;
}

/* ── Empty state ── */
.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 100%;
  min-height: 200px;
  padding: 40px 20px;
  text-align: center;
}

.empty-icon {
  margin-bottom: 16px;
  opacity: 0.6;
}

.empty-title {
  color: var(--text-secondary, #8899aa);
  font-size: 16px;
  font-weight: 600;
  margin: 0 0 8px 0;
}

.empty-hint {
  color: var(--text-muted, #556677);
  font-size: 13px;
  margin: 0;
  line-height: 1.5;
}

.empty-hint code {
  background: rgba(108, 92, 231, 0.15);
  color: var(--accent-light, #a29bfe);
  padding: 2px 6px;
  border-radius: 4px;
  font-family: 'JetBrains Mono', 'Fira Code', monospace;
  font-size: 12px;
}

/* ── Scrollable graph area ── */
.graph-scroll-area {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: auto;
}

.graph-scroll-area::-webkit-scrollbar {
  width: 6px;
  height: 6px;
}

.graph-scroll-area::-webkit-scrollbar-track {
  background: transparent;
}

.graph-scroll-area::-webkit-scrollbar-thumb {
  background: var(--border, #2a2a4a);
  border-radius: 3px;
}

.graph-scroll-area::-webkit-scrollbar-thumb:hover {
  background: var(--text-muted, #556677);
}

/* ── SVG ── */
.graph-svg {
  display: block;
  min-width: 100%;
}

/* ── Edges ── */
.edge-line {
  transition: stroke-opacity 0.3s ease;
}

/* ── Nodes ── */
.commit-node {
  cursor: pointer;
}

.node-circle {
  transition: r 0.2s ease, stroke-width 0.2s ease;
}

.commit-node:hover .node-circle {
  r: 16;
  stroke-width: 3;
}

.node-hash-text {
  fill: #1a1a2e;
  font-size: 8px;
  font-family: 'JetBrains Mono', 'Fira Code', monospace;
  font-weight: 700;
  pointer-events: none;
  user-select: none;
}

/* ── HEAD glow animation ── */
.head-glow-ring {
  animation: pulse-glow 2s ease-in-out infinite;
}

@keyframes pulse-glow {
  0%, 100% { opacity: 0.3; r: 18; }
  50% { opacity: 0.7; r: 22; }
}

/* ── Node appear animation ── */
.commit-node {
  animation: node-appear 0.4s ease-out both;
}

@keyframes node-appear {
  from {
    opacity: 0;
    transform: scale(0.5);
  }
  to {
    opacity: 1;
    transform: scale(1);
  }
}

/* ── Labels ── */
.label-bg {
  transition: all 0.3s ease;
}

.label-text {
  font-size: 12px;
  font-family: 'JetBrains Mono', 'Fira Code', monospace;
  pointer-events: none;
  user-select: none;
}

.tag-icon {
  font-size: 10px;
  pointer-events: none;
}

.head-arrow {
  animation: arrow-pulse 1.5s ease-in-out infinite;
}

@keyframes arrow-pulse {
  0%, 100% { opacity: 0.7; }
  50% { opacity: 1; }
}

.branch-label {
  transition: transform 0.3s ease;
}

/* ── Tooltip ── */
.graph-tooltip {
  position: absolute;
  z-index: 100;
  background: var(--bg-card-body, #1a1a3e);
  border: 1px solid var(--border, #2a2a4a);
  border-radius: 8px;
  padding: 10px 14px;
  pointer-events: none;
  min-width: 200px;
  max-width: 320px;
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.4);
}

.tooltip-hash {
  color: var(--accent-light, #a29bfe);
  font-family: 'JetBrains Mono', 'Fira Code', monospace;
  font-size: 11px;
  margin-bottom: 4px;
  word-break: break-all;
}

.tooltip-message {
  color: var(--text-primary, #e0e0e0);
  font-size: 13px;
  font-weight: 500;
  margin-bottom: 6px;
  line-height: 1.4;
}

.tooltip-author {
  color: var(--text-secondary, #8899aa);
  font-size: 11px;
  margin-bottom: 2px;
}

.tooltip-time {
  color: var(--text-muted, #556677);
  font-size: 11px;
}

/* ── Tooltip transition ── */
.tooltip-fade-enter-active {
  transition: opacity 0.15s ease;
}

.tooltip-fade-leave-active {
  transition: opacity 0.1s ease;
}

.tooltip-fade-enter-from,
.tooltip-fade-leave-to {
  opacity: 0;
}

/* ── Commit detail panel ── */
.commit-detail {
  position: absolute;
  top: 0;
  right: 0;
  width: 340px;
  max-width: 90%;
  height: 100%;
  background: var(--bg-secondary, #16213e);
  border-left: 1px solid var(--border, #2a2a4a);
  box-shadow: -8px 0 24px rgba(0, 0, 0, 0.4);
  padding: 16px;
  overflow-y: auto;
  z-index: 20;
}

.detail-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
}

.detail-title {
  display: flex;
  align-items: center;
  gap: 8px;
}

.detail-hash {
  font-family: 'JetBrains Mono', 'Fira Code', monospace;
  font-size: 15px;
  font-weight: 700;
  color: var(--accent-light, #a29bfe);
}

.detail-head-badge {
  font-size: 10px;
  font-weight: 700;
  color: #fff;
  background: var(--accent, #6c5ce7);
  padding: 2px 6px;
  border-radius: 4px;
}

.detail-close {
  background: transparent;
  border: none;
  color: var(--text-secondary, #8899aa);
  font-size: 22px;
  line-height: 1;
  cursor: pointer;
  padding: 0 4px;
}

.detail-close:hover {
  color: var(--text-primary, #e0e0e0);
}

.detail-message {
  font-size: 14px;
  font-weight: 600;
  color: var(--text-primary, #e0e0e0);
  margin-bottom: 8px;
  line-height: 1.4;
}

.detail-meta {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 11px;
  color: var(--text-muted, #556677);
  margin-bottom: 8px;
}

.detail-parents {
  font-size: 11px;
  color: var(--text-secondary, #8899aa);
}

.detail-parent-hash {
  font-family: 'JetBrains Mono', monospace;
  color: var(--accent-light, #a29bfe);
  margin-left: 4px;
}

.detail-divider {
  height: 1px;
  background: var(--border, #2a2a4a);
  margin: 12px 0;
}

.detail-section-title {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-secondary, #8899aa);
  text-transform: uppercase;
  letter-spacing: 0.5px;
  margin-bottom: 8px;
}

.detail-files {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.detail-file {
  background: var(--bg-primary, #1a1a2e);
  border: 1px solid var(--border, #2a2a4a);
  border-radius: 6px;
  overflow: hidden;
}

.detail-file-head {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 10px;
}

.detail-file-badge {
  font-size: 10px;
  font-weight: 700;
  width: 18px;
  height: 18px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 4px;
}

.badge-A { color: #55efc4; background: rgba(85, 239, 196, 0.15); }
.badge-M { color: #fdcb6e; background: rgba(253, 203, 110, 0.15); }
.badge-D { color: #ff7675; background: rgba(255, 118, 117, 0.15); }

.detail-file-name {
  font-family: 'JetBrains Mono', monospace;
  font-size: 12px;
  color: var(--text-primary, #e0e0e0);
  flex: 1;
  word-break: break-all;
}

.detail-file-type {
  font-size: 10px;
  color: var(--text-muted, #556677);
}

.detail-diff {
  border-top: 1px solid var(--border, #2a2a4a);
  font-family: 'JetBrains Mono', 'Fira Code', monospace;
  font-size: 11px;
  line-height: 1.5;
  max-height: 160px;
  overflow-y: auto;
}

.diff-line {
  padding: 0 10px;
  white-space: pre-wrap;
  word-break: break-all;
}

.diff-add {
  color: #55efc4;
  background: rgba(85, 239, 196, 0.08);
}

.diff-del {
  color: #ff7675;
  background: rgba(255, 118, 117, 0.08);
}

.detail-diff-empty,
.detail-no-changes {
  font-size: 11px;
  color: var(--text-muted, #556677);
  padding: 6px 10px;
  font-style: italic;
}

/* ── Detail panel transition ── */
.detail-slide-enter-active,
.detail-slide-leave-active {
  transition: transform 0.2s ease, opacity 0.2s ease;
}

.detail-slide-enter-from,
.detail-slide-leave-to {
  transform: translateX(20px);
  opacity: 0;
}
</style>
