<template>
  <article class="card tools-card">
    <div class="section-head">
      <div>
        <p class="section-kicker">Tools</p>
        <h2>辅助查询</h2>
      </div>
    </div>

    <div class="tool-switcher">
      <button
        v-for="tool in toolTabs"
        :key="tool.value"
        :class="['tool-tab', { active: activeToolTab === tool.value }]"
        type="button"
        @click="$emit('tab-change', tool.value)"
      >
        {{ tool.label }}
      </button>
    </div>

    <form v-if="activeToolTab === 'methodSource'" class="tool-form" @submit.prevent="$emit('submit-method-source')">
      <div class="grid grid-2">
        <label class="field">
          <span>className</span>
          <input v-model.trim="methodSourceForm.className" required />
        </label>
        <label class="field">
          <span>methodName</span>
          <input v-model.trim="methodSourceForm.methodName" required />
        </label>
        <label class="field">
          <span>packageName</span>
          <input v-model.trim="methodSourceForm.packageName" />
        </label>
        <label class="field">
          <span>parameterCount</span>
          <input v-model.number="methodSourceForm.parameterCount" min="0" type="number" />
        </label>
        <label class="field">
          <span>fileHint</span>
          <input v-model.trim="methodSourceForm.fileHint" />
        </label>
        <label class="field">
          <span>searchRoots</span>
          <input v-model.trim="methodSourceForm.searchRootsText" placeholder="src/main/java,src/test/java" />
        </label>
      </div>

      <div class="action-row compact-actions">
        <button class="primary-button" :disabled="submitting" type="submit">
          {{ submitting ? '查询中...' : '查询源码' }}
        </button>
        <button class="ghost-button" type="button" @click="$emit('fill-method-sample')">示例</button>
      </div>
    </form>

    <form v-else class="tool-form" @submit.prevent="$emit('submit-git-diff')">
      <div class="grid grid-2">
        <label class="field">
          <span>repositoryPath</span>
          <input v-model.trim="gitDiffForm.repositoryPath" placeholder="g:/api-test-agent-service/api-test-agent" />
        </label>
        <label class="field">
          <span>diffRange</span>
          <input v-model.trim="gitDiffForm.diffRange" placeholder="HEAD~1..HEAD" />
        </label>
        <label class="field">
          <span>maxCharacters</span>
          <input v-model.number="gitDiffForm.maxCharacters" min="1000" type="number" />
        </label>
        <label class="field toggle-field">
          <input v-model="gitDiffForm.cached" type="checkbox" />
          <span>cached</span>
        </label>
        <label class="field full-span">
          <span>pathspecs</span>
          <input v-model.trim="gitDiffForm.pathspecsText" placeholder="src/main/java,src/test/java" />
        </label>
      </div>

      <div class="action-row compact-actions">
        <button class="primary-button" :disabled="submitting" type="submit">
          {{ submitting ? '查询中...' : '查询 Diff' }}
        </button>
        <button class="ghost-button" type="button" @click="$emit('fill-diff-sample')">示例</button>
      </div>
    </form>

    <div v-if="result" class="tool-result">
      <div class="section-head compact-head">
        <h3>结果</h3>
        <button class="text-button" type="button" @click="$emit('copy-result')">复制 JSON</button>
      </div>
      <pre class="content-block">{{ prettyJson(result) }}</pre>
    </div>
  </article>
</template>

<script setup>
import { prettyJson } from '../utils/formatters';

defineProps({
  activeToolTab: {
    type: String,
    required: true
  },
  gitDiffForm: {
    type: Object,
    required: true
  },
  methodSourceForm: {
    type: Object,
    required: true
  },
  result: {
    type: [Object, Array, String],
    default: null
  },
  submitting: {
    type: Boolean,
    default: false
  },
  toolTabs: {
    type: Array,
    required: true
  }
});

defineEmits([
  'copy-result',
  'fill-diff-sample',
  'fill-method-sample',
  'submit-git-diff',
  'submit-method-source',
  'tab-change'
]);
</script>