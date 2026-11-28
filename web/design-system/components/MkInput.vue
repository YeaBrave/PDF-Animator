<!-- MotionKit text input with an explicit, task-focused API. -->
<script setup lang="ts">
import { computed, inject } from "vue";

import { mkFieldContextKey } from "./field-context";

interface MkInputProps {
  id: string;
  modelValue?: string;
  placeholder?: string;
  disabled?: boolean;
  readonly?: boolean;
  clearable?: boolean;
  invalid?: boolean;
  ariaDescribedby?: string;
  inputmode?: "text" | "numeric" | "decimal";
  type?: "text" | "password" | "search" | "color";
}

defineOptions({ inheritAttrs: false });

const props = withDefaults(defineProps<MkInputProps>(), {
  modelValue: "",
  placeholder: "",
  disabled: false,
  readonly: false,
  clearable: false,
  invalid: false,
  ariaDescribedby: "",
  inputmode: "text",
  type: "text",
});

const emit = defineEmits<{
  "update:modelValue": [value: string];
  clear: [];
}>();

const field = inject(mkFieldContextKey, undefined);
const inputDescribedBy = computed(() => props.ariaDescribedby || field?.describedBy.value);
const inputInvalid = computed(() => props.invalid || field?.invalid.value === true);

function handleInput(event: Event) {
  if (props.disabled || props.readonly) return;
  const value = (event.target as HTMLInputElement).value;
  if (props.type === "color" && !/^#[\da-f]{6}$/i.test(value)) return;
  emit("update:modelValue", value);
}

function clearValue() {
  if (props.disabled || props.readonly) return;

  emit("update:modelValue", "");
  emit("clear");
}
</script>

<template>
  <div
    class="mk-input"
    :class="{
      'mk-input--editable': !disabled && !readonly,
      'mk-input--invalid': inputInvalid,
      'mk-input--disabled': disabled,
      'mk-input--readonly': readonly,
    }"
  >
    <input
      :id="id"
      class="mk-input__native"
      :type="type"
      :value="modelValue"
      :placeholder="placeholder"
      :disabled="disabled || (type === 'color' && readonly)"
      :readonly="readonly"
      :inputmode="inputmode"
      :aria-labelledby="field?.labelId"
      :aria-describedby="inputDescribedBy"
      :aria-invalid="inputInvalid || undefined"
      @input="handleInput"
    >
    <button
      v-if="type !== 'color' && clearable && modelValue && !disabled && !readonly"
      class="mk-input__clear"
      type="button"
      aria-label="清除内容"
      @click="clearValue"
    >
      <span aria-hidden="true">×</span>
    </button>
  </div>
</template>

<style scoped>
.mk-input {
  position: relative;
  display: flex;
  min-width: 0;
  min-height: var(--mk-size-control-touch);
  align-items: center;
  border: var(--mk-border-width-default) solid var(--mk-color-border-default);
  border-radius: var(--mk-radius-sm);
  background: var(--mk-color-bg-control);
  transition:
    border-color var(--mk-duration-fast) var(--mk-easing-default),
    background-color var(--mk-duration-fast) var(--mk-easing-default);
}

.mk-input--editable:focus-within {
  border-color: var(--mk-color-border-focus);
  box-shadow: var(--mk-shadow-focus);
}

.mk-input--editable:hover {
  border-color: var(--mk-color-border-interactive);
}

.mk-input--invalid {
  border-color: var(--mk-color-status-error);
}

.mk-input--invalid:focus-within {
  box-shadow: 0 0 0 var(--mk-space-1) var(--mk-color-status-error-soft);
}

.mk-input--disabled {
  background: var(--mk-color-bg-workspace);
  cursor: not-allowed;
  opacity: var(--mk-opacity-disabled);
}

.mk-input--readonly {
  background: var(--mk-color-bg-workspace);
}

.mk-input__native {
  width: 100%;
  min-width: 0;
  min-height: var(--mk-size-control-touch);
  padding: 0 var(--mk-space-4);
  border: 0;
  outline: 0;
  background: transparent;
  color: var(--mk-color-text-primary);
  font-family: var(--mk-font-family-body);
  font-size: var(--mk-font-size-lg);
  line-height: var(--mk-line-height-normal);
}

.mk-input__native::placeholder {
  color: var(--mk-color-text-tertiary);
  opacity: 1;
}

.mk-input__native:disabled {
  cursor: not-allowed;
}

.mk-input__native:read-only {
  cursor: default;
}

/* 只有新增颜色类型使用系统色块，文本输入的密度与行为保持原样。 */
.mk-input__native[type="color"] {
  height: var(--mk-size-control-touch);
  padding: var(--mk-space-1);
  cursor: pointer;
}

.mk-input__native[type="color"]:disabled {
  cursor: not-allowed;
}

.mk-input__native[type="color"]::-webkit-color-swatch-wrapper {
  padding: 0;
}

.mk-input__native[type="color"]::-webkit-color-swatch,
.mk-input__native[type="color"]::-moz-color-swatch {
  border: 0;
  border-radius: var(--mk-radius-sm);
}

.mk-input__clear {
  display: inline-flex;
  width: var(--mk-size-control-touch);
  min-width: var(--mk-size-control-touch);
  height: var(--mk-size-control-touch);
  align-items: center;
  justify-content: center;
  margin-right: var(--mk-space-1);
  border: 0;
  border-radius: var(--mk-radius-sm);
  background: transparent;
  color: var(--mk-color-icon-secondary);
  font-size: var(--mk-font-size-xl);
  line-height: 1;
  cursor: pointer;
}

.mk-input__clear:hover {
  background: var(--mk-color-bg-hover);
  color: var(--mk-color-icon-primary);
}

.mk-input__clear:focus-visible {
  outline: var(--mk-border-width-strong) solid var(--mk-color-border-focus);
  outline-offset: calc(var(--mk-space-1) * -1);
}

@media (prefers-reduced-motion: reduce) {
  .mk-input {
    transition: none;
  }
}
</style>
