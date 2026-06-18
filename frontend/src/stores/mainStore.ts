import { defineStore } from 'pinia'
import {
  SimRepo,
  executeCommand as engineExecute,
  createFile,
  editFile,
  deleteFile,
  readFile,
  listFiles,
} from '../engine'
import type { RepoState, CommandResult } from '../engine'

export interface FileOp {
  type: 'create' | 'edit' | 'delete' | 'read' | 'list'
  name: string
  content?: string
}

const STORAGE_KEY = 'git-visual-lab-progress'

export const useMainStore = defineStore('main', {
  state: () => ({
    mode: 'sandbox' as 'sandbox' | 'real',
    sessionId: null as string | null,
    lastRealSessionId: null as string | null,       // 切到 Sandbox 时保留的 Real Git session
    lastSandboxSimRepoState: null as string | null, // 切到 Real Git 时保留的 Sandbox 快照
    repoState: null as RepoState | null,
    simRepo: null as SimRepo | null,
    currentLessonId: null as string | null,
    currentStepIndex: 0,
    isLoading: false,
    terminalHistory: [] as { type: string; text: string }[],
  }),

  actions: {
    saveProgress() {
      try {
        const maxHistory = 500
        const trimmedHistory = this.terminalHistory.length > maxHistory
          ? this.terminalHistory.slice(-maxHistory)
          : this.terminalHistory
        const data: any = {
          mode: this.mode,
          currentLessonId: this.currentLessonId,
          currentStepIndex: this.currentStepIndex,
          terminalHistory: trimmedHistory,
        }
        // 始终保存 sandbox 快照：当前活跃的或最近一次的
        const simRepoToSave = this.mode === 'sandbox' && this.simRepo
          ? this.simRepo.serialize()
          : this.lastSandboxSimRepoState
        if (simRepoToSave) {
          data.simRepoState = simRepoToSave
        }
        // 始终保存 sessionId：当前活跃 session 或最近一次的 Real Git session
        const sessionToSave = this.sessionId ?? this.lastRealSessionId
        if (sessionToSave) {
          data.sessionId = sessionToSave
        }
        localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
      } catch {
        // localStorage full or unavailable — silently ignore
      }
    },

    async loadProgress(): Promise<boolean> {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (!raw) return false

      let data: any
      try {
        data = JSON.parse(raw)
      } catch {
        console.warn('[GitVisualLab] 存档数据损坏，已忽略')
        return false
      }

      // Always restore lesson progress and both repo snapshots
      this.currentLessonId = data.currentLessonId ?? null
      this.currentStepIndex = data.currentStepIndex ?? 0
      this.terminalHistory = data.terminalHistory ?? []
      // 恢复 lastRealSessionId，供切换 Real Git 时复用
      if (data.sessionId) {
        this.lastRealSessionId = data.sessionId
      }
      // 恢复 lastSandboxSimRepoState，供切换 Sandbox 时复用
      if (data.simRepoState) {
        this.lastSandboxSimRepoState = data.simRepoState
      }

      if (data.mode === 'sandbox') {
        this.mode = 'sandbox'
        if (data.simRepoState) {
          try {
            this.simRepo = SimRepo.deserialize(data.simRepoState)
            this.repoState = this.simRepo.getState()
            return true
          } catch (e) {
            console.warn('[GitVisualLab] SimRepo 反序列化失败，将重建沙盒', e)
          }
        }
        return false
      }

      if (data.mode === 'real' && data.sessionId) {
        this.mode = 'real'
        this.sessionId = data.sessionId
        try {
          const res = await fetch(`/api/state?session_id=${data.sessionId}`)
          if (res.ok) {
            this.repoState = await res.json()
            return true
          }
        } catch {
          // Backend unreachable or session expired
        }
        console.warn('[GitVisualLab] 后端 session 已失效，切换回沙盒模式')
        this.mode = 'sandbox'
        this.sessionId = null
        return false
      }

      return false
    },

    async switchMode(newMode: 'sandbox' | 'real') {
      // 只重置 repo 相关状态，保留终端历史、课程进度等用户数据
      this.repoState = null

      if (newMode === 'sandbox') {
        // 切到 Sandbox：先保留 sessionId，再清空
        if (this.sessionId) {
          this.lastRealSessionId = this.sessionId
        }
        this.mode = newMode
        this.simRepo = null
        this.sessionId = null
        await this.initSandbox()
      } else {
        // 切到 Real Git：先把当前 simRepo 快照存起来，再切模式
        if (this.simRepo) {
          this.lastSandboxSimRepoState = this.simRepo.serialize()
        }
        this.mode = newMode
        this.simRepo = null
        await this.initRealSession()
      }
      this.saveProgress()
    },

    async initSandbox() {
      // 优先恢复上次的 Sandbox 快照，否则创建全新仓库
      const snapshot = this.lastSandboxSimRepoState
      if (snapshot) {
        try {
          this.simRepo = SimRepo.deserialize(snapshot)
          this.repoState = this.simRepo.getState()
          console.log('[GitVisualLab] 恢复 Sandbox 快照')
          return { stdout: '', stderr: '', returncode: 0 }
        } catch (e) {
          console.warn('[GitVisualLab] Sandbox 快照恢复失败，重建', e)
          this.lastSandboxSimRepoState = null
        }
      }
      this.simRepo = new SimRepo()
      const result = engineExecute(this.simRepo, 'git init')
      this.repoState = this.simRepo.getState()
      return result
    },

    async initRealSession() {
      this.isLoading = true
      try {
        // 优先复用已有 session，避免每次切换都建新 session 导致仓库数据丢失
        const candidateId = this.sessionId ?? this.lastRealSessionId
        if (candidateId) {
          const check = await fetch(`/api/state?session_id=${candidateId}`)
          if (check.ok) {
            this.sessionId = candidateId
            this.lastRealSessionId = candidateId
            this.repoState = await check.json()
            console.log('[GitVisualLab] 复用旧 session:', candidateId)
            return
          }
          console.warn('[GitVisualLab] 旧 session 已失效，创建新 session')
          this.sessionId = null
          this.lastRealSessionId = null
        }
        // 旧 session 不可用，才创建新的
        const res = await fetch('/api/session', { method: 'POST' })
        if (res.ok) {
          const data = await res.json()
          this.sessionId = data.session_id
          this.lastRealSessionId = data.session_id
          await this.refreshState()
        }
      } catch (e) {
        console.error('Failed to init real session:', e)
      } finally {
        this.isLoading = false
      }
    },

    async executeCommand(command: string): Promise<CommandResult> {
      let result: CommandResult
      if (this.mode === 'sandbox') {
        if (!this.simRepo) {
          return { stdout: '', stderr: 'Sandbox not initialized', returncode: 1 }
        }
        result = engineExecute(this.simRepo, command)
        this.repoState = this.simRepo.getState()
      } else {
        this.isLoading = true
        try {
          const res = await fetch('/api/run', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              session_id: this.sessionId,
              command,
            }),
          })
          if (res.ok) {
            result = await res.json()
            await this.refreshState()
          } else {
            result = { stdout: '', stderr: 'API request failed', returncode: 1 }
          }
        } catch (e) {
          result = { stdout: '', stderr: `Network error: ${e}`, returncode: 1 }
        } finally {
          this.isLoading = false
        }
      }
      this.saveProgress()
      return result
    },

    async refreshState() {
      if (this.mode === 'sandbox') {
        if (this.simRepo) {
          this.repoState = this.simRepo.getState()
        }
      } else {
        try {
          const res = await fetch(`/api/state?session_id=${this.sessionId}`)
          if (res.ok) {
            this.repoState = await res.json()
          }
        } catch (e) {
          console.error('Failed to refresh state:', e)
        }
      }
    },

    async handleFileOp(op: FileOp): Promise<CommandResult> {
      let result: CommandResult
      if (this.mode === 'sandbox') {
        if (!this.simRepo) {
          return { stdout: '', stderr: 'Sandbox not initialized', returncode: 1 }
        }
        switch (op.type) {
          case 'create':
            createFile(this.simRepo, op.name, op.content ?? '')
            this.repoState = this.simRepo.getState()
            result = { stdout: '', stderr: '', returncode: 0 }
            break
          case 'edit':
            if (!this.simRepo.files.has(op.name)) {
              return { stdout: '', stderr: `文件不存在: ${op.name}`, returncode: 1 }
            }
            editFile(this.simRepo, op.name, op.content ?? '')
            this.repoState = this.simRepo.getState()
            result = { stdout: '', stderr: '', returncode: 0 }
            break
          case 'delete':
            if (!this.simRepo.files.has(op.name)) {
              return { stdout: '', stderr: `文件不存在: ${op.name}`, returncode: 1 }
            }
            deleteFile(this.simRepo, op.name)
            this.repoState = this.simRepo.getState()
            result = { stdout: `已删除 ${op.name}`, stderr: '', returncode: 0 }
            break
          case 'read': {
            const content = readFile(this.simRepo, op.name)
            if (content === null) {
              return { stdout: '', stderr: `文件不存在: ${op.name}`, returncode: 1 }
            }
            result = { stdout: content || '(空文件)', stderr: '', returncode: 0 }
            break
          }
          case 'list': {
            const files = listFiles(this.simRepo)
            result = {
              stdout: files.length === 0 ? '(没有文件)' : files.join('\n'),
              stderr: '', returncode: 0,
            }
            break
          }
          default:
            return { stdout: '', stderr: '不支持的操作', returncode: 1 }
        }
      } else {
        try {
          const res = await fetch('/api/file', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              session_id: this.sessionId,
              type: op.type,
              name: op.name,
              content: op.content ?? '',
            }),
          })
          if (res.ok) {
            result = await res.json()
            await this.refreshState()
          } else {
            result = { stdout: '', stderr: 'API 请求失败', returncode: 1 }
          }
        } catch (e) {
          result = { stdout: '', stderr: `网络错误: ${e}`, returncode: 1 }
        }
      }
      this.saveProgress()
      return result
    },

    selectLesson(id: string) {
      this.currentLessonId = id
      this.currentStepIndex = 0
      this.saveProgress()
    },

    advanceStep() {
      this.currentStepIndex++
      this.saveProgress()
    },

    resetLesson() {
      this.currentStepIndex = 0
      this.terminalHistory = []
      if (this.mode === 'sandbox') {
        this.initSandbox()
      }
      this.saveProgress()
    },
  },
})
