<!-- MotionKit range control with a visible value and keyboard-native behavior. -->
<script setup lang="ts">
interface MkRangeProps {
  id: string;
  modelValue: number;
  min: number;
  max: number;
  step?: number;
  disabled?: boolean;
  valueLabel?: string;
  label: string;
}

defineOptions({ inheritAttrs: false });

withDefaults(defineProps<MkRangeProps>(), {
  step: 1,
  disabled: false,
  valueLabel: "",
});

const emit = defineEmits<{ "update:modelValue": [value: number] }>();

function handleInput(event: Event) {
  emit("update:modelValue", Number((event.target as HTMLInputElement).value));
}
</script>

<template>
  <div class="mk-range">
    <input
      :id="id"
      class="mk-range__native"
      type="range"
      :value="modelValue"
      :min="min"
      :max="max"
      :step="step"
      :disabled="disabled"
      :aria-label="label"
      @input="handleInput"
    >
    <output
      class="mk-range__value"
      :for="id"
    >{{ valueLabel || modelValue }}</output>
  </div>
</template>

<style scoped>
.mk-range {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: var(--mk-space-4);
}

.mk-range__native {
  --range-track: color-mix(in srgb, var(--mk-color-text-secondary) 46%, var(--mk-color-bg-control));
  width: 100%;
  height: 22px;
  padding: 0;
  margin-inline: 0;
  appearance: none;
  background: transparent;
  cursor: pointer;
}

.mk-range__native::-webkit-slider-runnable-track {
  height: 4px;
  border-radius: 99px;
  background: var(--range-track);
}

.mk-range__native::-moz-range-track {
  height: 4px;
  border-radius: 99px;
  background: var(--range-track);
}

.mk-range__native::-webkit-slider-thumb {
  width: 14px;
  height: 14px;
  margin-top: -5px;
  appearance: none;
  border: 0;
  border-radius: 50%;
  background: var(--mk-color-action-primary);
}

.mk-range__native::-moz-range-thumb {
  width: 14px;
  height: 14px;
  border: 0;
  border-radius: 50%;
  background: var(--mk-color-action-primary);
}

.mk-range__native:focus-visible {
  outline: var(--mk-border-width-strong) solid var(--mk-color-border-focus);
  outline-offset: var(--mk-space-2);
}

.mk-range__native:disabled {
  cursor: not-allowed;
  opacity: var(--mk-opacity-disabled);
}

.mk-range__value {
  min-width: calc(var(--mk-space-11) + var(--mk-space-4));
  color: var(--mk-color-text-secondary);
  font-family: var(--mk-font-family-mono);
  font-size: var(--mk-font-size-xs);
  text-align: right;
}
</style>
