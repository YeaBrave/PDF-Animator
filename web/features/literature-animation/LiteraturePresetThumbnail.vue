<!-- 实际预设采样帧：仅卡片悬停时才挂载动态播放器。 -->
<script setup lang="ts">
import { computed } from 'vue';
import { presetPaper, presetPaperRatios } from './preset-demo';
import { resolveLiteratureFrame } from './core/shared/frame.mjs';
import { getPreset } from './core/src/templates/LiteraturePresets/catalog';
import { getPresetTiming, samplePreset } from './core/src/templates/LiteraturePresets/focus-scenarios';

const props = defineProps<{ presetId: string }>();
const { width, height } = resolveLiteratureFrame();

const layout = computed(() => {
  const preset = getPreset(props.presetId);
  const input = {
    pages: Array.from({ length: preset.defaultPages }, (_, i) => i + 1),
    focusCues: [],
  };
  const { introEnd } = getPresetTiming(preset, input);
  // 取编辑器入场的最后一个60fps帧，避开抽页与离场。
  const { camera, pages } = samplePreset(preset, introEnd - 1 / 60, input, presetPaperRatios(input.pages));
  return {
    transform: `translate(${width / 2} ${height / 2}) scale(${camera.scale}) translate(${-camera.centerX} ${-camera.centerY})`,
    pages: [...pages].sort((a, b) => a.zIndex - b.zIndex),
  };
});
</script>

<template>
  <svg
    class="preset-thumbnail"
    :viewBox="`0 0 ${width} ${height}`"
    width="160"
    height="90"
    aria-hidden="true"
    focusable="false"
  >
    <g :transform="layout.transform">
      <image
        v-for="page in layout.pages"
        :key="page.page"
        :href="presetPaper(page.page)"
        preserveAspectRatio="none"
        :x="page.x"
        :y="page.y"
        :width="page.width"
        :height="page.height"
        :transform="`rotate(${page.rotation} ${page.x + page.width / 2} ${page.y + page.height / 2})`"
      />
    </g>
  </svg>
</template>

<style scoped>
.preset-thumbnail {
  display: block;
  width: 100%;
  height: auto;
  border-radius: 4px;
  background: #1a1c20;
}
</style>
