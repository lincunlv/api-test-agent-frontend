<template>
  <header class="hero card">
    <div>
      <p class="eyebrow">API TEST AGENT</p>
      <h1>前端工作台</h1>
      <p class="hero-copy">
        用一个界面完成任务发起、状态轮询、结果查看，以及源码与 git diff 辅助查询。
      </p>
    </div>
    <div class="hero-actions">
      <label class="field compact-field">
        <span>后端地址</span>
        <input :value="apiBaseUrl" placeholder="默认使用 Vite 代理 /api" @input="onInput" />
      </label>
      <div class="hero-tips">
        <span>默认开发代理: http://localhost:8080</span>
        <span>轮询频率: 3 秒</span>
      </div>
    </div>
  </header>
</template>

<script setup>
defineProps({
  apiBaseUrl: {
    type: String,
    default: ''
  }
});

const emit = defineEmits(['update:apiBaseUrl']);

function onInput(event) {
  emit('update:apiBaseUrl', event.target.value.trim());
}
</script>