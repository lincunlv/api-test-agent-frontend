import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue';
import { createAgentApi } from '../services/agentApi';
import { prettyJson } from '../utils/formatters';
import { loadJsonArray, loadString, saveJsonArray, saveString } from '../utils/storage';

const API_BASE_STORAGE_KEY = 'api-test-agent-api-base-url';
const RUN_HISTORY_STORAGE_KEY = 'api-test-agent-run-history';
const PROJECT_PROFILE_STORAGE_KEY = 'api-test-agent-project-profiles';
const TASK_POLL_INTERVAL = 3000;
const FINISHED_STATUSES = new Set(['SUCCESS', 'FAILED', 'PARTIAL_SUCCESS']);

const DEFAULT_PROJECT_PROFILES = [
  {
    id: 'api-test-agent',
    label: 'api-test-agent',
    description: '默认后端仓库，当前前端主流程以它为基准。',
    repositoryName: 'api-test-agent',
    repositoryPath: 'g:/api-test-agent-service/api-test-agent',
    defaultPathspecsText: 'src/main/java,src/test/java'
  }
];

const pipelineSkills = [
  { value: 'A1', label: '业务逻辑梳理' },
  { value: 'A2', label: '风险分析' },
  { value: 'A3', label: '测试用例' },
  { value: 'A4', label: 'Diff 回归' },
  { value: 'A5', label: '接口文档' }
];

export function useWorkbench() {
  const apiBaseUrl = ref(loadString(API_BASE_STORAGE_KEY, ''));
  const projectProfiles = ref(loadProjectProfiles());
  const runHistory = ref(loadJsonArray(RUN_HISTORY_STORAGE_KEY).map(normalizeRunRecord));
  const diffLoading = ref(false);
  const gitHistoryLoading = ref(false);
  const pipelineSubmitting = ref(false);
  const runRefreshing = ref(false);
  const artifactPreviewLoading = ref(false);
  const diffPreview = ref(null);
  const gitHistory = ref(null);
  const artifactPreview = ref(null);
  const selectedArtifactName = ref('');
  const selectedRunId = ref('');
  const selectedSkillCode = ref('A1');
  const runSearchKeyword = ref('');
  const projectEditorMode = ref('edit');
  const pollTimer = ref(null);
  const preserveProjectCompareSelection = ref(false);
  const feedback = reactive({ message: '', type: 'info' });

  const workflowForm = reactive(createDefaultWorkflowForm(projectProfiles.value[0]));
  const interfaceForm = reactive(createDefaultInterfaceForm());
  const projectDraft = reactive(createProjectDraft(projectProfiles.value[0]));
  const gitHistoryForm = reactive({
    searchQuery: '',
    pageNumber: 0,
    pageSize: 20
  });

  const agentApi = computed(() => createAgentApi(apiBaseUrl.value.trim()));
  const activeProject = computed(() => {
    return projectProfiles.value.find((item) => item.id === workflowForm.projectId) || projectProfiles.value[0] || null;
  });
  const activeRun = computed(() => {
    return runHistory.value.find((item) => item.id === selectedRunId.value) || null;
  });
  const selectedSkillMeta = computed(() => {
    return pipelineSkills.find((item) => item.value === selectedSkillCode.value) || pipelineSkills[0];
  });
  const selectedTask = computed(() => {
    return activeRun.value ? activeRun.value.tasks[selectedSkillCode.value] || null : null;
  });
  const interfaceCandidates = computed(() => normalizeInterfaceCandidates(diffPreview.value));
  const filteredRunHistory = computed(() => {
    const keyword = runSearchKeyword.value.trim().toLowerCase();
    return runHistory.value.filter((run) => {
      if (!keyword) {
        return true;
      }
      const haystack = [
        run.id,
        run.projectLabel,
        run.baseRef,
        run.headRef,
        run.interfaceSnapshot.name,
        run.interfaceSnapshot.path,
        Object.keys(run.tasks || {}).join(' ')
      ].join(' ').toLowerCase();
      return haystack.includes(keyword);
    });
  });
  const groupedRunHistory = computed(() => {
    const groups = [];
    const groupMap = {};
    filteredRunHistory.value.forEach((run) => {
      const key = run.projectId || 'unknown';
      if (!groupMap[key]) {
        groupMap[key] = {
          key,
          label: run.projectLabel || key,
          items: []
        };
        groups.push(groupMap[key]);
      }
      groupMap[key].items.push(run);
    });
    return groups;
  });
  const compareLabel = computed(() => {
    if (workflowForm.useStagedDiff) {
      return 'Staged Diff';
    }
    return `${workflowForm.baseRef || 'HEAD~1'}..${workflowForm.headRef || 'HEAD'}`;
  });
  const diffRequestPreview = computed(() => prettyJson(buildDiffRequest(workflowForm, activeProject.value)));
  const taskPayloadPreview = computed(() => prettyJson(buildTaskPayload({
    skillCode: selectedSkillCode.value,
    project: activeProject.value,
    workflowForm,
    interfaceForm
  })));
  const branchOptions = computed(() => {
    return (gitHistory.value?.refs || []).filter((item) => item.type === 'BRANCH');
  });
  const tagOptions = computed(() => {
    return (gitHistory.value?.refs || []).filter((item) => item.type === 'TAG');
  });
  const commitOptions = computed(() => {
    return gitHistory.value?.commits || [];
  });
  const gitHistorySummary = computed(() => {
    return {
      totalCount: gitHistory.value?.totalCount || 0,
      pageNumber: gitHistory.value?.pageNumber || 0,
      pageSize: gitHistory.value?.pageSize || gitHistoryForm.pageSize,
      hasNextPage: Boolean(gitHistory.value?.hasNextPage)
    };
  });

  watch(apiBaseUrl, (value) => {
    saveString(API_BASE_STORAGE_KEY, value);
  });

  watch(projectProfiles, (value) => {
    saveJsonArray(PROJECT_PROFILE_STORAGE_KEY, value);
  }, { deep: true });

  watch(runHistory, (value) => {
    saveJsonArray(RUN_HISTORY_STORAGE_KEY, value);
  }, { deep: true });

  watch(
    () => workflowForm.projectId,
    () => {
      if (!activeProject.value) {
        return;
      }
      gitHistoryForm.pageNumber = 0;
      gitHistoryForm.searchQuery = '';
      workflowForm.pathspecsText = activeProject.value.defaultPathspecsText;
      syncProjectDraft(activeProject.value, projectDraft);
      fetchGitHistory(false, !preserveProjectCompareSelection.value);
      preserveProjectCompareSelection.value = false;
    }
  );

  watch(
    () => {
      const run = activeRun.value;
      if (!run) {
        return '';
      }
      return Object.values(run.tasks || {}).map((task) => `${task.taskId || ''}:${task.status || ''}`).join('|');
    },
    () => {
      if (activeRun.value && hasPendingTasks(activeRun.value)) {
        startRunPolling(refreshActiveRun, pollTimer);
      } else {
        stopRunPolling(pollTimer);
      }
    }
  );

  watch(
    () => {
      const task = selectedTask.value;
      return task ? `${task.taskId}|${(task.artifacts || []).join(',')}` : '';
    },
    () => {
      syncArtifactPreview(selectedTask.value, false, selectedArtifactName, artifactPreview, loadArtifactPreview);
    }
  );

  onBeforeUnmount(() => {
    stopRunPolling(pollTimer);
  });

  if (runHistory.value.length > 0) {
    selectRun(runHistory.value[0].id);
  }
  syncProjectDraft(activeProject.value, projectDraft);
  fetchGitHistory(false, true);

  async function fetchGitHistory(showToast = true, resetCompareRefs = false) {
    if (!activeProject.value) {
      return;
    }
    gitHistoryLoading.value = true;
    try {
      const history = await agentApi.value.getGitHistory({
        repositoryPath: activeProject.value.repositoryPath,
        ref: workflowForm.headRef || undefined,
        searchQuery: gitHistoryForm.searchQuery || undefined,
        pageNumber: gitHistoryForm.pageNumber,
        maxCount: gitHistoryForm.pageSize
      });
      gitHistory.value = history;
      applyGitHistoryDefaults(history, workflowForm, resetCompareRefs);
      if (showToast) {
        toast(feedback, 'Git 提交历史已刷新', 'success');
      }
    } catch (error) {
      if (showToast) {
        toast(feedback, error.message, 'error');
      }
    } finally {
      gitHistoryLoading.value = false;
    }
  }

  async function searchGitHistory() {
    gitHistoryForm.pageNumber = 0;
    await fetchGitHistory(true, false);
  }

  async function goToNextHistoryPage() {
    if (!gitHistorySummary.value.hasNextPage) {
      return;
    }
    gitHistoryForm.pageNumber += 1;
    await fetchGitHistory(false, false);
  }

  async function goToPreviousHistoryPage() {
    if (gitHistoryForm.pageNumber <= 0) {
      return;
    }
    gitHistoryForm.pageNumber -= 1;
    await fetchGitHistory(false, false);
  }

  async function updateGitHistoryPageSize(pageSize) {
    gitHistoryForm.pageSize = Number(pageSize);
    gitHistoryForm.pageNumber = 0;
    await fetchGitHistory(false, false);
  }

  async function fetchDiffPreview() {
    if (!activeProject.value) {
      toast(feedback, '请先选择项目配置', 'error');
      return;
    }
    diffLoading.value = true;
    try {
      const diff = await agentApi.value.getGitDiff(buildDiffRequest(workflowForm, activeProject.value));
      diffPreview.value = diff;
      selectedRunId.value = '';
      selectedSkillCode.value = 'A1';
      hydrateInterfaceFromDiff(diff, interfaceForm, selectInterfaceCandidate);
      artifactPreview.value = null;
      selectedArtifactName.value = '';
      toast(feedback, '代码差异已加载', 'success');
    } catch (error) {
      toast(feedback, error.message, 'error');
    } finally {
      diffLoading.value = false;
    }
  }

  async function createPipelineRun() {
    if (!activeProject.value) {
      toast(feedback, '请先完成项目配置', 'error');
      return;
    }
    if (!diffPreview.value) {
      await fetchDiffPreview();
      if (!diffPreview.value) {
        return;
      }
    }

    pipelineSubmitting.value = true;
    const run = createRunRecord({
      project: activeProject.value,
      workflowForm,
      interfaceForm,
      diffPreview: diffPreview.value
    });
    upsertRun(runHistory, run);
    selectedRunId.value = run.id;
    selectedSkillCode.value = 'A1';

    try {
      const results = await Promise.all(pipelineSkills.map(async (skill) => {
        try {
          const task = await agentApi.value.createTask(buildTaskPayload({
            skillCode: skill.value,
            project: activeProject.value,
            workflowForm,
            interfaceForm
          }));
          return {
            skillCode: skill.value,
            task
          };
        } catch (error) {
          return {
            skillCode: skill.value,
            error
          };
        }
      }));

      const failedSkills = [];
      results.forEach((result) => {
        if (result.task) {
          run.tasks[result.skillCode] = result.task;
        } else {
          failedSkills.push(`${result.skillCode}: ${result.error.message}`);
        }
      });
      run.updatedAt = new Date().toISOString();
      upsertRun(runHistory, run);
      diffPreview.value = run.diffSummary;

      if (failedSkills.length) {
        toast(feedback, `批量发起部分失败: ${failedSkills.join('；')}`, 'error');
      } else {
        toast(feedback, 'A1-A5 任务已全部发起', 'success');
      }
    } catch (error) {
      run.updatedAt = new Date().toISOString();
      upsertRun(runHistory, run);
      toast(feedback, `批量发起失败: ${error.message}`, 'error');
    } finally {
      pipelineSubmitting.value = false;
    }
  }

  async function refreshActiveRun(showToast = true) {
    if (!activeRun.value) {
      return;
    }
    const taskEntries = Object.entries(activeRun.value?.tasks || {}).filter(([, task]) => task?.taskId);
    if (!taskEntries.length) {
      return;
    }
    runRefreshing.value = true;
    try {
      const refreshedEntries = await Promise.all(taskEntries.map(async (entry) => {
        const skillCode = entry[0];
        const task = entry[1];
        return [skillCode, await agentApi.value.getTask(task.taskId)];
      }));
      const nextRun = {
        ...activeRun.value,
        tasks: {
          ...activeRun.value.tasks,
          ...Object.fromEntries(refreshedEntries)
        },
        updatedAt: new Date().toISOString()
      };
      upsertRun(runHistory, nextRun);
      diffPreview.value = nextRun.diffSummary;
      if (showToast) {
        toast(feedback, '历史运行已刷新', 'success');
      }
    } catch (error) {
      if (showToast) {
        toast(feedback, error.message, 'error');
      }
    } finally {
      runRefreshing.value = false;
    }
  }

  async function refreshSelectedTask() {
    if (!selectedTask.value || !activeRun.value) {
      return;
    }
    runRefreshing.value = true;
    try {
      const task = await agentApi.value.getTask(selectedTask.value.taskId);
      const nextRun = {
        ...activeRun.value,
        tasks: {
          ...activeRun.value.tasks,
          [selectedSkillCode.value]: task
        },
        updatedAt: new Date().toISOString()
      };
      upsertRun(runHistory, nextRun);
      toast(feedback, '当前任务已刷新', 'success');
    } catch (error) {
      toast(feedback, error.message, 'error');
    } finally {
      runRefreshing.value = false;
    }
  }

  function applyComparePreset(baseRef, headRef) {
    workflowForm.useStagedDiff = false;
    workflowForm.baseRef = baseRef;
    workflowForm.headRef = headRef;
  }

  function applyHeadSelection(value) {
    if (!value) {
      return;
    }
    workflowForm.headRef = value;
  }

  function applyBaseSelection(value) {
    if (!value) {
      return;
    }
    workflowForm.baseRef = value;
  }

  function selectInterfaceCandidate(candidate) {
    interfaceForm.candidateKey = candidate.key;
    interfaceForm.name = candidate.name;
    interfaceForm.path = candidate.path;
    interfaceForm.method = candidate.method;
    interfaceForm.className = candidate.className;
    interfaceForm.methodName = candidate.methodName;
    interfaceForm.packageName = candidate.packageName;
    interfaceForm.parameterCount = candidate.parameterCount;
  }

  function clearInterfaceSelection() {
    Object.assign(interfaceForm, createDefaultInterfaceForm());
  }

  function selectRun(runId) {
    const run = runHistory.value.find((item) => item.id === runId);
    if (!run) {
      return;
    }
    preserveProjectCompareSelection.value = true;
    selectedRunId.value = run.id;
    diffPreview.value = run.diffSummary;
    hydrateWorkflowFromRun(run, workflowForm, interfaceForm);
    ensureSelectedSkill(run, selectedSkillCode);
    syncArtifactPreview(run.tasks[selectedSkillCode.value], false, selectedArtifactName, artifactPreview, loadArtifactPreview);
  }

  function clearRunHistory() {
    runHistory.value = [];
    selectedRunId.value = '';
    selectedSkillCode.value = 'A1';
    artifactPreview.value = null;
    selectedArtifactName.value = '';
    toast(feedback, '历史测试运行已清空', 'info');
  }

  function createEmptyProject() {
    projectEditorMode.value = 'create';
    syncProjectDraft({
      id: '',
      label: '',
      description: '',
      repositoryName: '',
      repositoryPath: '',
      defaultPathspecsText: 'src/main/java,src/test/java'
    }, projectDraft);
  }

  function editActiveProject() {
    if (!activeProject.value) {
      return;
    }
    projectEditorMode.value = 'edit';
    syncProjectDraft(activeProject.value, projectDraft);
  }

  function saveProjectProfile() {
    const normalized = normalizeProjectProfile(projectDraft);
    if (!normalized.id || !normalized.label || !normalized.repositoryPath) {
      toast(feedback, '项目 ID、项目名称、仓库路径不能为空', 'error');
      return;
    }
    const nextProfiles = [normalized].concat(projectProfiles.value.filter((item) => item.id !== normalized.id));
    projectProfiles.value = dedupeProjectProfiles(nextProfiles);
    workflowForm.projectId = normalized.id;
    projectEditorMode.value = 'edit';
    toast(feedback, '项目配置已保存', 'success');
  }

  function deleteActiveProject() {
    if (!activeProject.value || activeProject.value.id === DEFAULT_PROJECT_PROFILES[0].id) {
      toast(feedback, '默认项目不允许删除', 'error');
      return;
    }
    projectProfiles.value = projectProfiles.value.filter((item) => item.id !== activeProject.value.id);
    workflowForm.projectId = projectProfiles.value[0].id;
    toast(feedback, '项目配置已删除', 'info');
  }

  async function loadArtifactPreview(artifactName, forceReload) {
    if (!selectedTask.value || !artifactName) {
      selectedArtifactName.value = '';
      artifactPreview.value = null;
      return;
    }
    if (!forceReload
      && artifactPreview.value
      && artifactPreview.value.taskId === selectedTask.value.taskId
      && artifactPreview.value.artifactName === artifactName) {
      selectedArtifactName.value = artifactName;
      return;
    }
    artifactPreviewLoading.value = true;
    selectedArtifactName.value = artifactName;
    try {
      artifactPreview.value = await agentApi.value.getTaskArtifact(selectedTask.value.taskId, artifactName);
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

  async function copyText(value) {
    try {
      await globalThis.navigator.clipboard.writeText(value);
      toast(feedback, '已复制到剪贴板', 'success');
    } catch (error) {
      console.error(error);
      toast(feedback, '复制失败，请手动复制', 'error');
    }
  }

  async function copyArtifactContent() {
    if (artifactPreview.value) {
      await copyText(artifactPreview.value.content || '');
    }
  }

  async function copySelectedTaskJson() {
    if (selectedTask.value) {
      await copyText(prettyJson(selectedTask.value));
    }
  }

  async function copyDiffOutput() {
    if (diffPreview.value) {
      await copyText(diffPreview.value.diffOutput || '');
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

  function getRunStatus(run) {
    const statuses = Object.values(run.tasks || {}).map((task) => task.status).filter(Boolean);
    if (!statuses.length) {
      return 'PENDING';
    }
    if (statuses.includes('FAILED')) {
      return 'FAILED';
    }
    if (statuses.includes('RUNNING') || statuses.includes('PENDING')) {
      return 'RUNNING';
    }
    if (statuses.length === pipelineSkills.length && statuses.every((status) => status === 'SUCCESS')) {
      return 'SUCCESS';
    }
    return 'PARTIAL_SUCCESS';
  }

  return {
    activeProject,
    activeRun,
    apiBaseUrl,
    applyBaseSelection,
    applyComparePreset,
    applyHeadSelection,
    artifactPreview,
    artifactPreviewLoading,
    branchOptions,
    clearInterfaceSelection,
    clearRunHistory,
    commitOptions,
    compareLabel,
    copyArtifactContent,
    copyDiffOutput,
    copySelectedTaskJson,
    copyText,
    createEmptyProject,
    createPipelineRun,
    deleteActiveProject,
    diffLoading,
    diffPreview,
    diffRequestPreview,
    downloadArtifact,
    editActiveProject,
    feedback,
    fetchDiffPreview,
    fetchGitHistory,
    gitHistoryForm,
    filteredRunHistory,
    getRunStats,
    getRunStatus,
    gitHistory,
    gitHistoryLoading,
    gitHistorySummary,
    goToNextHistoryPage,
    goToPreviousHistoryPage,
    groupedRunHistory,
    interfaceCandidates,
    interfaceForm,
    loadArtifactPreview,
    pipelineSkills,
    pipelineSubmitting,
    projectDraft,
    projectEditorMode,
    projectProfiles,
    refreshActiveRun,
    refreshArtifactPreview,
    refreshSelectedTask,
    runHistory,
    runRefreshing,
    runSearchKeyword,
    saveProjectProfile,
    searchGitHistory,
    selectInterfaceCandidate,
    selectedArtifactName,
    selectedRunId,
    selectedSkillCode,
    selectedSkillMeta,
    selectedTask,
    selectRun,
    tagOptions,
    taskPayloadPreview,
    updateGitHistoryPageSize,
    workflowForm
  };
}

function createDefaultWorkflowForm(project) {
  return {
    projectId: project.id,
    baseRef: 'HEAD~1',
    headRef: 'HEAD',
    useStagedDiff: false,
    pathspecsText: project.defaultPathspecsText,
    maxCharacters: 24000
  };
}

function createDefaultInterfaceForm() {
  return {
    candidateKey: '',
    name: '',
    path: '',
    method: 'POST',
    className: '',
    methodName: '',
    packageName: '',
    parameterCount: 1
  };
}

function createProjectDraft(project) {
  return {
    id: project.id,
    label: project.label,
    description: project.description,
    repositoryName: project.repositoryName,
    repositoryPath: project.repositoryPath,
    defaultPathspecsText: project.defaultPathspecsText
  };
}

function buildDiffRequest(workflowForm, project) {
  return deepTrim({
    repositoryPath: project ? project.repositoryPath : undefined,
    diffRange: workflowForm.useStagedDiff ? undefined : `${workflowForm.baseRef}..${workflowForm.headRef}`,
    cached: workflowForm.useStagedDiff,
    maxCharacters: normalizeNumber(workflowForm.maxCharacters) || 24000,
    pathspecs: parseCommaList(workflowForm.pathspecsText)
  });
}

function buildTaskPayload(context) {
  const interfaceLabel = resolveInterfaceLabel(context.interfaceForm);
  const promptMap = {
    A1: interfaceLabel
      ? `请基于 ${interfaceLabel} 接口分析调用链路、关键判断与输出结构`
      : '请基于当前代码 diff 分析受影响逻辑、调用链路、关键判断与输出结构',
    A2: interfaceLabel
      ? `请基于 ${interfaceLabel} 接口分析可能缺陷、边界场景与风险点`
      : '请基于当前代码 diff 分析可能缺陷、边界场景、回归风险与观测点',
    A3: interfaceLabel
      ? `请基于 ${interfaceLabel} 接口生成测试用例，覆盖正常、异常与边界场景`
      : '请基于当前代码 diff 生成测试用例，覆盖正常、异常、边界与回归场景',
    A4: interfaceLabel
      ? `请基于当前代码 diff 识别直接影响接口、间接受影响接口，并为 ${interfaceLabel} 生成增量回归方案和关联接口测试用例`
      : '请基于当前代码 diff 识别直接影响接口、间接受影响接口，并生成增量回归方案和关联接口测试用例',
    A5: interfaceLabel
      ? `请基于 ${interfaceLabel} 接口生成接口说明、请求响应字段说明和使用示例`
      : '请基于当前代码 diff 归纳接口说明、请求响应字段变化、兼容性影响和使用示例'
  };
  const chainData = {
    repository: {
      name: context.project ? context.project.repositoryName : undefined,
      branch: context.workflowForm.headRef || 'HEAD'
    }
  };
  if (hasInterfaceContext(context.interfaceForm)) {
    chainData.interface = {
      name: context.interfaceForm.name,
      path: context.interfaceForm.path,
      method: context.interfaceForm.method
    };
  }
  if (hasEntryContext(context.interfaceForm)) {
    chainData.entry = {
      class_name: context.interfaceForm.className,
      method_name: context.interfaceForm.methodName,
      package_name: context.interfaceForm.packageName,
      parameter_count: normalizeNumber(context.interfaceForm.parameterCount)
    };
  }
  return deepTrim({
    taskType: context.skillCode,
    prompt: promptMap[context.skillCode],
    chainData,
    options: {
      rendererMode: 'llm',
      gitDiffQuery: buildDiffRequest(context.workflowForm, context.project)
    }
  });
}

function resolveInterfaceLabel(interfaceForm) {
  return interfaceForm.name || interfaceForm.path || '';
}

function hasInterfaceContext(interfaceForm) {
  return Boolean(interfaceForm.name || interfaceForm.path);
}

function hasEntryContext(interfaceForm) {
  return Boolean(interfaceForm.className || interfaceForm.methodName || interfaceForm.packageName);
}

function normalizeInterfaceCandidates(diff) {
  return (diff?.relatedInterfaces || []).map((item, index) => {
    return {
      key: `${item.path || item.handlerMethod || 'candidate'}-${index}`,
      name: item.handlerMethod || item.path || 'unknownHandler',
      path: item.path || '',
      method: item.httpMethod || 'POST',
      className: item.controllerClass || '',
      methodName: item.handlerMethod || '',
      packageName: inferPackageName(item.sourceFile),
      parameterCount: 1,
      relationType: item.relationType || 'INDIRECT',
      evidence: item.evidence || '未提供证据',
      sourceFile: item.sourceFile || ''
    };
  });
}

function inferPackageName(sourceFile) {
  if (!sourceFile?.includes('src/main/java/')) {
    return '';
  }
  const relative = sourceFile.split('src/main/java/')[1].replace(/\.java$/, '');
  const segments = relative.split('/');
  segments.pop();
  return segments.join('.');
}

function createRunRecord(context) {
  return normalizeRunRecord({
    id: createRunId(),
    projectId: context.project.id,
    projectLabel: context.project.label,
    baseRef: context.workflowForm.baseRef,
    headRef: context.workflowForm.headRef,
    useStagedDiff: Boolean(context.workflowForm.useStagedDiff),
    pathspecsText: context.workflowForm.pathspecsText,
    maxCharacters: normalizeNumber(context.workflowForm.maxCharacters) || 24000,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    interfaceSnapshot: {
      candidateKey: context.interfaceForm.candidateKey,
      name: context.interfaceForm.name,
      path: context.interfaceForm.path,
      method: context.interfaceForm.method,
      className: context.interfaceForm.className,
      methodName: context.interfaceForm.methodName,
      packageName: context.interfaceForm.packageName,
      parameterCount: normalizeNumber(context.interfaceForm.parameterCount) || 1
    },
    diffSummary: {
      repositoryPath: context.diffPreview.repositoryPath,
      diffRange: context.diffPreview.diffRange,
      cached: context.diffPreview.cached,
      truncated: context.diffPreview.truncated,
      changedFiles: context.diffPreview.changedFiles || [],
      changedClasses: context.diffPreview.changedClasses || [],
      changedMethods: context.diffPreview.changedMethods || [],
      relatedInterfaces: context.diffPreview.relatedInterfaces || [],
      diffOutput: context.diffPreview.diffOutput || ''
    },
    tasks: {}
  });
}

function normalizeRunRecord(run) {
  const fallbackProject = DEFAULT_PROJECT_PROFILES[0];
  const diffSummary = normalizeDiffSummary(run.diffSummary, fallbackProject);
  return {
    id: run.id,
    projectId: run.projectId || fallbackProject.id,
    projectLabel: run.projectLabel || fallbackProject.label,
    baseRef: run.baseRef || 'HEAD~1',
    headRef: run.headRef || 'HEAD',
    useStagedDiff: Boolean(run.useStagedDiff),
    pathspecsText: run.pathspecsText || fallbackProject.defaultPathspecsText,
    maxCharacters: normalizeNumber(run.maxCharacters) || 24000,
    createdAt: run.createdAt || new Date().toISOString(),
    updatedAt: run.updatedAt || run.createdAt || new Date().toISOString(),
    interfaceSnapshot: normalizeInterfaceSnapshot(run.interfaceSnapshot),
    diffSummary,
    tasks: run.tasks || {}
  };
}

function normalizeInterfaceSnapshot(interfaceSnapshot) {
  if (!interfaceSnapshot) {
    return createDefaultInterfaceForm();
  }
  return {
    ...createDefaultInterfaceForm(),
    ...interfaceSnapshot
  };
}

function normalizeDiffSummary(diffSummary, fallbackProject) {
  return {
    repositoryPath: diffSummary?.repositoryPath || fallbackProject.repositoryPath,
    diffRange: diffSummary?.diffRange || '',
    cached: Boolean(diffSummary?.cached),
    truncated: Boolean(diffSummary?.truncated),
    changedFiles: diffSummary?.changedFiles || [],
    changedClasses: diffSummary?.changedClasses || [],
    changedMethods: diffSummary?.changedMethods || [],
    relatedInterfaces: diffSummary?.relatedInterfaces || [],
    diffOutput: diffSummary?.diffOutput || ''
  };
}

function loadProjectProfiles() {
  const stored = loadJsonArray(PROJECT_PROFILE_STORAGE_KEY).map(normalizeProjectProfile);
  return dedupeProjectProfiles(DEFAULT_PROJECT_PROFILES.concat(stored));
}

function dedupeProjectProfiles(profiles) {
  const result = [];
  const seen = {};
  profiles.forEach((profile) => {
    const normalized = normalizeProjectProfile(profile);
    if (!normalized.id || seen[normalized.id]) {
      return;
    }
    seen[normalized.id] = true;
    result.push(normalized);
  });
  return result;
}

function normalizeProjectProfile(profile) {
  return {
    id: String(profile.id || '').trim(),
    label: String(profile.label || '').trim(),
    description: String(profile.description || '').trim(),
    repositoryName: String(profile.repositoryName || profile.label || '').trim(),
    repositoryPath: String(profile.repositoryPath || '').trim(),
    defaultPathspecsText: String(profile.defaultPathspecsText || 'src/main/java,src/test/java').trim()
  };
}

function syncProjectDraft(project, draft) {
  draft.id = project ? project.id : '';
  draft.label = project ? project.label : '';
  draft.description = project ? project.description : '';
  draft.repositoryName = project ? project.repositoryName : '';
  draft.repositoryPath = project ? project.repositoryPath : '';
  draft.defaultPathspecsText = project ? project.defaultPathspecsText : 'src/main/java,src/test/java';
}

function applyGitHistoryDefaults(history, workflowForm, resetCompareRefs) {
  if (!history) {
    return;
  }
  if (resetCompareRefs) {
    workflowForm.headRef = history.currentBranch || 'HEAD';
    workflowForm.baseRef = history.commits && history.commits.length > 1 ? history.commits[1].hash : 'HEAD~1';
    return;
  }
  if (!workflowForm.headRef) {
    workflowForm.headRef = history.currentBranch || 'HEAD';
  }
  if (!workflowForm.baseRef) {
    workflowForm.baseRef = history.commits && history.commits.length > 1 ? history.commits[1].hash : 'HEAD~1';
  }
}

function hydrateInterfaceFromDiff(diff, interfaceForm, selectInterfaceCandidate) {
  const candidates = normalizeInterfaceCandidates(diff);
  if (candidates.length > 0) {
    selectInterfaceCandidate(candidates[0]);
    return;
  }
  Object.assign(interfaceForm, createDefaultInterfaceForm(), {
    name: '',
    path: '',
    method: 'POST'
  });
}

function hydrateWorkflowFromRun(run, workflowForm, interfaceForm) {
  workflowForm.projectId = run.projectId;
  workflowForm.baseRef = run.baseRef;
  workflowForm.headRef = run.headRef;
  workflowForm.useStagedDiff = run.useStagedDiff;
  workflowForm.pathspecsText = run.pathspecsText;
  workflowForm.maxCharacters = run.maxCharacters;
  Object.assign(interfaceForm, createDefaultInterfaceForm(), run.interfaceSnapshot);
}

function ensureSelectedSkill(run, selectedSkillCode) {
  if (run.tasks[selectedSkillCode.value]) {
    return;
  }
  const nextSkill = pipelineSkills.find((skill) => run.tasks[skill.value]);
  selectedSkillCode.value = nextSkill ? nextSkill.value : 'A1';
}

function syncArtifactPreview(task, forceReload, selectedArtifactName, artifactPreview, loadArtifactPreview) {
  const artifacts = task?.artifacts || [];
  if (!artifacts.length) {
    artifactPreview.value = null;
    selectedArtifactName.value = '';
    return;
  }
  const nextArtifact = artifacts.includes(selectedArtifactName.value) ? selectedArtifactName.value : artifacts[0];
  loadArtifactPreview(nextArtifact, Boolean(forceReload));
}

function upsertRun(runHistory, run) {
  const nextRuns = [run].concat(runHistory.value.filter((item) => item.id !== run.id)).slice(0, 16);
  runHistory.value = nextRuns.map(normalizeRunRecord);
}

function hasPendingTasks(run) {
  return Object.values(run.tasks || {}).some((task) => task?.taskId && !FINISHED_STATUSES.has(task.status));
}

function getRunStats(run) {
  const tasks = Object.values(run.tasks || {});
  return {
    created: tasks.length,
    completed: tasks.filter((task) => FINISHED_STATUSES.has(task.status)).length,
    failed: tasks.filter((task) => task.status === 'FAILED').length,
    changedFiles: (run.diffSummary.changedFiles || []).length
  };
}

function parseCommaList(value) {
  return String(value || '').split(',').map((item) => item.trim()).filter(Boolean);
}

function normalizeNumber(value) {
  return Number.isFinite(Number(value)) ? Number(value) : undefined;
}

function deepTrim(value) {
  if (Array.isArray(value)) {
    return value.map(deepTrim).filter((item) => item !== undefined);
  }
  if (value && typeof value === 'object') {
    return Object.entries(value).reduce((result, entry) => {
      const nextValue = deepTrim(entry[1]);
      if (nextValue !== undefined) {
        result[entry[0]] = nextValue;
      }
      return result;
    }, {});
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed || undefined;
  }
  return value === null ? undefined : value;
}

function startRunPolling(refreshActiveRun, pollTimer) {
  stopRunPolling(pollTimer);
  pollTimer.value = globalThis.setInterval(() => {
    refreshActiveRun(false);
  }, TASK_POLL_INTERVAL);
}

function stopRunPolling(pollTimer) {
  if (pollTimer.value) {
    globalThis.clearInterval(pollTimer.value);
    pollTimer.value = null;
  }
}

function toast(feedback, message, type) {
  feedback.message = message;
  feedback.type = type || 'info';
  globalThis.clearTimeout(toast.timer);
  toast.timer = globalThis.setTimeout(() => {
    feedback.message = '';
  }, 2400);
}

function createRunId() {
  if (globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return `run-${Date.now()}`;
}

toast.timer = null;