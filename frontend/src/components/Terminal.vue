<script setup lang="ts">
import { ref, computed, nextTick, onMounted } from 'vue'

const props = defineProps<{
  mode: 'sandbox' | 'real'
}>()

const emit = defineEmits<{
  command: [cmd: string]
  'file-op': [op: { type: 'create' | 'edit' | 'delete' | 'read' | 'list'; name: string; content?: string }]
}>()

interface HistoryLine {
  type: 'input' | 'output' | 'error'
  text: string
}

const history = ref<HistoryLine[]>([])
const inputValue = ref('')
const commandHistory = ref<string[]>([])
const historyIndex = ref(-1)
const historyContainer = ref<HTMLElement | null>(null)
const inputEl = ref<HTMLInputElement | null>(null)

/* ── Autocomplete ── */
const GIT_SUBCOMMANDS = [
  'init', 'add', 'rm', 'status', 'log', 'diff', 'commit',
  'branch', 'checkout', 'switch', 'merge', 'rebase', 'reset', 'revert',
  'cherry-pick', 'reflog', 'remote', 'fetch', 'push', 'pull',
  'stash', 'restore', 'tag',
]
const OTHER_COMMANDS = ['touch', 'echo', 'edit', 'cat', 'ls', 'rm', 'clear', 'help']

/** Candidate completions for the current input (empty if none / already complete). */
const completions = computed<string[]>(() => {
  const val = inputValue.value
  if (!val || val.endsWith(' ')) return []
  const parts = val.split(/\s+/)

  // Completing the first word (the command itself)
  if (parts.length === 1) {
    const prefix = parts[0]
    const pool = ['git', ...OTHER_COMMANDS]
    return pool.filter((c) => c.startsWith(prefix) && c !== prefix)
  }

  // Completing the git subcommand: "git <prefix>"
  if (parts.length === 2 && parts[0] === 'git') {
    const prefix = parts[1]
    return GIT_SUBCOMMANDS.filter((c) => c.startsWith(prefix) && c !== prefix)
  }

  return []
})

/** The single ghost suggestion shown inline (first candidate). */
const ghostSuffix = computed<string>(() => {
  const cands = completions.value
  if (cands.length === 0) return ''
  const parts = inputValue.value.split(/\s+/)
  const lastWord = parts[parts.length - 1]
  // Only show ghost when there's a common prefix to add
  return cands[0].slice(lastWord.length)
})

function applyCompletion() {
  const cands = completions.value
  if (cands.length === 0) return
  const parts = inputValue.value.split(/\s+/)
  // Longest common prefix among candidates
  let lcp = cands[0]
  for (const c of cands) {
    let i = 0
    while (i < lcp.length && i < c.length && lcp[i] === c[i]) i++
    lcp = lcp.slice(0, i)
  }
  parts[parts.length - 1] = lcp
  inputValue.value = parts.join(' ')
  // If exactly one candidate, add trailing space to move on
  if (cands.length === 1) inputValue.value += ' '
}

const SUPPORTED_GIT_COMMANDS = [
  'git init            - 初始化仓库',
  'git add <file>      - 添加文件到暂存区',
  'git add .           - 添加所有文件到暂存区',
  'git commit -m "msg" - 提交更改',
  'git status          - 查看仓库状态',
  'git log             - 查看提交历史',
  'git log --oneline   - 简洁查看提交历史',
  'git diff            - 查看差异',
  'git branch          - 查看/创建分支',
  'git branch <name>   - 创建新分支',
  'git checkout <ref>  - 切换分支/提交',
  'git checkout -b <n> - 创建并切换分支',
  'git switch <branch> - 切换分支',
  'git switch -c <n>   - 创建并切换分支',
  'git merge <branch>  - 合并分支',
  'git rebase <branch> - 变基',
  'git reset [--soft|--mixed|--hard] <ref> - 重置',
  'git revert <ref>    - 撤销提交',
  'git cherry-pick <ref> - 拣选提交',
  'git stash           - 暂存更改',
  'git stash pop       - 弹出暂存',
  'git stash list      - 查看暂存列表',
  'git reflog          - 查看引用日志',
  'git remote -v       - 查看远程仓库',
  'git fetch           - 拉取远程更改',
  'git pull            - 拉取并合并',
  'git push            - 推送到远程',
  'git restore <file>  - 恢复文件',
  'git rm <file>       - 删除跟踪文件',
  '',
  '文件操作命令:',
  'touch <filename>           - 创建空文件',
  'echo "content" > filename  - 创建文件并写入内容',
  'edit <filename> <content>  - 编辑文件内容',
  'rm <filename>              - 删除文件',
  'cat <filename>             - 查看文件内容',
  'ls                         - 列出所有文件',
  '',
  '其他命令:',
  'clear                      - 清空终端',
  'help                       - 显示帮助信息',
]

function scrollToBottom() {
  nextTick(() => {
    if (historyContainer.value) {
      historyContainer.value.scrollTop = historyContainer.value.scrollHeight
    }
  })
}

function pushOutput(output: string, isError = false) {
  if (output) {
    const lines = output.split('\n')
    for (const line of lines) {
      history.value.push({
        type: isError ? 'error' : 'output',
        text: line,
      })
    }
  }
  scrollToBottom()
}

function handleCommand(cmd: string) {
  const trimmed = cmd.trim()
  if (!trimmed) return

  // Push input line into history display
  history.value.push({ type: 'input', text: trimmed })

  // Push to command history for arrow navigation
  commandHistory.value.push(trimmed)
  historyIndex.value = -1

  // Handle special internal commands
  if (trimmed === 'clear') {
    history.value = []
    scrollToBottom()
    return
  }

  if (trimmed === 'help') {
    for (const line of SUPPORTED_GIT_COMMANDS) {
      history.value.push({ type: 'output', text: line })
    }
    scrollToBottom()
    return
  }

  // touch <filename>
  const touchMatch = trimmed.match(/^touch\s+(\S+)$/)
  if (touchMatch) {
    emit('file-op', { type: 'create', name: touchMatch[1], content: '' })
    scrollToBottom()
    return
  }

  // echo "content" > filename
  const echoMatch = trimmed.match(/^echo\s+["'](.*)["']\s*>\s*(\S+)$/)
  if (echoMatch) {
    emit('file-op', { type: 'create', name: echoMatch[2], content: echoMatch[1] })
    scrollToBottom()
    return
  }

  // edit <filename> <content>
  const editMatch = trimmed.match(/^edit\s+(\S+)\s+(.+)$/)
  if (editMatch) {
    emit('file-op', { type: 'edit', name: editMatch[1], content: editMatch[2] })
    scrollToBottom()
    return
  }

  // rm <filename> (non-git rm)
  const rmMatch = trimmed.match(/^rm\s+(\S+)$/)
  if (rmMatch && !trimmed.startsWith('git')) {
    emit('file-op', { type: 'delete', name: rmMatch[1] })
    scrollToBottom()
    return
  }

  // cat <filename>
  const catMatch = trimmed.match(/^cat\s+(\S+)$/)
  if (catMatch) {
    emit('file-op', { type: 'read', name: catMatch[1] })
    scrollToBottom()
    return
  }

  // ls
  if (trimmed === 'ls') {
    emit('file-op', { type: 'list', name: '' })
    scrollToBottom()
    return
  }

  // Everything else goes to parent (git commands, etc.)
  emit('command', trimmed)
  scrollToBottom()
}

function onKeyDown(e: KeyboardEvent) {
  if (e.key === 'Tab') {
    e.preventDefault()
    applyCompletion()
  } else if (e.key === 'Enter') {
    e.preventDefault()
    const cmd = inputValue.value
    inputValue.value = ''
    handleCommand(cmd)
  } else if (e.key === 'ArrowRight') {
    // Accept ghost suggestion when caret is at end
    if (ghostSuffix.value && inputEl.value &&
        inputEl.value.selectionStart === inputValue.value.length) {
      e.preventDefault()
      applyCompletion()
    }
  } else if (e.key === 'ArrowUp') {
    e.preventDefault()
    if (commandHistory.value.length === 0) return
    if (historyIndex.value === -1) {
      historyIndex.value = commandHistory.value.length - 1
    } else if (historyIndex.value > 0) {
      historyIndex.value--
    }
    inputValue.value = commandHistory.value[historyIndex.value]
  } else if (e.key === 'ArrowDown') {
    e.preventDefault()
    if (historyIndex.value === -1) return
    if (historyIndex.value < commandHistory.value.length - 1) {
      historyIndex.value++
      inputValue.value = commandHistory.value[historyIndex.value]
    } else {
      historyIndex.value = -1
      inputValue.value = ''
    }
  }
}

function focusInput() {
  inputEl.value?.focus()
}

onMounted(() => {
  focusInput()
})

function restoreHistory(lines: { type: string; text: string }[]) {
  for (const line of lines) {
    history.value.push({
      type: line.type as 'input' | 'output' | 'error',
      text: line.text,
    })
  }
  scrollToBottom()
}

defineExpose({ pushOutput, restoreHistory })
</script>

<template>
  <section class="card terminal-card" @click="focusInput">
    <div class="card-header">
      <span class="card-icon">&#9000;</span>
      Terminal
      <span class="terminal-mode-badge">{{ mode === 'sandbox' ? 'Sandbox' : 'Real Git' }}</span>
    </div>
    <div class="card-body terminal-body" ref="historyContainer">
      <div
        v-for="(line, i) in history"
        :key="i"
        :class="[
          'terminal-line',
          { 'terminal-input-line': line.type === 'input' },
          { 'terminal-output-line': line.type === 'output' },
          { 'terminal-error-line': line.type === 'error' },
        ]"
      >
        <span v-if="line.type === 'input'" class="prompt">$</span>
        <span class="line-text">{{ line.text }}</span>
      </div>
      <div class="terminal-input">
        <span class="prompt">$</span>
        <div class="input-wrap">
          <input
            ref="inputEl"
            v-model="inputValue"
            class="terminal-input-field"
            type="text"
            spellcheck="false"
            autocomplete="off"
            @keydown="onKeyDown"
          />
          <span class="ghost-text"><span class="ghost-typed">{{ inputValue }}</span>{{ ghostSuffix }}</span>
        </div>
        <span v-if="!inputValue" class="cursor"></span>
      </div>
      <!-- Completion candidates hint -->
      <div v-if="completions.length > 1" class="completion-hint">
        <span
          v-for="c in completions.slice(0, 8)"
          :key="c"
          class="completion-item"
        >{{ c }}</span>
        <span class="completion-tab-hint">Tab 补全</span>
      </div>
    </div>
  </section>
</template>

<style scoped>
.terminal-card {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.terminal-mode-badge {
  margin-left: auto;
  font-size: 10px;
  font-weight: 500;
  text-transform: none;
  letter-spacing: 0;
  color: var(--accent-light);
  background: rgba(108, 92, 231, 0.15);
  border: 1px solid rgba(108, 92, 231, 0.25);
  padding: 2px 8px;
  border-radius: 4px;
}

.terminal-body {
  background: var(--terminal-bg) !important;
  font-family: 'Cascadia Code', 'Fira Code', 'JetBrains Mono', monospace;
  font-size: 13px;
  line-height: 1.7;
  padding: 12px 16px !important;
  overflow-y: auto;
  cursor: text;
}

.terminal-line {
  white-space: pre-wrap;
  word-break: break-all;
}

.terminal-input-line {
  color: var(--text-primary);
}

.terminal-output-line {
  color: var(--text-muted);
  padding-left: 18px;
}

.terminal-error-line {
  color: var(--danger);
  padding-left: 18px;
}

.prompt {
  color: var(--terminal-green);
  margin-right: 8px;
  font-weight: 600;
  user-select: none;
}

.terminal-input {
  display: flex;
  align-items: center;
  margin-top: 4px;
  position: relative;
}

.input-wrap {
  position: relative;
  flex: 1;
  display: flex;
}

.terminal-input-field {
  flex: 1;
  background: transparent;
  border: none;
  outline: none;
  color: var(--text-primary);
  font-family: inherit;
  font-size: inherit;
  line-height: inherit;
  caret-color: var(--terminal-green);
  padding: 0;
  position: relative;
  z-index: 1;
}

/* Ghost suggestion: typed part is transparent (lines up under real text),
   suffix shows in muted color */
.ghost-text {
  position: absolute;
  left: 0;
  top: 0;
  pointer-events: none;
  font-family: inherit;
  font-size: inherit;
  line-height: inherit;
  color: var(--text-muted);
  white-space: pre;
  z-index: 0;
}

.ghost-typed {
  color: transparent;
}

.completion-hint {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-top: 4px;
  padding-left: 18px;
}

.completion-item {
  font-size: 11px;
  color: var(--accent-light);
  background: rgba(108, 92, 231, 0.12);
  border: 1px solid rgba(108, 92, 231, 0.25);
  border-radius: 4px;
  padding: 1px 7px;
  font-family: inherit;
}

.completion-tab-hint {
  font-size: 10px;
  color: var(--text-muted);
  margin-left: 4px;
}

.cursor {
  display: inline-block;
  width: 8px;
  height: 16px;
  background: var(--terminal-green);
  animation: blink 1s step-end infinite;
  position: absolute;
  left: 18px;
}

@keyframes blink {
  0%, 100% { opacity: 1; }
  50% { opacity: 0; }
}
</style>
