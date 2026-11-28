<!-- MotionKit field frame: label, requirement, help and validation feedback. -->
<script setup lang="ts">
import { computed, provide } from "vue";

import { mkFieldContextKey } from "./field-context";

interface MkFieldProps {
  id: string;
  label: string;
  required?: boolean;
  help?: string;
  error?: string;
}

const props = withDefaults(defineProps<MkFieldProps>(), {
  required: false,
  help: "",
  error: "",
});

const labelId = computed(() => `${props.id}-label`);
const helpId = computed(() => (props.help ? `${props.id}-help` : undefined));
const errorId = computed(() => (props.error ? `${props.id}-error` : undefined));
const describedBy = computed(() => [helpId.value, errorId.value].filter(Boolean).join(" ") || undefined);
const invalid = computed(() => Boolean(props.error));

provide(mkFieldContextKey, {
  labelId: labelId.value,
  describedBy,
  invalid,
});
</script>

<template>
  <div class="mk-field">
    <label
      :id="labelId"
      class="mk-field__label"
      :for="id"
    >
      <span>{{ label }}</span>
      <span
        v-if="required"
        class="mk-field__required"
        aria-hidden="true"
      >
        *
      </span>
      <span
        v-if="required"
        class="mk-field__required-text"
      >
        必填
      </span>
    </label>

    <div class="mk-field__control">
      <slot />
    </div>

    <p
      v-if="help"
      :id="helpId"
      class="mk-field__help"
    >
      {{ help }}
    </p>
    <p
      v-if="error"
      :id="errorId"
      class="mk-field__error"
      role="alert"
    >
      {{ error }}
    </p>
  </div>
</template>

<style scoped>
.mk-field {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: var(--mk-space-2);
}

.mk-field__label {
  display: inline-flex;
  width: fit-content;
  align-items: baseline;
  gap: var(--mk-space-2);
  color: var(--mk-color-text-primary);
  font-size: var(--mk-font-size-sm);
  font-weight: var(--mk-font-weight-medium);
  line-height: var(--mk-line-height-normal);
  cursor: pointer;
}

.mk-field__required {
  color: var(--mk-color-status-error);
}

.mk-field__required-text {
  color: var(--mk-color-text-tertiary);
  font-size: var(--mk-font-size-xs);
  font-weight: var(--mk-font-weight-regular);
}

.mk-field__control {
  min-width: 0;
}

.mk-field__help,
.mk-field__error {
  margin: 0;
  font-size: var(--mk-font-size-xs);
  line-height: var(--mk-line-height-normal);
}

.mk-field__help {
  color: var(--mk-color-text-tertiary);
}

.mk-field__error {
  color: var(--mk-color-status-error);
}
</style>
