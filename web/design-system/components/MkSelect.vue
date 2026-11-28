<!-- MotionKit native select wrapper with explicit options and value events. -->
<script setup lang="ts">
import { inject } from "vue";

import { mkFieldContextKey } from "./field-context";

export interface MkSelectOption {
  label: string;
  value: string;
  disabled?: boolean;
}

interface MkSelectProps {
  id: string;
  modelValue?: string;
  options: MkSelectOption[];
  disabled?: boolean;
}

defineOptions({ inheritAttrs: false });

withDefaults(defineProps<MkSelectProps>(), {
  modelValue: "",
  disabled: false,
});

const emit = defineEmits<{ "update:modelValue": [value: string] }>();
const field = inject(mkFieldContextKey, undefined);

function handleChange(event: Event) {
  emit("update:modelValue", (event.target as HTMLSelectElement).value);
}
</script>

<template>
  <select
    :id="id"
    class="mk-select"
    :value="modelValue"
    :disabled="disabled"
    :aria-labelledby="field?.labelId"
    :aria-describedby="field?.describedBy.value"
    @change="handleChange"
  >
    <option
      v-for="option in options"
      :key="option.value"
      :value="option.value"
      :disabled="option.disabled"
    >
      {{ option.label }}
    </option>
  </select>
</template>

<style scoped>
.mk-select {
  width: 100%;
  min-height: var(--mk-size-control-touch);
  padding-inline: var(--mk-space-4);
  border: var(--mk-border-width-default) solid var(--mk-color-border-default);
  border-radius: var(--mk-radius-sm);
  outline: 0;
  background: var(--mk-color-bg-control);
  color: var(--mk-color-text-primary);
  font: inherit;
}

.mk-select:focus-visible {
  border-color: var(--mk-color-border-focus);
  box-shadow: var(--mk-shadow-focus);
}

.mk-select:disabled {
  cursor: not-allowed;
  opacity: var(--mk-opacity-disabled);
}

.mk-select:hover:not(:disabled) {
  border-color: var(--mk-color-border-interactive);
}
</style>
