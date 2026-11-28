<!-- MotionKit button with an explicit API independent from Element Plus. -->
<script setup lang="ts">
interface MkButtonProps {
  id?: string;
  variant?: "primary" | "secondary" | "ghost";
  size?: "sm" | "md" | "lg";
  type?: "button" | "submit" | "reset";
  disabled?: boolean;
  loading?: boolean;
}

defineOptions({ inheritAttrs: false });

const props = withDefaults(defineProps<MkButtonProps>(), {
  id: undefined,
  variant: "secondary",
  size: "md",
  type: "button",
  disabled: false,
  loading: false,
});

const emit = defineEmits<{
  click: [event: MouseEvent];
}>();

function handleClick(event: MouseEvent) {
  if (!props.disabled && !props.loading) emit("click", event);
}
</script>

<template>
  <button
    :id="id"
    class="mk-button"
    :class="[`mk-button--${variant}`, `mk-button--${size}`]"
    :type="type"
    :disabled="disabled || loading"
    :aria-busy="loading || undefined"
    :aria-disabled="disabled || loading || undefined"
    @click="handleClick"
  >
    <span
      v-if="loading"
      class="mk-button__spinner"
      aria-hidden="true"
    />
    <span class="mk-button__label">
      <slot />
    </span>
  </button>
</template>

<style scoped>
.mk-button {
  display: inline-flex;
  min-width: max-content;
  align-items: center;
  justify-content: center;
  gap: var(--mk-space-2);
  border: var(--mk-border-width-default) solid transparent;
  border-radius: var(--mk-radius-sm);
  font-family: var(--mk-font-family-body);
  font-size: var(--mk-font-size-sm);
  font-weight: var(--mk-font-weight-medium);
  letter-spacing: var(--mk-letter-spacing-default);
  line-height: 1;
  cursor: pointer;
  transition:
    background-color var(--mk-duration-fast) var(--mk-easing-default),
    border-color var(--mk-duration-fast) var(--mk-easing-default),
    color var(--mk-duration-fast) var(--mk-easing-default),
    opacity var(--mk-duration-fast) var(--mk-easing-default);
  user-select: none;
  white-space: nowrap;
}

.mk-button--sm {
  min-height: var(--mk-size-control-sm);
  padding: 0 var(--mk-space-3);
}

.mk-button--md {
  min-height: var(--mk-size-control-md);
  padding: 0 var(--mk-space-4);
}

.mk-button--lg {
  min-height: var(--mk-size-control-lg);
  padding: 0 var(--mk-space-5);
  font-size: var(--mk-font-size-md);
}

.mk-button--primary {
  background: var(--mk-color-action-primary);
  color: var(--mk-color-text-on-action);
}

.mk-button--primary:hover:not(:disabled) {
  background: var(--mk-color-action-primary-hover);
}

.mk-button--primary:active:not(:disabled) {
  background: var(--mk-color-action-primary-active);
}

.mk-button--secondary {
  border-color: var(--mk-color-border-default);
  background: var(--mk-color-bg-control);
  color: var(--mk-color-text-primary);
}

.mk-button--secondary:hover:not(:disabled) {
  border-color: var(--mk-color-border-interactive);
  background: var(--mk-color-bg-hover);
}

.mk-button--secondary:active:not(:disabled) {
  background: var(--mk-color-bg-selected);
}

.mk-button--ghost {
  background: transparent;
  color: var(--mk-color-text-secondary);
}

.mk-button--ghost:hover:not(:disabled) {
  background: var(--mk-color-bg-hover);
  color: var(--mk-color-text-primary);
}

.mk-button--ghost:active:not(:disabled) {
  background: var(--mk-color-bg-selected);
}

.mk-button:focus-visible {
  outline: var(--mk-border-width-strong) solid var(--mk-color-border-focus);
  outline-offset: var(--mk-space-1);
}

.mk-button:disabled {
  cursor: not-allowed;
  opacity: var(--mk-opacity-disabled);
}

.mk-button__spinner {
  width: var(--mk-size-icon-sm);
  height: var(--mk-size-icon-sm);
  border: var(--mk-border-width-strong) solid currentcolor;
  border-right-color: transparent;
  border-radius: var(--mk-radius-full);
  animation: mk-button-spin var(--mk-duration-slow) linear infinite;
}

.mk-button__label {
  display: inline-flex;
  align-items: center;
}

@keyframes mk-button-spin {
  to {
    transform: rotate(360deg);
  }
}

@media (prefers-reduced-motion: reduce) {
  .mk-button {
    transition: none;
  }

  .mk-button__spinner {
    animation: none;
  }
}
</style>
