import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import { createAgentApi } from '../services/agentApi';
import { prettyJson } from '../utils/formatters';
import {
  buildCreateTaskPayload,
  buildGitDiffPayload,
  buildMethodSourcePayload,
  createDefaultGitDiffForm,
  createDefaultMethodSourceForm,
  createDefaultTaskForm
} from '../utils/taskForms';
import { loadString, loadTaskHistory, saveString, saveTaskHistory } from '../utils/storage';

const HISTORY_STORAGE_KEY = 'api-test-agent-history';
const API_BASE_STORAGE_KEY = 'api-test-agent-api-base-url';
const TASK_POLL_INTERVAL = 3000;
const FINISHED_STATUSES = new Set(['SUCCESS', 'FAILED', 'PARTIAL_SUCCESS']);

const taskTypes = [
  { value: 'A1', label: '业务逻辑梳理' },
  { value: 'A2', label: 'Bug 风险分析' },
  { value: 'A3', label: '测试用例生成' },
  { value: 'A4', label: 'Diff 影响分析' },
  { value: 'A5', label: 'API 文档生成' }
];

const httpMethods = ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'];

const toolTabs = [
  { value: 'methodSource', label: '方法源码' },
  { value: 'gitDiff', label: 'Git Diff' }
];

export function useWorkbench() {
  const apiBaseUrl = ref(loadString(API_BASE_STORAGE_KEY, ''));
  const taskSubmitting = ref(false);
  const taskRefreshing = ref(false);
  const toolSubmitting = ref(false);
  const taskLookupId = ref('');
  const currentTask = ref(null);
  const historySearchKeyword = ref('');
  const historyStatusFilter = ref('ALL');
  const selectedArtifactName = ref('');
  const artifactPreview = ref(null);
  const artifactPreviewLoading = ref(false);
  const activeToolTab = ref('methodSource');
  const toolResult = ref(null);
  const pollTimer = ref(null);
  const feedback = reactive({ message: '', type: 'info' });

  const taskForm = reactive(createDefaultTaskForm());
  const methodSourceForm = reactive(createDefaultMethodSourceForm());
  const gitDiffForm = reactive(createDefaultGitDiffForm());
  const taskHistory = ref(loadTaskHistory(HISTORY_STORAGE_KEY));

  const historyStatuses = computed(() => {
    return Array.from(new Set(taskHistory.value.map((item) => item.status).filter(Boolean)));
  });

  const filteredTaskHistory = computed(() => {
    const keyword = historySearchKeyword.value.trim().toLowerCase();
    return taskHistory.value.filter((item) => {
      const statusMatched = historyStatusFilter.value === 'ALL' || item.status === historyStatusFilter.value;
      if (!statusMatched) {
        return false;
      }
      if (!keyword) {
        return true;
      }
      const haystack = [item.taskId, item.skillCode, item.skillName, item.prompt]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(keyword);
    });
  });

  const taskPayloadPreview = computed(() => prettyJson(buildCreateTaskPayload(taskForm)));
  const agentApi = computed(() => createAgentApi(apiBaseUrl.value.trim()));

  watch(apiBaseUrl, (value) => {
    saveString(API_BASE_STORAGE_KEY, value);
  });

  watch(
    () => currentTask.value?.status,
    (status) => {
      if (!status || FINISHED_STATUSES.has(status)) {
        stopTaskPolling(pollTimer);
        return;
      }
      startTaskPolling({ currentTask, fetchTaskById, pollTimer });
    }
  );

  onMounted(() => {
    if (taskHistory.value.length > 0) {
      taskLookupId.value = taskHistory.value[0].taskId;
    }
  });

  onBeforeUnmount(() => {
    stopTaskPolling(pollTimer);
  });

  async function submitTask() {
    taskSubmitting.value = true;
    try {
      const task = await agentApi.value.createTask(buildCreateTaskPayload(taskForm));
      currentTask.value = task;
      taskLookupId.value = task.taskId;
      updateTaskHistory(taskHistory, task);
      syncArtifactPreview(task, false);
      toolResult.value = null;
      toast(feedback, '任务已提交', 'success');
    } catch (error) {
      toast(feedback, error.message, 'error');
    } finally {
      taskSubmitting.value = false;
    }
  }

  async function fetchTaskById(taskId) {
    if (!taskId) {
      toast(feedback, '请先输入 taskId', 'error');
      return;
    }

    taskRefreshing.value = true;
    try {
      const task = await agentApi.value.getTask(taskId);
      currentTask.value = task;
      taskLookupId.value = task.taskId;
      updateTaskHistory(taskHistory, task);
      syncArtifactPreview(task, false);
    } catch (error) {
      toast(feedback, error.message, 'error');
    } finally {
      taskRefreshing.value = false;
    }
  }

  async function refreshCurrentTask() {
    if (currentTask.value) {
      await fetchTaskById(currentTask.value.taskId);
    }
  }

  async function submitMethodSource() {
    toolSubmitting.value = true;
    try {
      toolResult.value = await agentApi.value.getMethodSource(buildMethodSourcePayload(methodSourceForm));
    } catch (error) {
      toast(feedback, error.message, 'error');
    } finally {
      toolSubmitting.value = false;
    }
  }

  async function submitGitDiff() {
    toolSubmitting.value = true;
    try {
      toolResult.value = await agentApi.value.getGitDiff(buildGitDiffPayload(gitDiffForm));
    } catch (error) {
      toast(feedback, error.message, 'error');
    } finally {
      toolSubmitting.value = false;
    }
  }

  function resetTaskForm() {
    Object.assign(taskForm, createDefaultTaskForm());
  }

  function fillSampleTask() {
    Object.assign(taskForm, createDefaultTaskForm(), {
      taskType: 'A3',
      prompt: '请基于当前接口链路生成覆盖主流程、异常分支和边界输入的测试用例草稿。',
      interfaceInfo: {
        name: 'createOrder',
        path: '/api/order/create',
        method: 'POST'
      },
      entry: {
        className: 'OrderService',
        methodName: 'createOrder',
        packageName: 'com.demo.order.service',
        parameterCount: 2
      },
      enableMethodSourceQuery: true,
      enableGitDiffQuery: false
    });
  }

  function fillMethodSample() {
    Object.assign(methodSourceForm, createDefaultMethodSourceForm(), {
      className: 'AgentTaskService',
      methodName: 'createTask',
      packageName: 'com.apitestagent.service',
      parameterCount: 1,
      fileHint: 'service'
    });
  }

  function fillDiffSample() {
    Object.assign(gitDiffForm, createDefaultGitDiffForm());
  }

  function clearHistory() {
    taskHistory.value = [];
    saveTaskHistory(HISTORY_STORAGE_KEY, taskHistory.value);
    toast(feedback, '历史任务已清空', 'info');
  }

  async function copyText(value) {
    try {
      await globalThis.navigator.clipboard.writeText(value);
      toast(feedback, '已复制到剪贴板', 'success');
    } catch {
      toast(feedback, '复制失败，请手动复制', 'error');
    }
  }

  async function copyCurrentTaskArtifacts() {
    if (currentTask.value) {
      await copyText((currentTask.value.artifacts || []).join('\n'));
    }
  }

  async function copyCurrentTaskJson() {
    if (currentTask.value) {
      await copyText(prettyJson(currentTask.value));
    }
  }

  async function copyArtifactContent() {
    if (artifactPreview.value) {
      await copyText(artifactPreview.value.content || '');
    }
  }

  function downloadArtifact() {
    if (!artifactPreview.value) {
      return;
    }

    const blob = new Blob([artifactPreview.value.content || ''], {
      type: artifactPreview.value.contentType || 'text/plain;charset=utf-8'
    });
    const objectUrl = globalThis.URL.createObjectURL(blob);
    const anchor = globalThis.document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = artifactPreview.value.artifactName || 'artifact.txt';
    globalThis.document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    globalThis.URL.revokeObjectURL(objectUrl);
    toast(feedback, '产物已开始下载', 'success');
  }

  async function copyToolResult() {
    if (toolResult.value) {
      await copyText(prettyJson(toolResult.value));
    }
  }

  async function loadArtifactPreview(artifactName, forceReload) {
    if (!currentTask.value || !artifactName) {
      selectedArtifactName.value = '';
      artifactPreview.value = null;
      return;
    }
    if (!forceReload
      && artifactPreview.value
      && artifactPreview.value.taskId === currentTask.value.taskId
      && artifactPreview.value.artifactName === artifactName) {
      selectedArtifactName.value = artifactName;
      return;
    }

    selectedArtifactName.value = artifactName;
    artifactPreviewLoading.value = true;
    try {
      artifactPreview.value = await agentApi.value.getTaskArtifact(currentTask.value.taskId, artifactName);
    } catch (error) {
      artifactPreview.value = null;
      toast(feedback, error.message, 'error');
    } finally {
      artifactPreviewLoading.value = false;
    }
  }

  async function refreshArtifactPreview() {
    if (!selectedArtifactName.value) {
      return;
    }
    await loadArtifactPreview(selectedArtifactName.value, true);
  }

  function syncArtifactPreview(task, forceReload) {
    const artifacts = task?.artifacts || [];
    if (!artifacts.length) {
      selectedArtifactName.value = '';
      artifactPreview.value = null;
      return;
    }

    const nextArtifact = artifacts.includes(selectedArtifactName.value)
      ? selectedArtifactName.value
      : artifacts[0];
    loadArtifactPreview(nextArtifact, Boolean(forceReload));
  }

  return {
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
    filteredTaskHistory,
    fillDiffSample,
    fillMethodSample,
    fillSampleTask,
    gitDiffForm,
    historySearchKeyword,
    historyStatusFilter,
    historyStatuses,
    httpMethods,
    loadArtifactPreview,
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
  };
}

function updateTaskHistory(taskHistory, task) {
  const next = [task, ...taskHistory.value.filter((item) => item.taskId !== task.taskId)].slice(0, 8);
  taskHistory.value = next;
  saveTaskHistory(HISTORY_STORAGE_KEY, next);
}

function startTaskPolling(context) {
  stopTaskPolling(context.pollTimer);
  context.pollTimer.value = globalThis.setInterval(() => {
    if (!context.currentTask.value) {
      stopTaskPolling(context.pollTimer);
      return;
    }
    context.fetchTaskById(context.currentTask.value.taskId);
  }, TASK_POLL_INTERVAL);
}

function stopTaskPolling(pollTimer) {
  if (pollTimer.value) {
    globalThis.clearInterval(pollTimer.value);
    pollTimer.value = null;
  }
}

function toast(feedback, message, type = 'info') {
  feedback.message = message;
  feedback.type = type;
  globalThis.clearTimeout(toast.timer);
  toast.timer = globalThis.setTimeout(() => {
    feedback.message = '';
  }, 2400);
}

toast.timer = null;