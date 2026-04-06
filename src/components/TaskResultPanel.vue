<template>
  <article class="card">
    <div class="section-head">
      <div>
        <p class="section-kicker">Observe</p>
        <h2>任务状态与结果</h2>
      </div>
      <div class="toolbar">
        <label class="inline-field">
          <span>任务 ID</span>
          <input :value="lookupId" placeholder="输入 taskId 后查询" @input="onLookupInput" />
        </label>
        <button class="ghost-button" type="button" @click="$emit('search', lookupId)">查询</button>
        <button class="ghost-button" :disabled="!currentTask || refreshing" type="button" @click="$emit('refresh')">
          {{ refreshing ? '刷新中...' : '立即刷新' }}
        </button>
      </div>
    </div>

    <div v-if="currentTask" class="task-view">
      <div class="status-strip">
        <span class="status-pill" :class="statusClass(currentTask.status)">
          {{ currentTask.status }}
        </span>
        <span>Skill: {{ currentTask.skillCode }} · {{ currentTask.skillName }}</span>
        <span>Events: {{ currentTask.executionEventCount ?? 0 }}</span>
        <span>源码补查: {{ currentTask.sourceLookupApplied ? '已启用' : '未启用' }}</span>
      </div>

      <div class="grid grid-2 task-metrics">
        <div class="metric-card">
          <div class="metric-label">任务 ID</div>
          <strong>{{ currentTask.taskId }}</strong>
        </div>
        <div class="metric-card">
          <div class="metric-label">工作目录</div>
          <strong>{{ currentTask.workspacePath }}</strong>
        </div>
        <div class="metric-card">
          <div class="metric-label">创建时间</div>
          <strong>{{ formatDate(currentTask.createdAt) }}</strong>
        </div>
        <div class="metric-card">
          <div class="metric-label">更新时间</div>
          <strong>{{ formatDate(currentTask.updatedAt) }}</strong>
        </div>
      </div>

      <div class="result-stack">
        <section>
          <h3>提示词</h3>
          <p class="content-block text-block">{{ currentTask.prompt }}</p>
        </section>

        <section>
          <h3>执行反馈</h3>
          <p class="content-block text-block">{{ currentTask.message || '暂无 message' }}</p>
        </section>

        <section v-if="currentTask.lastError">
          <h3>错误信息</h3>
          <pre class="content-block error-block">{{ currentTask.lastError }}</pre>
        </section>

        <section>
          <div class="section-head compact-head">
            <h3>产物列表</h3>
            <button class="text-button" type="button" @click="$emit('copy-artifacts')">复制清单</button>
          </div>
          <ul class="artifact-list artifact-action-list">
            <li v-for="artifact in currentTask.artifacts || []" :key="artifact">
              <button
                class="artifact-button"
                :class="{ active: selectedArtifactName === artifact }"
                type="button"
                @click="$emit('select-artifact', artifact)"
              >
                {{ artifact }}
              </button>
            </li>
            <li v-if="!(currentTask.artifacts || []).length">暂无产物</li>
          </ul>
        </section>

        <ArtifactPreviewPanel
          :artifact-preview="artifactPreview"
          :loading="artifactPreviewLoading"
          @copy-content="$emit('copy-artifact-content')"
          @download-artifact="$emit('download-artifact')"
          @refresh-artifact="$emit('refresh-artifact')"
        />

        <section>
          <div class="section-head compact-head">
            <h3>任务原始响应</h3>
            <button class="text-button" type="button" @click="$emit('copy-json')">复制 JSON</button>
          </div>
          <pre class="content-block">{{ prettyJson(currentTask) }}</pre>
        </section>
      </div>
    </div>

    <div v-else class="empty-state">
      还没有选中的任务。创建任务后会自动载入这里，也可以用任务 ID 手动查询。
    </div>
  </article>
</template>

<script setup>
import ArtifactPreviewPanel from './ArtifactPreviewPanel.vue';
import { formatDate, prettyJson, statusClass } from '../utils/formatters';

defineProps({
  artifactPreview: {
    type: Object,
    default: null
  },
  artifactPreviewLoading: {
    type: Boolean,
    default: false
  },
  currentTask: {
    type: Object,
    default: null
  },
  lookupId: {
    type: String,
    default: ''
  },
  selectedArtifactName: {
    type: String,
    default: ''
  },
  refreshing: {
    type: Boolean,
    default: false
  }
});

const emit = defineEmits([
  'copy-artifact-content',
  'copy-artifacts',
  'copy-json',
  'download-artifact',
  'lookup-id-change',
  'refresh-artifact',
  'refresh',
  'search',
  'select-artifact'
]);

function onLookupInput(event) {
  emit('lookup-id-change', event.target.value.trim());
}
</script>