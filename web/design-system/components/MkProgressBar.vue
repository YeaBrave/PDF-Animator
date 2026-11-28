<!-- MotionKit progress indicator for long-running local tasks. -->
<script setup lang="ts">
import { computed } from "vue";

interface MkProgressBarProps {
  value: number;
  label: string;
}

const props = defineProps<MkProgressBarProps>();
const normalized = computed(() => Math.min(100, Math.max(0, Math.round(props.value))));
</script>

<template>
  <div
    class="mk-progress"
    role="progressbar"
    :aria-label="label"
    aria-valuemin="0"
    aria-valuemax="100"
    :aria-valuenow="normalized"
  >
    <span
      class="mk-progress__fill"
      :style="{ width: `${normalized}%` }"
    />
  </div>
</template>

<style scoped>
.mk-progress {
  height: var(--mk-space-2);
  overflow: hidden;
  border-radius: var(--mk-radius-full);
  background: var(--mk-color-bg-control);
}

.mk-progress__fill {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: var(--mk-color-action-primary);
  transition: width var(--mk-duration-normal) var(--mk-easing-default);
}

@media (prefers-reduced-motion: reduce) {
  .mk-progress__fill {
    transition: none;
  }
}
</style>
