<template>
  <section>
    <div class="section-head compact-head">
      <h3>产物预览</h3>
      <div v-if="artifactPreview" class="preview-actions">
        <button class="text-button" :disabled="loading" type="button" @click="$emit('refresh-artifact')">
          {{ loading ? '刷新中...' : '刷新产物' }}
        </button>
        <button class="text-button" type="button" @click="$emit('download-artifact')">下载产物</button>
        <button
          v-if="artifactPreview.content"
          class="text-button"
          type="button"
          @click="$emit('copy-content')"
        >
          复制内容
        </button>
      </div>
    </div>

    <div v-if="loading" class="empty-state compact-empty">产物加载中...</div>

    <div v-else-if="artifactPreview" class="artifact-preview-card">
      <div class="status-strip artifact-meta-strip">
        <span class="status-pill small running">{{ previewLabel }}</span>
        <span>{{ artifactPreview.artifactName }}</span>
        <span>{{ formatSize(artifactPreview.size) }}</span>
      </div>
      <div
        v-if="isMarkdown"
        class="content-block text-block artifact-preview-block markdown-preview"
        v-html="markdownHtml"
      />
      <pre v-else class="content-block artifact-preview-block">{{ formattedContent }}</pre>
    </div>

    <div v-else class="empty-state compact-empty">
      点击上方产物文件名后，可在这里直接预览内容。
    </div>
  </section>
</template>

<script setup>
import { computed } from 'vue';
import { prettyJson } from '../utils/formatters';
import { renderMarkdown } from '../utils/markdown';

const props = defineProps({
  artifactPreview: {
    type: Object,
    default: null
  },
  loading: {
    type: Boolean,
    default: false
  }
});

defineEmits(['copy-content', 'download-artifact', 'refresh-artifact']);

const previewLabel = computed(() => {
  if (!props.artifactPreview) {
    return '';
  }
  const contentType = props.artifactPreview.contentType || 'text/plain';
  if (contentType.includes('json')) {
    return 'JSON';
  }
  if (contentType.includes('markdown')) {
    return 'Markdown';
  }
  return 'Text';
});

const isMarkdown = computed(() => {
  return Boolean(props.artifactPreview && (props.artifactPreview.contentType || '').includes('markdown'));
});

const formattedContent = computed(() => {
  if (!props.artifactPreview) {
    return '';
  }
  const contentType = props.artifactPreview.contentType || '';
  if (contentType.includes('json')) {
    try {
      return prettyJson(JSON.parse(props.artifactPreview.content));
    } catch {
      return props.artifactPreview.content;
    }
  }
  return props.artifactPreview.content;
});

const markdownHtml = computed(() => {
  if (!isMarkdown.value) {
    return '';
  }
  return renderMarkdown(props.artifactPreview.content || '');
});

function formatSize(size) {
  const value = Number(size || 0);
  if (value < 1024) {
    return `${value} B`;
  }
  if (value < 1024 * 1024) {
    return `${(value / 1024).toFixed(1)} KB`;
  }
  return `${(value / 1024 / 1024).toFixed(1)} MB`;
}
</script>