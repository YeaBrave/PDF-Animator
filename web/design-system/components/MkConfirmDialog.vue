<!-- MotionKit confirmation dialog with conservative close and focus behavior. -->
<script setup lang="ts">
import { nextTick, onBeforeUnmount, watch } from "vue";

import MkButton from "./MkButton.vue";

interface MkConfirmDialogProps {
  id: string;
  theme?: 'light' | 'dark';
  modelValue?: boolean;
  title: string;
  confirmLabel?: string;
  cancelLabel?: string;
  loading?: boolean;
  error?: string;
  confirmDisabled?: boolean;
}

defineOptions({ inheritAttrs: false });

const props = withDefaults(defineProps<MkConfirmDialogProps>(), {
  modelValue: false,
  confirmLabel: "确认",
  cancelLabel: "取消",
  loading: false,
  error: "",
  confirmDisabled: false,
});

const emit = defineEmits<{
  "update:modelValue": [value: boolean];
  confirm: [];
  cancel: [];
}>();

let returnFocusTarget: HTMLElement | null = null;

function closeDialog() {
  if (props.loading) return;
  emit("update:modelValue", false);
  emit("cancel");
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === "Escape") {
    event.preventDefault();
    closeDialog();
  }
}

function handleConfirm() {
  if (!props.loading && !props.confirmDisabled) emit("confirm");
}

watch(
  () => props.modelValue,
  async (open) => {
    if (open) {
      returnFocusTarget = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      await nextTick();
      document.getElementById(props.id + "-confirm")?.focus();
      window.addEventListener("keydown", handleKeydown);
    } else {
      window.removeEventListener("keydown", handleKeydown);
      await nextTick();
      returnFocusTarget?.focus();
      returnFocusTarget = null;
    }
  },
  { flush: "post", immediate: true },
);

onBeforeUnmount(() => {
  window.removeEventListener("keydown", handleKeydown);
});
</script>

<template>
  <Teleport to="body">
    <div
      v-if="modelValue"
      class="mk-dialog-layer"
      :data-theme="theme"
    >
      <div
        class="mk-dialog-backdrop"
        aria-hidden="true"
      />
      <section
        class="mk-dialog"
        role="dialog"
        aria-modal="true"
        :aria-labelledby="id + '-title'"
        :aria-describedby="id + '-body'"
      >
        <header class="mk-dialog__header">
          <h2
            :id="id + '-title'"
            class="mk-dialog__title"
          >
            {{ title }}
          </h2>
        </header>
        <div
          :id="id + '-body'"
          class="mk-dialog__body"
        >
          <slot />
          <p
            v-if="error"
            class="mk-dialog__error"
            role="alert"
          >
            {{ error }}
          </p>
        </div>
        <footer class="mk-dialog__footer">
          <MkButton
            variant="ghost"
            :disabled="loading"
            @click="closeDialog"
          >
            {{ cancelLabel }}
          </MkButton>
          <MkButton
            :id="id + '-confirm'"
            variant="primary"
            :loading="loading"
            :disabled="confirmDisabled"
            @click="handleConfirm"
          >
            {{ confirmLabel }}
          </MkButton>
        </footer>
      </section>
    </div>
  </Teleport>
</template>

<style scoped>
.mk-dialog-layer {
  position: fixed;
  z-index: var(--mk-z-modal);
  inset: 0;
  display: grid;
  place-items: center;
  padding: var(--mk-space-6);
}

.mk-dialog-backdrop {
  position: absolute;
  inset: 0;
  background: var(--mk-color-bg-overlay);
}

.mk-dialog {
  position: relative;
  width: min(100%, 480px);
  border: var(--mk-border-width-default) solid var(--mk-color-border-strong);
  border-radius: var(--mk-radius-md);
  background: var(--mk-color-bg-panel);
  box-shadow: var(--mk-shadow-modal);
}

.mk-dialog__header {
  padding: var(--mk-space-6);
  border-bottom: var(--mk-border-width-default) solid var(--mk-color-border-subtle);
}

.mk-dialog__title {
  margin: 0;
  color: var(--mk-color-text-primary);
  font-size: var(--mk-font-size-lg);
  font-weight: var(--mk-font-weight-semibold);
  line-height: var(--mk-line-height-tight);
}

.mk-dialog__body {
  padding: var(--mk-space-6);
  color: var(--mk-color-text-secondary);
  font-size: var(--mk-font-size-md);
  line-height: var(--mk-line-height-relaxed);
}

.mk-dialog__error {
  margin: var(--mk-space-4) 0 0;
  color: var(--mk-color-status-error);
}

.mk-dialog__footer {
  display: flex;
  justify-content: flex-end;
  gap: var(--mk-space-3);
  padding: var(--mk-space-4) var(--mk-space-6) var(--mk-space-6);
}

@media (width <= 480px) {
  .mk-dialog__footer { flex-direction: column-reverse; }
  .mk-dialog__footer .mk-button { width: 100%; }
}

.mk-dialog-layer[data-theme="dark"] {
  --mk-color-bg-panel: var(--mk-ref-dark-bg-panel);
  --mk-color-bg-overlay: var(--mk-ref-dark-bg-overlay);
  --mk-color-text-primary: var(--mk-ref-dark-text-primary);
  --mk-color-text-secondary: var(--mk-ref-dark-text-secondary);
  --mk-color-status-error: var(--mk-ref-dark-destructive);
  --mk-color-border-subtle: var(--mk-ref-dark-border-subtle);
  --mk-color-border-strong: var(--mk-ref-dark-border-strong);
}
</style>
