import {createApp, h} from 'vue';
import {createRouter, createWebHistory, RouterView} from 'vue-router';
import '@astryxdesign/theme-neutral/fonts.css';
import '@astryxdesign/core/astryx.css';
import '@astryxdesign/theme-neutral/theme.css';
import './design-system/tokens.css';
import './design-system/base.css';
import LiteratureAnimationPage from './features/literature-animation/LiteratureAnimationPage.vue';

const router = createRouter({
  history: createWebHistory(),
  routes: [{path: '/', component: LiteratureAnimationPage}, {path: '/:pathMatch(.*)*', redirect: '/'}],
});

createApp({render: () => h(RouterView)}).use(router).mount('#app');
