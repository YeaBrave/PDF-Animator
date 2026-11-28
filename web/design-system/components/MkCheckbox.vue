<!-- MotionKit boolean checkbox with a visible label and native keyboard behavior. -->
<script setup lang="ts">
interface MkCheckboxProps {
  id: string;
  label: string;
  modelValue?: boolean;
  disabled?: boolean;
}

defineOptions({ inheritAttrs: false });

withDefaults(defineProps<MkCheckboxProps>(), {
  modelValue: false,
  disabled: false,
});

const emit = defineEmits<{
  "update:modelValue": [value: boolean];
}>();

function handleChange(event: Event) {
  emit("update:modelValue", (event.target as HTMLInputElement).checked);
}
</script>

<template>
  <label
    class="mk-checkbox"
    :class="{ 'mk-checkbox--disabled': disabled }"
    :for="id"
  >
    <input
      :id="id"
      class="mk-checkbox__native"
      type="checkbox"
      :checked="modelValue"
      :disabled="disabled"
      :aria-checked="modelValue"
      @change="handleChange"
    >
    <span
      class="mk-checkbox__indicator"
      aria-hidden="true"
    >
      <slot name="indicator"><span class="mk-checkbox__check">✓</span></slot>
    </span>
    <span class="mk-checkbox__label">{{ label }}</span>
  </label>
</template>

<style scoped>
.mk-checkbox {
  display: flex;
  min-width: 0;
  min-height: var(--mk-size-control-touch);
  align-items: center;
  gap: var(--mk-space-3);
  color: var(--mk-color-text-primary);
  font-size: var(--mk-font-size-md);
  line-height: var(--mk-line-height-normal);
  cursor: pointer;
  user-select: none;
}

.mk-checkbox--disabled {
  color: var(--mk-color-text-disabled);
  cursor: not-allowed;
  opacity: var(--mk-opacity-disabled);
}

.mk-checkbox__native {
  position: absolute;
  width: var(--mk-space-1);
  height: var(--mk-space-1);
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
}

.mk-checkbox__indicator {
  display: inline-flex;
  width: var(--mk-size-icon-lg);
  min-width: var(--mk-size-icon-lg);
  height: var(--mk-size-icon-lg);
  align-items: center;
  justify-content: center;
  border: var(--mk-border-width-default) solid var(--mk-color-border-strong);
  border-radius: var(--mk-radius-sm);
  background: var(--mk-color-bg-control);
  color: var(--mk-color-text-on-action);
  transition:
    background-color var(--mk-duration-fast) var(--mk-easing-default),
    border-color var(--mk-duration-fast) var(--mk-easing-default);
}

.mk-checkbox__check {
  visibility: hidden;
  font-size: var(--mk-font-size-xs);
  font-weight: var(--mk-font-weight-bold);
  line-height: 1;
}

.mk-checkbox__native:checked + .mk-checkbox__indicator {
  border-color: var(--mk-color-action-primary);
  background: var(--mk-color-action-primary);
}

.mk-checkbox__native:checked + .mk-checkbox__indicator .mk-checkbox__check {
  visibility: visible;
}

.mk-checkbox__native:focus-visible + .mk-checkbox__indicator {
  outline: var(--mk-border-width-strong) solid var(--mk-color-border-focus);
  outline-offset: var(--mk-space-1);
}

.mk-checkbox__label {
  min-width: 0;
  overflow-wrap: anywhere;
}

@media (prefers-reduced-motion: reduce) {
  .mk-checkbox__indicator {
    transition: none;
  }
}
</style>
