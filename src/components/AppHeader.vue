<template>
  <header class="hero card">
    <div>
      <p class="eyebrow">API TEST AGENT</p>
      <h1>前端工作台</h1>
      <p class="hero-copy">
        以代码提交范围为起点，完成 diff 解析、受影响接口确认、A1-A5 批量发起与历史结果切换。
      </p>
    </div>
    <div class="hero-actions">
      <label class="field compact-field">
        <span>后端地址</span>
        <input :value="apiBaseUrl" placeholder="默认使用 Vite 代理 /api" @input="onInput" />
      </label>
      <div class="hero-tips">
        <span>默认开发代理: http://localhost:8080</span>
        <span>当前支持项目: api-test-agent</span>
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