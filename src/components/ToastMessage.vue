<template>
  <transition name="fade-up">
    <div v-if="message" class="toast" :class="type">
      {{ message }}
    </div>
  </transition>
</template>

<script setup>
defineProps({
  message: {
    type: String,
    default: ''
  },
  type: {
    type: String,
    default: 'info'
  }
});
</script>