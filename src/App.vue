<template>
  <div class="shell">
    <AppHeader v-model:api-base-url="apiBaseUrl" />

    <main class="workflow-layout">
      <section class="workflow-main-column">
        <article class="card workflow-hero-card">
          <div class="section-head">
            <div>
              <p class="section-kicker">Project</p>
              <h2>项目配置与提交范围</h2>
            </div>
            <div class="toolbar compact-toolbar">
              <button class="ghost-button" type="button" @click="createEmptyProject">新增项目</button>
              <button class="ghost-button" :disabled="!activeProject" type="button" @click="editActiveProject">编辑当前项目</button>
            </div>
          </div>

          <div class="grid grid-2 workflow-config-grid">
            <section class="subsection">
              <div class="subsection-head">
                <h3>当前项目</h3>
                <p>支持持久化项目 profile，当前默认仍是 api-test-agent。</p>
              </div>

              <div class="grid grid-2">
                <label class="field">
                  <span>项目</span>
                  <select v-model="workflowForm.projectId">
                    <option v-for="project in projectProfiles" :key="project.id" :value="project.id">
                      {{ project.label }}
                    </option>
                  </select>
                </label>

                <div class="metric-card compare-summary-card">
                  <div class="metric-label">当前仓库</div>
                  <strong>{{ activeProject?.repositoryPath || '-' }}</strong>
                  <span class="inline-note">{{ activeProject?.description || '未设置描述' }}</span>
                </div>
              </div>

              <details class="advanced-panel project-editor-panel" open>
                <summary>{{ projectEditorMode === 'create' ? '新增项目配置' : '编辑项目配置' }}</summary>
                <div class="advanced-content grid grid-2">
                  <label class="field">
                    <span>项目 ID</span>
                    <input v-model.trim="projectDraft.id" placeholder="api-test-agent" />
                  </label>
                  <label class="field">
                    <span>展示名称</span>
                    <input v-model.trim="projectDraft.label" placeholder="api-test-agent" />
                  </label>
                  <label class="field">
                    <span>仓库名</span>
                    <input v-model.trim="projectDraft.repositoryName" placeholder="api-test-agent" />
                  </label>
                  <label class="field">
                    <span>默认 Pathspecs</span>
                    <input v-model.trim="projectDraft.defaultPathspecsText" placeholder="src/main/java,src/test/java" />
                  </label>
                  <label class="field full-span">
                    <span>仓库路径</span>
                    <input v-model.trim="projectDraft.repositoryPath" placeholder="g:/api-test-agent-service/api-test-agent" />
                  </label>
                  <label class="field full-span">
                    <span>描述</span>
                    <textarea v-model.trim="projectDraft.description" rows="3" placeholder="写清楚这个项目的用途和默认路径。" />
                  </label>
                </div>
                <div class="action-row compact-actions">
                  <button class="primary-button" type="button" @click="saveProjectProfile">保存项目配置</button>
                  <button class="ghost-button" :disabled="!activeProject || activeProject.id === 'api-test-agent'" type="button" @click="deleteActiveProject">
                    删除当前项目
                  </button>
                </div>
              </details>
            </section>

            <section class="subsection">
              <div class="subsection-head">
                <h3>Git Base / Head</h3>
                <p>从真实 refs 和 recent commits 里选，也保留手动输入能力。</p>
              </div>

              <div class="action-row compact-actions">
                <button class="ghost-button" :disabled="gitHistoryLoading" type="button" @click="fetchGitHistory()">
                  {{ gitHistoryLoading ? '刷新中...' : '刷新 Git 历史' }}
                </button>
                <button class="ghost-button" type="button" @click="applyComparePreset('HEAD~1', 'HEAD')">最近一次提交</button>
                <button class="ghost-button" type="button" @click="applyComparePreset('HEAD~5', 'HEAD')">最近五次提交</button>
              </div>

              <div class="subsection nested-subsection git-history-toolbar">
                <div class="grid grid-2">
                  <label class="field">
                    <span>搜索提交</span>
                    <input v-model.trim="gitHistoryForm.searchQuery" placeholder="按 commit、作者、标题搜索" @keyup.enter="searchGitHistory" />
                  </label>
                  <label class="field">
                    <span>每页条数</span>
                    <select :value="gitHistoryForm.pageSize" @change="updateGitHistoryPageSize($event.target.value)">
                      <option :value="10">10</option>
                      <option :value="20">20</option>
                      <option :value="50">50</option>
                    </select>
                  </label>
                </div>
                <div class="action-row compact-actions">
                  <button class="ghost-button" :disabled="gitHistoryLoading" type="button" @click="searchGitHistory">搜索</button>
                  <button class="ghost-button" :disabled="gitHistoryLoading || gitHistorySummary.pageNumber === 0" type="button" @click="goToPreviousHistoryPage">
                    上一页
                  </button>
                  <button class="ghost-button" :disabled="gitHistoryLoading || !gitHistorySummary.hasNextPage" type="button" @click="goToNextHistoryPage">
                    下一页
                  </button>
                  <span class="inline-note">第 {{ gitHistorySummary.pageNumber + 1 }} 页 · 共 {{ gitHistorySummary.totalCount }} 条</span>
                </div>
              </div>

              <div class="grid grid-2">
                <label class="field toggle-field align-center full-span">
                  <input v-model="workflowForm.useStagedDiff" type="checkbox" />
                  <span>直接读取 staged diff</span>
                </label>

                <label class="field">
                  <span>Head 快速选择</span>
                  <select :disabled="workflowForm.useStagedDiff" :value="workflowForm.headRef" @change="applyHeadSelection($event.target.value)">
                    <option value="">请选择</option>
                    <optgroup v-if="branchOptions.length" label="Branches">
                      <option v-for="item in branchOptions" :key="`head-branch-${item.fullName}`" :value="item.name">
                        {{ item.name }} · {{ item.target }}
                      </option>
                    </optgroup>
                    <optgroup v-if="tagOptions.length" label="Tags">
                      <option v-for="item in tagOptions" :key="`head-tag-${item.fullName}`" :value="item.name">
                        {{ item.name }} · {{ item.target }}
                      </option>
                    </optgroup>
                    <optgroup v-if="commitOptions.length" label="Recent Commits">
                      <option v-for="item in commitOptions" :key="`head-commit-${item.hash}`" :value="item.hash">
                        {{ item.shortHash }} · {{ item.subject }}
                      </option>
                    </optgroup>
                  </select>
                </label>

                <label class="field">
                  <span>Base 快速选择</span>
                  <select :disabled="workflowForm.useStagedDiff" :value="workflowForm.baseRef" @change="applyBaseSelection($event.target.value)">
                    <option value="">请选择</option>
                    <optgroup v-if="commitOptions.length" label="Recent Commits">
                      <option v-for="item in commitOptions" :key="`base-commit-${item.hash}`" :value="item.hash">
                        {{ item.shortHash }} · {{ item.subject }}
                      </option>
                    </optgroup>
                    <optgroup v-if="branchOptions.length" label="Branches">
                      <option v-for="item in branchOptions" :key="`base-branch-${item.fullName}`" :value="item.name">
                        {{ item.name }} · {{ item.target }}
                      </option>
                    </optgroup>
                  </select>
                </label>

                <label class="field">
                  <span>Head</span>
                  <input v-model.trim="workflowForm.headRef" :disabled="workflowForm.useStagedDiff" placeholder="HEAD" />
                </label>

                <label class="field">
                  <span>Base</span>
                  <input v-model.trim="workflowForm.baseRef" :disabled="workflowForm.useStagedDiff" placeholder="HEAD~1" />
                </label>

                <label class="field full-span">
                  <span>Pathspecs</span>
                  <input v-model.trim="workflowForm.pathspecsText" placeholder="src/main/java,src/test/java" />
                </label>

                <label class="field">
                  <span>最大返回字符数</span>
                  <input v-model.number="workflowForm.maxCharacters" min="4000" step="1000" type="number" />
                </label>

                <div class="metric-card compare-summary-card">
                  <div class="metric-label">当前比对</div>
                  <strong>{{ compareLabel }}</strong>
                  <span class="inline-note">当前分支：{{ gitHistory?.currentBranch || '未获取' }}</span>
                </div>
              </div>

              <div class="action-row">
                <button class="primary-button" :disabled="diffLoading" type="button" @click="fetchDiffPreview">
                  {{ diffLoading ? '拉取中...' : '1. 获取代码 Diff' }}
                </button>
                <button class="ghost-button" :disabled="pipelineSubmitting" type="button" @click="createPipelineRun">
                  {{ pipelineSubmitting ? '创建中...' : '2. 一键发起 A1-A5' }}
                </button>
              </div>
            </section>
          </div>

          <div class="request-preview dual-preview-grid">
            <section>
              <div class="section-head compact-head">
                <h3>Diff 请求预览</h3>
                <button class="text-button" type="button" @click="copyText(diffRequestPreview)">复制 JSON</button>
              </div>
              <pre>{{ diffRequestPreview }}</pre>
            </section>

            <section>
              <div class="section-head compact-head">
                <h3>当前技能请求预览</h3>
                <button class="text-button" type="button" @click="copyText(taskPayloadPreview)">复制 JSON</button>
              </div>
              <pre>{{ taskPayloadPreview }}</pre>
            </section>
          </div>
        </article>

        <article class="card">
          <div class="section-head">
            <div>
              <p class="section-kicker">Impact</p>
              <h2>受影响接口与入口方法</h2>
            </div>
            <button class="ghost-button" type="button" @click="clearInterfaceSelection">清空手动补充</button>
          </div>

          <div class="grid grid-2 impact-grid">
            <section class="subsection">
              <div class="subsection-head">
                <h3>Diff 解析出的候选接口</h3>
                <p>优先选结构化候选，手动修正只作为补充。</p>
              </div>

              <div v-if="interfaceCandidates.length" class="candidate-list">
                <button
                  v-for="candidate in interfaceCandidates"
                  :key="candidate.key"
                  class="candidate-card"
                  :class="{ active: interfaceForm.candidateKey === candidate.key }"
                  type="button"
                  @click="selectInterfaceCandidate(candidate)"
                >
                  <div class="history-row">
                    <strong>{{ candidate.path }}</strong>
                    <span class="status-pill small" :class="candidate.relationType === 'DIRECT' ? 'success' : 'partial'">
                      {{ candidate.relationType }}
                    </span>
                  </div>
                  <p>{{ candidate.method }} · {{ candidate.className }}.{{ candidate.methodName }}</p>
                  <p class="history-prompt">{{ candidate.evidence }}</p>
                </button>
              </div>

              <div v-else class="empty-state compact-empty">
                当前 diff 没有解析出结构化接口，右侧可以手动补充并继续执行。
              </div>
            </section>

            <section class="subsection">
              <div class="subsection-head">
                <h3>最终任务上下文</h3>
                <p>这里决定提交给 A1-A5 的 chainData。</p>
              </div>

              <div class="grid grid-2">
                <label class="field">
                  <span>接口名称</span>
                  <input v-model.trim="interfaceForm.name" placeholder="getGitDiff" />
                </label>
                <label class="field">
                  <span>请求方法</span>
                  <select v-model="interfaceForm.method">
                    <option value="GET">GET</option>
                    <option value="POST">POST</option>
                    <option value="PUT">PUT</option>
                    <option value="DELETE">DELETE</option>
                    <option value="PATCH">PATCH</option>
                  </select>
                </label>
                <label class="field full-span">
                  <span>接口路径</span>
                  <input v-model.trim="interfaceForm.path" placeholder="/api/agent/tools/get-git-diff" />
                </label>
                <label class="field">
                  <span>入口类</span>
                  <input v-model.trim="interfaceForm.className" placeholder="AgentToolController" />
                </label>
                <label class="field">
                  <span>入口方法</span>
                  <input v-model.trim="interfaceForm.methodName" placeholder="getGitDiff" />
                </label>
                <label class="field">
                  <span>包名</span>
                  <input v-model.trim="interfaceForm.packageName" placeholder="com.apitestagent.web" />
                </label>
                <label class="field">
                  <span>参数个数</span>
                  <input v-model.number="interfaceForm.parameterCount" min="0" type="number" />
                </label>
              </div>
            </section>
          </div>
        </article>

        <article class="card">
          <div class="section-head">
            <div>
              <p class="section-kicker">Pipeline</p>
              <h2>A1-A5 执行看板</h2>
            </div>
            <button class="ghost-button" :disabled="!selectedRunId || runRefreshing" type="button" @click="refreshActiveRun()">
              {{ runRefreshing ? '刷新中...' : '刷新本次运行' }}
            </button>
          </div>

          <div class="pipeline-grid">
            <button
              v-for="skill in pipelineSkills"
              :key="skill.value"
              class="pipeline-step"
              :class="{
                selected: selectedSkillCode === skill.value,
                ready: Boolean(activeRun),
                completed: Boolean(activeRun?.tasks?.[skill.value])
              }"
              type="button"
              @click="selectedSkillCode = skill.value"
            >
              <div class="pipeline-step-head">
                <strong>{{ skill.value }}</strong>
                <span>{{ skill.label }}</span>
              </div>
              <div v-if="activeRun?.tasks?.[skill.value]" class="pipeline-step-body">
                <span class="status-pill small" :class="statusClass(activeRun.tasks[skill.value].status)">
                  {{ activeRun.tasks[skill.value].status }}
                </span>
                <p>{{ activeRun.tasks[skill.value].taskId }}</p>
              </div>
              <div v-else class="pipeline-step-body empty">
                <p>尚未创建</p>
              </div>
            </button>
          </div>
        </article>

        <article class="card">
          <div class="section-head">
            <div>
              <p class="section-kicker">Detail</p>
              <h2>{{ selectedSkillMeta.label }} 结果详情</h2>
            </div>
            <div class="toolbar compact-toolbar">
              <button class="ghost-button" :disabled="!selectedTask || runRefreshing" type="button" @click="refreshSelectedTask">
                刷新当前任务
              </button>
              <button class="text-button" :disabled="!selectedTask" type="button" @click="copySelectedTaskJson">
                复制 JSON
              </button>
            </div>
          </div>

          <div v-if="selectedTask" class="result-stack">
            <div class="status-strip">
              <span class="status-pill" :class="statusClass(selectedTask.status)">{{ selectedTask.status }}</span>
              <span>Task ID: {{ selectedTask.taskId }}</span>
              <span>Events: {{ selectedTask.executionEventCount ?? 0 }}</span>
              <span>Source Lookup: {{ selectedTask.sourceLookupApplied ? '已启用' : '未启用' }}</span>
            </div>

            <div class="grid grid-2 task-metrics">
              <div class="metric-card">
                <div class="metric-label">工作目录</div>
                <strong>{{ selectedTask.workspacePath || '-' }}</strong>
              </div>
              <div class="metric-card">
                <div class="metric-label">更新时间</div>
                <strong>{{ formatDate(selectedTask.updatedAt) }}</strong>
              </div>
            </div>

            <section>
              <h3>提示词</h3>
              <p class="content-block text-block">{{ selectedTask.prompt }}</p>
            </section>

            <section>
              <h3>执行反馈</h3>
              <p class="content-block text-block">{{ selectedTask.message || '暂无执行反馈' }}</p>
            </section>

            <section v-if="selectedTask.lastError">
              <h3>错误信息</h3>
              <pre class="content-block error-block">{{ selectedTask.lastError }}</pre>
            </section>

            <section>
              <div class="section-head compact-head">
                <h3>产物</h3>
                <button class="text-button" :disabled="!artifactPreview" type="button" @click="copyArtifactContent">复制内容</button>
              </div>

              <div class="artifact-board">
                <div class="artifact-list artifact-action-list">
                  <button
                    v-for="artifact in selectedTask.artifacts || []"
                    :key="artifact"
                    class="artifact-button"
                    :class="{ active: selectedArtifactName === artifact }"
                    type="button"
                    @click="loadArtifactPreview(artifact)"
                  >
                    {{ artifact }}
                  </button>
                </div>

                <div class="artifact-preview-card">
                  <div class="preview-actions">
                    <button class="ghost-button" :disabled="!selectedArtifactName || artifactPreviewLoading" type="button" @click="refreshArtifactPreview">
                      {{ artifactPreviewLoading ? '加载中...' : '刷新产物' }}
                    </button>
                    <button class="ghost-button" :disabled="!artifactPreview" type="button" @click="downloadArtifact">
                      下载产物
                    </button>
                  </div>

                  <pre v-if="artifactPreview" class="content-block artifact-preview-block">{{ artifactPreview.content }}</pre>
                  <div v-else class="empty-state compact-empty">选择左侧产物后在这里预览内容。</div>
                </div>
              </div>
            </section>
          </div>

          <div v-else class="empty-state compact-empty">
            先发起一轮 A1-A5，或者从右侧历史运行中切换一条已有记录。
          </div>
        </article>
      </section>

      <aside class="workflow-side-column">
        <article class="card">
          <div class="section-head">
            <div>
              <p class="section-kicker">History</p>
              <h2>历史测试运行</h2>
            </div>
            <button class="text-button" type="button" @click="clearRunHistory">清空</button>
          </div>

          <label class="field">
            <span>搜索</span>
            <input v-model.trim="runSearchKeyword" placeholder="按项目、接口、提交范围搜索" />
          </label>

          <div v-if="groupedRunHistory.length" class="history-groups">
            <section v-for="group in groupedRunHistory" :key="group.key" class="history-group-section">
              <div class="section-head compact-head">
                <h3>{{ group.label }}</h3>
                <span class="metric-label">{{ group.items.length }} 次运行</span>
              </div>

              <div class="history-list run-history-list">
                <button
                  v-for="run in group.items"
                  :key="run.id"
                  class="history-card run-history-card"
                  :class="{ active: selectedRunId === run.id }"
                  type="button"
                  @click="selectRun(run.id)"
                >
                  <div class="history-row">
                    <strong>{{ run.baseRef }} → {{ run.headRef }}</strong>
                    <span class="status-pill small" :class="statusClass(getRunStatus(run))">
                      {{ getRunStatus(run) }}
                    </span>
                  </div>
                  <p>{{ run.interfaceSnapshot.path || '未固化接口' }}</p>
                  <p class="history-prompt">{{ formatDate(run.updatedAt) }}</p>
                  <div class="chip-row">
                    <span class="info-chip">任务 {{ getRunStats(run).created }}/5</span>
                    <span class="info-chip">完成 {{ getRunStats(run).completed }}</span>
                    <span class="info-chip">文件 {{ getRunStats(run).changedFiles }}</span>
                  </div>
                </button>
              </div>
            </section>
          </div>

          <div v-else class="empty-state compact-empty">还没有历史测试运行记录。</div>
        </article>

        <article class="card diff-preview-card">
          <div class="section-head">
            <div>
              <p class="section-kicker">Diff</p>
              <h2>代码差异预览</h2>
            </div>
            <button class="text-button" :disabled="!diffPreview" type="button" @click="copyDiffOutput">复制 Diff</button>
          </div>

          <div v-if="diffPreview" class="result-stack">
            <div class="metric-strip-grid">
              <div class="metric-card metric-tile">
                <div class="metric-label">范围</div>
                <strong>{{ diffPreview.cached ? 'staged' : (diffPreview.diffRange || compareLabel) }}</strong>
              </div>
              <div class="metric-card metric-tile">
                <div class="metric-label">接口候选</div>
                <strong>{{ interfaceCandidates.length }}</strong>
              </div>
            </div>

            <pre class="content-block diff-output-block">{{ diffPreview.diffOutput || '当前 diff 没有文本输出' }}</pre>
          </div>

          <div v-else class="empty-state compact-empty">拉取一次 diff 后，这里会显示原始 patch 文本和影响摘要。</div>
        </article>
      </aside>
    </main>

    <ToastMessage :message="feedback.message" :type="feedback.type" />
  </div>
</template>

<script setup>
import AppHeader from './components/AppHeader.vue';
import ToastMessage from './components/ToastMessage.vue';
import { formatDate, statusClass } from './utils/formatters';
import { useWorkbench } from './composables/useWorkbench';

const {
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
} = useWorkbench();
</script>