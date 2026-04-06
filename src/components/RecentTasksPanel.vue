<template>
  <article class="card">
    <div class="section-head">
      <div>
        <p class="section-kicker">Recent</p>
        <h2>最近任务</h2>
      </div>
      <button class="text-button" type="button" @click="$emit('clear')">清空</button>
    </div>

    <div class="history-filters">
      <label class="field">
        <span>搜索任务</span>
        <input :value="searchKeyword" placeholder="按 taskId、skill、prompt 搜索" @input="onSearchInput" />
      </label>
      <label class="field">
        <span>状态筛选</span>
        <select :value="statusFilter" @change="onStatusChange">
          <option value="ALL">全部状态</option>
          <option v-for="status in availableStatuses" :key="status" :value="status">
            {{ status }}
          </option>
        </select>
      </label>
    </div>

    <div v-if="filteredTaskHistory.length" class="history-list">
      <button
        v-for="item in filteredTaskHistory"
        :key="item.taskId"
        class="history-card"
        type="button"
        @click="$emit('select', item.taskId)"
      >
        <div class="history-row">
          <strong>{{ item.taskId }}</strong>
          <span class="status-pill small" :class="statusClass(item.status)">{{ item.status }}</span>
        </div>
        <p>{{ item.skillCode }} · {{ item.skillName }}</p>
        <p class="history-prompt">{{ item.prompt }}</p>
      </button>
    </div>

    <div v-else class="empty-state compact-empty">
      {{ taskHistory.length ? '没有匹配当前筛选条件的任务' : '暂无历史任务' }}
    </div>
  </article>
</template>

<script setup>
import { statusClass } from '../utils/formatters';

defineProps({
  availableStatuses: {
    type: Array,
    required: true
  },
  filteredTaskHistory: {
    type: Array,
    required: true
  },
  searchKeyword: {
    type: String,
    default: ''
  },
  statusFilter: {
    type: String,
    default: 'ALL'
  },
  taskHistory: {
    type: Array,
    required: true
  }
});

const emit = defineEmits(['clear', 'search-change', 'select', 'status-change']);

function onSearchInput(event) {
  emit('search-change', event.target.value.trim());
}

function onStatusChange(event) {
  emit('status-change', event.target.value);
}
</script>