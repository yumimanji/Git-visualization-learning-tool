<script setup lang="ts">
import { ref } from 'vue'

export interface LessonStep {
  instruction: string
  hint?: string
  explanation?: string
  expectedCommand?: string
}

export interface Lesson {
  id: string
  title: string
  description: string
  steps: LessonStep[]
}

const props = defineProps<{
  lessons: Lesson[]
  currentLessonId: string | null
  currentStepIndex: number
}>()

const emit = defineEmits<{
  'select-lesson': [lessonId: string]
  'reset-lesson': []
  'back-to-list': []
}>()

const expandedHints = ref<Set<number>>(new Set())

function toggleHint(stepIndex: number) {
  if (expandedHints.value.has(stepIndex)) {
    expandedHints.value.delete(stepIndex)
  } else {
    expandedHints.value.add(stepIndex)
  }
}

function currentLesson(): Lesson | undefined {
  if (!props.currentLessonId) return undefined
  return props.lessons.find((l) => l.id === props.currentLessonId)
}

function selectLesson(id: string) {
  expandedHints.value.clear()
  emit('select-lesson', id)
}

function resetLesson() {
  expandedHints.value.clear()
  emit('reset-lesson')
}

function backToList() {
  expandedHints.value.clear()
  emit('back-to-list')
}
</script>

<template>
  <section class="card lesson-card">
    <div class="card-header">
      <span class="card-icon">&#128218;</span>
      Lesson
    </div>
    <div class="card-body lesson-body">
      <!-- Welcome screen when no lesson is selected -->
      <div v-if="!currentLessonId" class="lesson-welcome">
        <div class="welcome-icon">&#127891;</div>
        <h3>选择一个课程开始学习 Git</h3>
        <p>从左侧课程列表中选择一个课程，跟随步骤指引学习 Git 命令。</p>
        <div class="lesson-list">
          <div
            v-for="lesson in lessons"
            :key="lesson.id"
            class="lesson-card-item"
            @click="selectLesson(lesson.id)"
          >
            <div class="lesson-card-title">{{ lesson.title }}</div>
            <div class="lesson-card-desc">{{ lesson.description }}</div>
            <div class="lesson-card-meta">{{ lesson.steps.length }} 个步骤</div>
          </div>
        </div>
      </div>

      <!-- Active lesson view -->
      <div v-else class="lesson-active">
        <div class="lesson-content">
          <template v-if="currentLesson()">
            <div class="lesson-header">
              <button class="back-btn" @click="backToList">&larr; 课程列表</button>
              <h3>{{ currentLesson()!.title }}</h3>
              <p class="lesson-desc">{{ currentLesson()!.description }}</p>
            </div>
            <div class="lesson-steps">
              <div
                v-for="(step, idx) in currentLesson()!.steps"
                :key="idx"
                class="step"
                :class="{
                  done: idx < currentStepIndex,
                  current: idx === currentStepIndex,
                  pending: idx > currentStepIndex,
                }"
              >
                <div class="step-indicator">
                  <span v-if="idx < currentStepIndex" class="step-check">&#10003;</span>
                  <span v-else class="step-dot"></span>
                </div>
                <div class="step-body">
                  <div class="step-instruction">{{ step.instruction }}</div>
                  <!-- Show hint toggle only for current step -->
                  <template v-if="idx === currentStepIndex && step.hint">
                    <button class="hint-toggle" @click="toggleHint(idx)">
                      {{ expandedHints.has(idx) ? '隐藏提示' : '显示提示' }}
                    </button>
                    <div v-if="expandedHints.has(idx)" class="step-hint">
                      {{ step.hint }}
                    </div>
                  </template>
                  <!-- Show explanation for completed steps -->
                  <div v-if="idx < currentStepIndex && step.explanation" class="step-explanation">
                    {{ step.explanation }}
                  </div>
                </div>
              </div>
            </div>
            <!-- Lesson complete message -->
            <div v-if="currentStepIndex >= currentLesson()!.steps.length" class="lesson-complete">
              <span class="complete-icon">&#127881;</span>
              <span>课程完成！</span>
            </div>
            <div class="lesson-footer">
              <button class="reset-btn" @click="resetLesson">重置课程</button>
            </div>
          </template>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.lesson-card {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.lesson-body {
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

/* ── Welcome Screen ── */
.lesson-welcome {
  display: flex;
  flex-direction: column;
  align-items: center;
  flex: 1;
  padding: 24px;
  text-align: center;
  overflow-y: auto;
}

.welcome-icon {
  font-size: 48px;
  margin-bottom: 16px;
}

.lesson-welcome h3 {
  font-size: 18px;
  font-weight: 600;
  color: var(--accent-light);
  margin-bottom: 8px;
}

.lesson-welcome p {
  font-size: 13px;
  color: var(--text-secondary);
  margin-bottom: 24px;
  line-height: 1.6;
}

.lesson-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: 100%;
  max-width: 400px;
}

.lesson-card-item {
  background: rgba(15, 52, 96, 0.4);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 14px 16px;
  cursor: pointer;
  transition: all 0.2s ease;
  text-align: left;
}

.lesson-card-item:hover {
  border-color: var(--accent);
  background: rgba(108, 92, 231, 0.1);
  transform: translateY(-1px);
}

.lesson-card-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--text-primary);
  margin-bottom: 4px;
}

.lesson-card-desc {
  font-size: 12px;
  color: var(--text-secondary);
  line-height: 1.5;
  margin-bottom: 6px;
}

.lesson-card-meta {
  font-size: 11px;
  color: var(--text-muted);
}

/* ── Active Lesson View ── */
.lesson-active {
  display: flex;
  flex: 1;
  overflow: hidden;
  min-height: 0;
}

.lesson-sidebar {
  width: 140px;
  flex-shrink: 0;
  border-right: 1px solid var(--border);
  overflow-y: auto;
  padding: 8px 0;
}

.lesson-sidebar-item {
  padding: 10px 12px;
  cursor: pointer;
  transition: all 0.2s ease;
  border-left: 3px solid transparent;
}

.lesson-sidebar-item:hover {
  background: rgba(108, 92, 231, 0.08);
}

.lesson-sidebar-item.active {
  background: rgba(108, 92, 231, 0.12);
  border-left-color: var(--accent);
}

.sidebar-title {
  font-size: 12px;
  font-weight: 500;
  color: var(--text-secondary);
  line-height: 1.4;
}

.lesson-sidebar-item.active .sidebar-title {
  color: var(--accent-light);
}

.lesson-content {
  flex: 1;
  overflow-y: auto;
  padding: 16px;
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.lesson-header {
  margin-bottom: 16px;
}

.lesson-header h3 {
  font-size: 16px;
  font-weight: 600;
  color: var(--accent-light);
  margin-bottom: 6px;
}

.lesson-desc {
  font-size: 13px;
  color: var(--text-secondary);
  line-height: 1.6;
}

/* ── Steps ── */
.lesson-steps {
  display: flex;
  flex-direction: column;
  gap: 6px;
  flex: 1;
}

.step {
  display: flex;
  gap: 10px;
  padding: 8px 10px;
  border-radius: 6px;
  transition: background 0.2s;
}

.step.current {
  background: rgba(108, 92, 231, 0.1);
  border: 1px solid rgba(108, 92, 231, 0.2);
}

.step.done {
  opacity: 0.8;
}

.step.pending {
  opacity: 0.5;
}

.step-indicator {
  flex-shrink: 0;
  width: 20px;
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding-top: 2px;
}

.step-check {
  font-size: 14px;
  color: var(--success);
  font-weight: 700;
}

.step-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  border: 2px solid var(--text-muted);
  margin-top: 3px;
}

.step.current .step-dot {
  border-color: var(--accent);
  background: var(--accent);
  box-shadow: 0 0 6px var(--accent-glow);
}

.step-body {
  flex: 1;
  min-width: 0;
}

.step-instruction {
  font-size: 13px;
  color: var(--text-secondary);
  line-height: 1.5;
}

.step.current .step-instruction {
  color: var(--accent-light);
  font-weight: 500;
}

.step.done .step-instruction {
  color: var(--success);
}

.hint-toggle {
  display: inline-block;
  margin-top: 6px;
  padding: 2px 10px;
  font-size: 11px;
  color: var(--accent-light);
  background: rgba(108, 92, 231, 0.1);
  border: 1px solid rgba(108, 92, 231, 0.25);
  border-radius: 4px;
  cursor: pointer;
  transition: all 0.2s;
}

.hint-toggle:hover {
  background: rgba(108, 92, 231, 0.2);
}

.step-hint {
  margin-top: 6px;
  font-size: 12px;
  color: var(--warning);
  background: rgba(253, 203, 110, 0.08);
  border-left: 3px solid var(--warning);
  padding: 6px 10px;
  border-radius: 0 4px 4px 0;
  line-height: 1.5;
}

.step-explanation {
  margin-top: 4px;
  font-size: 11px;
  color: var(--text-muted);
  font-style: italic;
  line-height: 1.5;
}

/* ── Lesson Complete ── */
.lesson-complete {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 16px;
  margin-top: 12px;
  background: rgba(0, 206, 201, 0.1);
  border: 1px solid rgba(0, 206, 201, 0.2);
  border-radius: 8px;
  font-size: 14px;
  font-weight: 600;
  color: var(--success);
}

.complete-icon {
  font-size: 20px;
}

/* ── Footer ── */
.lesson-footer {
  margin-top: 16px;
  padding-top: 12px;
  border-top: 1px solid var(--border);
  flex-shrink: 0;
}

.reset-btn {
  padding: 6px 16px;
  font-size: 12px;
  color: var(--text-secondary);
  background: rgba(255, 118, 117, 0.1);
  border: 1px solid rgba(255, 118, 117, 0.25);
  border-radius: 6px;
  cursor: pointer;
  transition: all 0.2s;
}

.reset-btn:hover {
  background: rgba(255, 118, 117, 0.2);
  color: var(--danger);
}

.back-btn {
  display: inline-block;
  margin-bottom: 10px;
  padding: 4px 12px;
  font-size: 12px;
  color: var(--text-secondary);
  background: rgba(108, 92, 231, 0.08);
  border: 1px solid var(--border);
  border-radius: 6px;
  cursor: pointer;
  transition: all 0.2s;
}

.back-btn:hover {
  color: var(--accent-light);
  border-color: var(--accent);
  background: rgba(108, 92, 231, 0.15);
}
</style>
