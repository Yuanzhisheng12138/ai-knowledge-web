<script setup lang="ts">
withDefaults(
  defineProps<{
    title: string
    description?: string
  }>(),
  { description: '' },
)
</script>

<template>
  <el-empty class="empty-state">
    <template #description>
      <div class="empty-copy">
        <p class="empty-title">{{ title }}</p>
        <p v-if="description" class="empty-desc">{{ description }}</p>
      </div>
    </template>
    <slot />
  </el-empty>
</template>

<style scoped>
.empty-state {
  padding: 28px 0;
}

.empty-title {
  font-size: 15px;
  font-weight: 600;
  color: var(--app-text);
}

.empty-desc {
  margin-top: 6px;
  max-width: 420px;
  font-size: 13px;
  color: var(--app-muted);
  line-height: 1.7;
}
</style>
