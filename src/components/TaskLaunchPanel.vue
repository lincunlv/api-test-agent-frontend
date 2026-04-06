<template>
  <article class="card">
    <div class="section-head">
      <div>
        <p class="section-kicker">Launch</p>
        <h2>快速发起任务</h2>
      </div>
      <button class="ghost-button" type="button" @click="$emit('fill-sample')">
        填充示例
      </button>
    </div>

    <form class="task-form" @submit.prevent="$emit('submit')">
      <div class="grid grid-2">
        <label class="field">
          <span>任务类型</span>
          <select v-model="taskForm.taskType">
            <option v-for="item in taskTypes" :key="item.value" :value="item.value">
              {{ item.value }} · {{ item.label }}
            </option>
          </select>
        </label>

        <label class="field">
          <span>渲染模式</span>
          <select v-model="taskForm.rendererMode">
            <option value="template">template</option>
            <option value="mock-model">mock-model</option>
            <option value="mock-failure">mock-failure</option>
          </select>
        </label>
      </div>

      <label class="field">
        <span>任务描述</span>
        <textarea
          v-model.trim="taskForm.prompt"
          rows="4"
          placeholder="例如：请梳理该接口的关键业务流程、边界分支和异常场景。"
        />
      </label>

      <div class="subsection">
        <div class="subsection-head">
          <h3>接口信息</h3>
          <p>对应 chainData.interface</p>
        </div>
        <div class="grid grid-3">
          <label class="field">
            <span>接口名称</span>
            <input v-model.trim="taskForm.interfaceInfo.name" placeholder="createOrder" />
          </label>
          <label class="field">
            <span>接口路径</span>
            <input v-model.trim="taskForm.interfaceInfo.path" placeholder="/api/order/create" />
          </label>
          <label class="field">
            <span>请求方法</span>
            <select v-model="taskForm.interfaceInfo.method">
              <option v-for="method in httpMethods" :key="method" :value="method">
                {{ method }}
              </option>
            </select>
          </label>
        </div>
      </div>

      <div class="subsection">
        <div class="subsection-head">
          <h3>入口方法</h3>
          <p>用于自动补充源码上下文</p>
        </div>
        <div class="grid grid-2">
          <label class="field">
            <span>类名</span>
            <input v-model.trim="taskForm.entry.className" placeholder="OrderService" />
          </label>
          <label class="field">
            <span>方法名</span>
            <input v-model.trim="taskForm.entry.methodName" placeholder="createOrder" />
          </label>
          <label class="field">
            <span>包名</span>
            <input v-model.trim="taskForm.entry.packageName" placeholder="com.demo.order.service" />
          </label>
          <label class="field">
            <span>参数个数</span>
            <input v-model.number="taskForm.entry.parameterCount" min="0" type="number" />
          </label>
        </div>
      </div>

      <details class="advanced-panel">
        <summary>高级选项</summary>

        <div class="advanced-content">
          <div class="grid grid-2">
            <label class="field toggle-field">
              <input v-model="taskForm.enableMethodSourceQuery" type="checkbox" />
              <span>显式附带 methodSourceQuery</span>
            </label>
            <label class="field toggle-field">
              <input v-model="taskForm.enableGitDiffQuery" type="checkbox" />
              <span>自动附带 gitDiffQuery</span>
            </label>
          </div>

          <div v-if="taskForm.rendererMode === 'mock-model'" class="grid">
            <label class="field">
              <span>mockOutput</span>
              <textarea v-model.trim="taskForm.mockOutput" rows="4" />
            </label>
          </div>

          <div v-if="taskForm.rendererMode === 'mock-failure'" class="grid">
            <label class="field">
              <span>mockFailureMessage</span>
              <input v-model.trim="taskForm.mockFailureMessage" />
            </label>
          </div>

          <div v-if="taskForm.enableMethodSourceQuery" class="subsection nested-subsection">
            <div class="subsection-head">
              <h3>methodSourceQuery</h3>
              <p>为空时会回落到入口方法字段</p>
            </div>
            <div class="grid grid-2">
              <label class="field">
                <span>fileHint</span>
                <input v-model.trim="taskForm.methodSourceQuery.fileHint" placeholder="service" />
              </label>
              <label class="field">
                <span>searchRoots</span>
                <input
                  v-model.trim="taskForm.methodSourceQuery.searchRootsText"
                  placeholder="src/main/java,src/test/java"
                />
              </label>
            </div>
          </div>

          <div v-if="taskForm.enableGitDiffQuery" class="subsection nested-subsection">
            <div class="subsection-head">
              <h3>gitDiffQuery</h3>
              <p>可在 A4 或回归分析前自动补充变更上下文</p>
            </div>
            <div class="grid grid-2">
              <label class="field">
                <span>仓库路径</span>
                <input
                  v-model.trim="taskForm.gitDiffQuery.repositoryPath"
                  placeholder="g:/api-test-agent-service/api-test-agent"
                />
              </label>
              <label class="field">
                <span>diffRange</span>
                <input v-model.trim="taskForm.gitDiffQuery.diffRange" placeholder="HEAD~1..HEAD" />
              </label>
              <label class="field">
                <span>maxCharacters</span>
                <input v-model.number="taskForm.gitDiffQuery.maxCharacters" min="1000" type="number" />
              </label>
              <label class="field toggle-field">
                <input v-model="taskForm.gitDiffQuery.cached" type="checkbox" />
                <span>读取 staged diff</span>
              </label>
              <label class="field full-span">
                <span>pathspecs</span>
                <input
                  v-model.trim="taskForm.gitDiffQuery.pathspecsText"
                  placeholder="src/main/java,src/test/java"
                />
              </label>
            </div>
          </div>
        </div>
      </details>

      <div class="action-row">
        <button class="primary-button" :disabled="submitting" type="submit">
          {{ submitting ? '提交中...' : '发起任务' }}
        </button>
        <button class="ghost-button" type="button" @click="$emit('reset')">重置表单</button>
      </div>
    </form>

    <div class="request-preview">
      <div class="section-head compact-head">
        <h3>请求预览</h3>
        <button class="text-button" type="button" @click="$emit('copy-preview')">复制 JSON</button>
      </div>
      <pre>{{ payloadPreview }}</pre>
    </div>
  </article>
</template>

<script setup>
defineProps({
  httpMethods: {
    type: Array,
    required: true
  },
  payloadPreview: {
    type: String,
    required: true
  },
  submitting: {
    type: Boolean,
    default: false
  },
  taskForm: {
    type: Object,
    required: true
  },
  taskTypes: {
    type: Array,
    required: true
  }
});

defineEmits(['copy-preview', 'fill-sample', 'reset', 'submit']);
</script>