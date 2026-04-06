<template>
  <div class="shell">
    <AppHeader v-model:api-base-url="apiBaseUrl" />

    <main class="layout">
      <section class="main-column">
        <TaskLaunchPanel
          :http-methods="httpMethods"
          :payload-preview="taskPayloadPreview"
          :submitting="taskSubmitting"
          :task-form="taskForm"
          :task-types="taskTypes"
          @copy-preview="copyText(taskPayloadPreview)"
          @fill-sample="fillSampleTask"
          @reset="resetTaskForm"
          @submit="submitTask"
        />

        <TaskResultPanel
          :artifact-preview="artifactPreview"
          :artifact-preview-loading="artifactPreviewLoading"
          :current-task="currentTask"
          :lookup-id="taskLookupId"
          :refreshing="taskRefreshing"
          :selected-artifact-name="selectedArtifactName"
          @copy-artifact-content="copyArtifactContent"
          @copy-artifacts="copyCurrentTaskArtifacts"
          @copy-json="copyCurrentTaskJson"
          @download-artifact="downloadArtifact"
          @lookup-id-change="taskLookupId = $event"
          @refresh-artifact="refreshArtifactPreview"
          @refresh="refreshCurrentTask"
          @search="fetchTaskById"
          @select-artifact="loadArtifactPreview"
        />
      </section>

      <aside class="side-column">
        <RecentTasksPanel
          :available-statuses="historyStatuses"
          :filtered-task-history="filteredTaskHistory"
          :search-keyword="historySearchKeyword"
          :status-filter="historyStatusFilter"
          :task-history="taskHistory"
          @clear="clearHistory"
          @search-change="historySearchKeyword = $event"
          @select="fetchTaskById"
          @status-change="historyStatusFilter = $event"
        />

        <ToolPanel
          :active-tool-tab="activeToolTab"
          :git-diff-form="gitDiffForm"
          :method-source-form="methodSourceForm"
          :result="toolResult"
          :submitting="toolSubmitting"
          :tool-tabs="toolTabs"
          @copy-result="copyToolResult"
          @fill-diff-sample="fillDiffSample"
          @fill-method-sample="fillMethodSample"
          @submit-git-diff="submitGitDiff"
          @submit-method-source="submitMethodSource"
          @tab-change="activeToolTab = $event"
        />
      </aside>
    </main>

    <ToastMessage :message="feedback.message" :type="feedback.type" />
  </div>
</template>

<script setup>
import AppHeader from './components/AppHeader.vue';
import RecentTasksPanel from './components/RecentTasksPanel.vue';
import TaskLaunchPanel from './components/TaskLaunchPanel.vue';
import TaskResultPanel from './components/TaskResultPanel.vue';
import ToastMessage from './components/ToastMessage.vue';
import ToolPanel from './components/ToolPanel.vue';
import { useWorkbench } from './composables/useWorkbench';

const {
  activeToolTab,
  apiBaseUrl,
  artifactPreview,
  artifactPreviewLoading,
  clearHistory,
  copyArtifactContent,
  copyCurrentTaskArtifacts,
  copyCurrentTaskJson,
  copyText,
  copyToolResult,
  currentTask,
  downloadArtifact,
  feedback,
  fetchTaskById,
  fillDiffSample,
  fillMethodSample,
  fillSampleTask,
  filteredTaskHistory,
  gitDiffForm,
  historySearchKeyword,
  historyStatusFilter,
  historyStatuses,
  httpMethods,
  methodSourceForm,
  refreshCurrentTask,
  refreshArtifactPreview,
  resetTaskForm,
  selectedArtifactName,
  submitGitDiff,
  submitMethodSource,
  submitTask,
  taskForm,
  taskHistory,
  taskLookupId,
  taskPayloadPreview,
  taskRefreshing,
  taskSubmitting,
  taskTypes,
  toolResult,
  toolSubmitting,
  toolTabs
} = useWorkbench();
</script>