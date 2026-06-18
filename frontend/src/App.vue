<script setup lang="ts">
import { ref, onMounted, computed } from 'vue'
import { useMainStore } from './stores/mainStore'
import GraphView from './components/GraphView.vue'
import ThreeStageView from './components/ThreeStageView.vue'
import Terminal from './components/Terminal.vue'
import LessonPanel from './components/LessonPanel.vue'
import type { FileOp } from './stores/mainStore'
import { allLessons } from './lessons'

const store = useMainStore()
const terminalRef = ref<InstanceType<typeof Terminal> | null>(null)

const lessons = ref(allLessons)

const repoState = computed(() => store.repoState)
const mode = computed(() => store.mode)

function syncTerminalLine(text: string, type: 'input' | 'output' | 'error') {
  store.terminalHistory.push({ type, text })
}

async function handleCommand(cmd: string) {
  syncTerminalLine(cmd, 'input')
  const result = await store.executeCommand(cmd)
  if (terminalRef.value) {
    if (result.stdout) {
      terminalRef.value.pushOutput(result.stdout)
      syncTerminalLine(result.stdout, 'output')
    }
    if (result.stderr) {
      terminalRef.value.pushOutput(result.stderr, result.returncode !== 0)
      syncTerminalLine(result.stderr, result.returncode !== 0 ? 'error' : 'output')
    }
  }
  checkLessonStep(cmd, result.returncode)
}

async function handleFileOp(op: FileOp) {
  let cmdString = ''
  switch (op.type) {
    case 'create': cmdString = `touch ${op.name}`; break
    case 'edit': cmdString = `edit ${op.name} ${op.content ?? ''}`; break
    case 'delete': cmdString = `rm ${op.name}`; break
    case 'read': cmdString = `cat ${op.name}`; break
    case 'list': cmdString = 'ls'; break
  }
  if (cmdString) syncTerminalLine(cmdString, 'input')

  const result = await store.handleFileOp(op)
  if (terminalRef.value) {
    if (result.stdout) {
      terminalRef.value.pushOutput(result.stdout)
      syncTerminalLine(result.stdout, 'output')
    }
    if (result.stderr) {
      terminalRef.value.pushOutput(result.stderr, result.returncode !== 0)
      syncTerminalLine(result.stderr, result.returncode !== 0 ? 'error' : 'output')
    }
  }
  if (cmdString) checkLessonStep(cmdString, result.returncode)
}

/**
 * 精准步骤验证：actual 命令的 token 前缀必须与 expected 完全一致
 * 例如 expected="git add hello.txt" 不会被 "git add ." 触发
 *      expected="git commit" 会被 "git commit -m 'xxx'" 触发（前缀匹配）
 */
function matchesExpected(expected: string, actual: string): boolean {
  // 简单 tokenize，把引号内容作为整体
  function tokenize(s: string): string[] {
    const tokens: string[] = []
    let cur = ''
    let inQ = false
    let qChar = ''
    for (const ch of s.trim()) {
      if (!inQ && (ch === '"' || ch === "'")) { inQ = true; qChar = ch; continue }
      if (inQ && ch === qChar) { inQ = false; continue }
      if (!inQ && ch === ' ') { if (cur) { tokens.push(cur); cur = '' } ; continue }
      cur += ch
    }
    if (cur) tokens.push(cur)
    return tokens
  }
  const expTokens = tokenize(expected)
  const actTokens = tokenize(actual)
  if (actTokens.length < expTokens.length) return false
  return expTokens.every((t, i) => t === actTokens[i])
}

function checkLessonStep(cmd: string, returncode: number) {
  if (!store.currentLessonId) return
  const lesson = lessons.value.find((l) => l.id === store.currentLessonId)
  if (!lesson) return
  if (store.currentStepIndex >= lesson.steps.length) return

  const step = lesson.steps[store.currentStepIndex]
  if (step.expectedCommand) {
    // 命令必须成功（returncode 0）且 token 前缀精确匹配
    if (returncode === 0 && matchesExpected(step.expectedCommand, cmd)) {
      store.advanceStep()
    }
  }
}


function handleSelectLesson(lessonId: string) {
  store.selectLesson(lessonId)
}

function handleResetLesson() {
  store.resetLesson()
}

function handleBackToList() {
  store.currentLessonId = null
  store.currentStepIndex = 0
  store.saveProgress()
}

async function handleSwitchMode(newMode: 'sandbox' | 'real') {
  await store.switchMode(newMode)
}

onMounted(async () => {
  const restored = await store.loadProgress()
  if (!restored) {
    await store.initSandbox()
  }
  if (terminalRef.value && store.terminalHistory.length > 0) {
    terminalRef.value.restoreHistory(store.terminalHistory)
  }
})
</script>

<template>
  <div class="app">
    <!-- Top Bar -->
    <header class="topbar">
      <div class="topbar-brand">
        <span class="logo-icon">&#9733;</span>
        <h1>Git Visual Lab</h1>
      </div>
      <div class="topbar-controls">
        <button
          class="mode-btn"
          :class="{ active: mode === 'sandbox' }"
          @click="handleSwitchMode('sandbox')"
        >
          Sandbox
        </button>
        <button
          class="mode-btn"
          :class="{ active: mode === 'real' }"
          @click="handleSwitchMode('real')"
        >
          Real Git
        </button>
      </div>
    </header>

    <!-- Main Content -->
    <div class="main">
      <!-- Left: Visualization Area -->
      <div class="panel-left">
        <GraphView
          v-if="repoState"
          :state="repoState"
          class="graph-view-section"
        />
        <div v-else class="card graph-view-section">
          <div class="card-header">
            <span class="card-icon">&#9679;</span>
            Commit Graph
          </div>
          <div class="card-body placeholder-body">
            <p>等待仓库初始化...</p>
          </div>
        </div>

        <ThreeStageView
          v-if="repoState"
          :state="repoState"
          class="three-stage-section"
        />
        <div v-else class="card three-stage-section">
          <div class="card-header">
            <span class="card-icon">&#9881;</span>
            Working Directory / Staging / Repository
          </div>
          <div class="card-body placeholder-body">
            <p>等待仓库初始化...</p>
          </div>
        </div>
      </div>

      <!-- Right: Lesson & Terminal -->
      <div class="panel-right">
        <LessonPanel
          :lessons="lessons"
          :current-lesson-id="store.currentLessonId"
          :current-step-index="store.currentStepIndex"
          @select-lesson="handleSelectLesson"
          @reset-lesson="handleResetLesson"
          @back-to-list="handleBackToList"
        />

        <Terminal
          ref="terminalRef"
          :mode="mode"
          @command="handleCommand"
          @file-op="handleFileOp"
        />
      </div>
    </div>
  </div>
</template>

<style>
:root {
  --bg-primary: #1a1a2e;
  --bg-secondary: #16213e;
  --bg-card: #0f3460;
  --bg-card-body: #1a1a3e;
  --accent: #6c5ce7;
  --accent-light: #a29bfe;
  --accent-glow: rgba(108, 92, 231, 0.3);
  --text-primary: #e0e0e0;
  --text-secondary: #8899aa;
  --text-muted: #556677;
  --border: #2a2a4a;
  --success: #00cec9;
  --warning: #fdcb6e;
  --danger: #ff7675;
  --terminal-bg: #0a0a1a;
  --terminal-green: #55efc4;
}

* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}

html, body, #app {
  height: 100%;
  width: 100%;
  overflow: hidden;
}

body {
  font-family: 'Segoe UI', 'SF Pro Display', -apple-system, BlinkMacSystemFont, sans-serif;
  background: var(--bg-primary);
  color: var(--text-primary);
}

.app {
  display: flex;
  flex-direction: column;
  height: 100vh;
  overflow: hidden;
}

/* ── Top Bar ── */
.topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 24px;
  height: 56px;
  background: var(--bg-secondary);
  border-bottom: 1px solid var(--border);
  flex-shrink: 0;
}

.topbar-brand {
  display: flex;
  align-items: center;
  gap: 10px;
}

.logo-icon {
  font-size: 22px;
  color: var(--accent);
  filter: drop-shadow(0 0 6px var(--accent-glow));
}

.topbar h1 {
  font-size: 18px;
  font-weight: 600;
  letter-spacing: 0.5px;
  background: linear-gradient(135deg, var(--accent-light), var(--accent));
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
}

.topbar-controls {
  display: flex;
  gap: 4px;
  background: var(--bg-primary);
  border-radius: 8px;
  padding: 3px;
}

.mode-btn {
  padding: 6px 16px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--text-secondary);
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s ease;
}

.mode-btn:hover {
  color: var(--text-primary);
}

.mode-btn.active {
  background: var(--accent);
  color: #fff;
  box-shadow: 0 2px 8px var(--accent-glow);
}

/* ── Main Layout ── */
.main {
  display: flex;
  flex: 1;
  gap: 12px;
  padding: 12px;
  overflow: hidden;
  min-height: 0;
}

.panel-left {
  flex: 3;
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
}

.panel-right {
  flex: 2;
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
}

/* ── Cards ── */
.card {
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: 10px;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.card-header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 16px;
  font-size: 13px;
  font-weight: 600;
  color: var(--text-secondary);
  text-transform: uppercase;
  letter-spacing: 0.8px;
  border-bottom: 1px solid var(--border);
  flex-shrink: 0;
}

.card-icon {
  color: var(--accent);
  font-size: 14px;
}

.card-body {
  flex: 1;
  padding: 16px;
  position: relative;
  background: var(--bg-card-body);
  overflow: auto;
}

/* ── Graph View Section ── */
.graph-view-section {
  flex: 3;
}

/* ── Three Stage Section ── */
.three-stage-section {
  flex: 2;
}

/* ── Placeholder ── */
.placeholder-body {
  display: flex;
  align-items: center;
  justify-content: center;
}

.placeholder-body p {
  color: var(--text-muted);
  font-size: 13px;
}

/* ── Responsive: tablet & mobile ── */
@media (max-width: 900px) {
  .app {
    height: auto;
    min-height: 100vh;
    overflow: visible;
  }

  html, body, #app {
    overflow: auto;
  }

  .main {
    flex-direction: column;
    overflow: visible;
  }

  .panel-left,
  .panel-right {
    flex: none;
    width: 100%;
  }

  /* Give each section a workable fixed height when stacked */
  .graph-view-section {
    flex: none;
    height: 320px;
  }

  .three-stage-section {
    flex: none;
    min-height: 260px;
  }

  .lesson-card {
    min-height: 360px;
  }

  .terminal-card {
    min-height: 280px;
  }
}

@media (max-width: 560px) {
  .topbar {
    padding: 0 12px;
    height: 50px;
  }

  .topbar h1 {
    font-size: 15px;
  }

  .mode-btn {
    padding: 5px 12px;
    font-size: 12px;
  }

  .main {
    padding: 8px;
    gap: 8px;
  }

  .graph-view-section {
    height: 260px;
  }
}
</style>
