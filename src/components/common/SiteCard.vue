<template>
  <div
    class="site-card"
    :class="{
      'is-featured': featured,
      'is-dragging': isDragging,
      'is-editing': showActions
    }"
    :draggable="isDraggable"
    @click="handleCardClick"
    @dragstart="handleDragStart"
    @dragend="handleDragEnd"
  >
    <div class="card-top">
      <div class="card-icon">
        <div
          v-if="brandIcon"
          class="brand-icon-shell"
          :class="`brand-${brandIcon.id}`"
          :title="brandIcon.title"
        >
          <svg class="brand-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path :d="brandIcon.path"></path>
          </svg>
        </div>
        <div v-else-if="shouldShowIconImage" class="favicon-shell">
          <img
            :src="proxiedIconUrl"
            :alt="decodedName"
            loading="lazy"
            decoding="async"
            @error="handleIconError"
          />
        </div>
        <div v-else class="icon-placeholder" :title="decodedName">
          <span>{{ defaultIconText }}</span>
        </div>
      </div>

      <div v-if="showActions" class="card-actions-corner" :class="{ 'has-shortcut': isShortcut }">
        <button
          type="button"
          class="btn-move-corner"
          @click.stop="$emit('move', site)"
          title="移动到分类"
          aria-label="移动到分类"
        >
          <AppIcon name="move" :size="13" />
        </button>
        <button
          type="button"
          class="btn-shortcut-corner"
          :class="{ active: isShortcut }"
          @click.stop="handleShortcutToggle"
          :title="isShortcut ? '从快捷方式移除' : '添加到快捷方式'"
          :aria-label="isShortcut ? '从快捷方式移除' : '添加到快捷方式'"
        >
          <AppIcon :name="isShortcut ? 'star' : 'starOutline'" :size="13" />
        </button>
        <button
          type="button"
          class="btn-delete-corner"
          @click.stop="$emit('delete', site)"
          title="删除"
          aria-label="删除"
        >
          <AppIcon name="close" :size="13" />
        </button>
      </div>
      <span v-else class="card-open-arrow" aria-hidden="true">↗</span>
    </div>

    <div class="card-body">
      <h3 class="card-title">{{ decodedName }}</h3>
      <p class="card-description">{{ decodedDescription || '点击访问站点资源' }}</p>
      <div class="card-meta">
        <span class="card-domain">{{ siteDomain || site.url }}</span>
        <span v-if="showCategoryBadge && site.category" class="card-category-badge">
          {{ site.category }}
        </span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import type { Site } from '@/stores/sites'
import { useShortcutsStore } from '@/stores/shortcuts'
import AppIcon from './AppIcon.vue'

interface Props {
  site: Site
  showActions?: boolean
  canDrag?: boolean
  showCategoryBadge?: boolean
  featured?: boolean
}

const props = defineProps<Props>()
const emit = defineEmits<{
  edit: [site: Site]
  delete: [site: Site]
  move: [site: Site]
  dragStart: [site: Site]
  dragEnd: [site: Site]
  enterEditMode: []
}>()

const isDragging = ref(false)
const iconLoadFailed = ref(false)
const shortcutsStore = useShortcutsStore()
const isShortcut = computed(() => shortcutsStore.isSiteShortcut(props.site))
const isDraggable = computed(() => Boolean(props.canDrag || props.showActions))
const shouldShowIconImage = computed(() => Boolean(props.site.icon && proxiedIconUrl.value && !iconLoadFailed.value))
const brandIcon = computed(() => getBrandIcon(props.site))

const decodedName = computed(() => decodeHtmlEntities(props.site.name))
const decodedDescription = computed(() => decodeHtmlEntities(props.site.description || ''))

const siteDomain = computed(() => {
  return getHost(props.site.url).replace(/^www\./, '')
})

const defaultIconText = computed(() => {
  const trimmedName = decodedName.value.trim()
  if (!trimmedName) return '?'
  return trimmedName.slice(0, 1).toUpperCase()
})

const brandIcons = {
  github: {
    id: 'github',
    title: 'GitHub',
    path: 'M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12'
  },
  cloudflare: {
    id: 'cloudflare',
    title: 'Cloudflare',
    path: 'M16.5088 16.8447c.1475-.5068.0908-.9707-.1553-1.3154-.2246-.3164-.6045-.499-1.0615-.5205l-8.6592-.1123a.1559.1559 0 0 1-.1333-.0713c-.0283-.042-.0351-.0986-.021-.1553.0278-.084.1123-.1484.2036-.1562l8.7359-.1123c1.0351-.0489 2.1601-.8868 2.5537-1.9136l.499-1.3013c.0215-.0561.0293-.1128.0147-.168-.5625-2.5463-2.835-4.4453-5.5499-4.4453-2.5039 0-4.6284 1.6177-5.3876 3.8614-.4927-.3658-1.1187-.5625-1.794-.499-1.2026.119-2.1665 1.083-2.2861 2.2856-.0283.31-.0069.6128.0635.894C1.5683 13.171 0 14.7754 0 16.752c0 .1748.0142.3515.0352.5273.0141.083.0844.1475.1689.1475h15.9814c.0909 0 .1758-.0645.2032-.1553l.12-.4268zm2.7568-5.5634c-.0771 0-.1611 0-.2383.0112-.0566 0-.1054.0415-.127.0976l-.3378 1.1744c-.1475.5068-.0918.9707.1543 1.3164.2256.3164.6055.498 1.0625.5195l1.8437.1133c.0557 0 .1055.0263.1329.0703.0283.043.0351.1074.0214.1562-.0283.084-.1132.1485-.204.1553l-1.921.1123c-1.041.0488-2.1582.8867-2.5527 1.914l-.1406.3585c-.0283.0713.0215.1416.0986.1416h6.5977c.0771 0 .1474-.0489.169-.126.1122-.4082.1757-.837.1757-1.2803 0-2.6025-2.125-4.727-4.7344-4.727'
  }
} as const

type BrandIconKey = keyof typeof brandIcons

function decodeHtmlEntities(value: string) {
  if (!value || !value.includes('&')) return value

  // 仅解码常见 HTML 字符实体，避免网页元信息抓取后出现 &#x27; / &amp; 字面量。
  return value
    .replace(/&#x27;|&#39;|&apos;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
}

function getHost(value: string | undefined) {
  if (!value) return ''

  try {
    return new URL(value).hostname.toLowerCase()
  } catch {
    return ''
  }
}

function getBrandIcon(site: Site) {
  const haystack = [
    site.name,
    site.url,
    site.icon,
    getHost(site.url),
    getHost(site.icon)
  ].filter(Boolean).join(' ').toLowerCase()

  let key: BrandIconKey | '' = ''

  if (haystack.includes('github.com') || /\bgithub\b/.test(haystack)) {
    key = 'github'
  } else if (
    haystack.includes('cloudflare.com') ||
    haystack.includes('pages.cloudflare') ||
    haystack.includes('workers.cloudflare') ||
    /\bcloudflare\b/.test(haystack)
  ) {
    key = 'cloudflare'
  }

  return key ? brandIcons[key] : null
}

const proxiedIconUrl = computed(() => {
  if (!props.site.icon) return ''

  if (props.site.icon.startsWith('/api/icon-proxy')) {
    return props.site.icon
  }

  if (props.site.icon.includes('google.com/s2/favicons')) {
    return props.site.icon
  }

  if (props.site.icon.startsWith('http://') || props.site.icon.startsWith('https://')) {
    return `/api/icon-proxy?url=${encodeURIComponent(props.site.icon)}`
  }

  return props.site.icon
})

watch(() => props.site.icon, () => {
  iconLoadFailed.value = false
})

async function handleShortcutToggle() {
  await shortcutsStore.toggleSiteShortcut(props.site)
}

function handleCardClick() {
  if (props.showActions) {
    emit('edit', props.site)
    return
  }

  if (props.site.url) {
    window.open(props.site.url, '_blank', 'noopener,noreferrer')
  }
}

function handleDragStart(e: DragEvent) {
  if (!isDraggable.value) return

  if (!props.showActions) {
    emit('enterEditMode')
  }

  isDragging.value = true
  emit('dragStart', props.site)
  e.dataTransfer!.effectAllowed = 'move'
  e.dataTransfer!.setData('text/plain', 'site')
  e.dataTransfer!.setData('application/json', JSON.stringify(props.site))
}

function handleDragEnd() {
  isDragging.value = false
  emit('dragEnd', props.site)
}

function handleIconError() {
  iconLoadFailed.value = true
}
</script>

<style scoped>
.site-card {
  position: relative;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 14px;
  padding: 18px;
  border-radius: 16px;
  background: var(--appearance-card-bg);
  color: var(--appearance-card-text-color);
  border: 1px solid color-mix(in srgb, var(--appearance-card-border-color) 16%, transparent);
  cursor: pointer;
  overflow: hidden;
  contain: layout style;
  transition: transform var(--transition-fast), border-color var(--transition-fast), background-color var(--transition-fast);
}

.site-card.is-featured {
  grid-column: span 2;
}

.site-card.is-editing {
  border-style: dashed;
}

.site-card.is-dragging {
  opacity: 0.72;
  border-color: var(--primary-color);
  transform: scale(0.98);
}

.card-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.card-icon {
  width: 40px;
  height: 40px;
  flex-shrink: 0;
  border-radius: 11px;
  transition: transform var(--transition-fast);
}

.site-card:hover .card-icon {
  transform: scale(1.04);
}

.favicon-shell,
.brand-icon-shell,
.icon-placeholder {
  width: 100%;
  height: 100%;
  border-radius: 11px;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}

.favicon-shell {
  padding: 7px;
  background: rgba(248, 250, 252, 0.96);
  border: 1px solid rgba(255, 255, 255, 0.45);
}

.favicon-shell img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  display: block;
  border-radius: 3px;
}

.brand-icon-shell {
  color: #0f172a;
  background: rgba(248, 250, 252, 0.96);
  border: 1px solid rgba(255, 255, 255, 0.45);
}

.brand-icon {
  width: 22px;
  height: 22px;
  fill: currentColor;
}

.brand-cloudflare .brand-icon {
  width: 25px;
  height: 25px;
}

.icon-placeholder {
  background: linear-gradient(135deg, var(--primary-color), var(--secondary-color));
  color: #ffffff;
  border: 1px solid rgba(255, 255, 255, 0.22);
}

.icon-placeholder span {
  font-size: 16px;
  font-weight: 800;
  line-height: 1;
}

:global(.theme-cyberpunk) .favicon-shell {
  background: rgba(248, 250, 252, 0.94);
  border-color: rgba(34, 211, 238, 0.55);
}

:global(.theme-cyberpunk) .brand-icon-shell {
  color: #22d3ee;
  background: rgba(10, 15, 34, 0.96);
  border-color: rgba(34, 211, 238, 0.6);
}

:global(.theme-cyberpunk) .icon-placeholder {
  background: linear-gradient(135deg, #0a0f22, #31105e 60%, #06b6d4);
  color: #22d3ee;
  border-color: rgba(34, 211, 238, 0.6);
}

.card-open-arrow {
  font-size: 14px;
  line-height: 1;
  color: var(--appearance-card-text-color);
  opacity: 0.42;
  transition: transform var(--transition-fast), opacity var(--transition-fast);
}

.site-card:hover .card-open-arrow {
  opacity: 0.92;
  transform: translate(2px, -2px);
}

/* 编辑模式右上角管理胶囊 */
.card-actions-corner {
  display: flex;
  gap: 4px;
  padding: 3px;
  border-radius: 999px;
  background: rgba(9, 13, 22, 0.84);
  border: 1px solid rgba(255, 255, 255, 0.16);
}

.btn-move-corner,
.btn-shortcut-corner,
.btn-delete-corner {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: rgba(248, 250, 252, 0.78);
  transition: background-color var(--transition-fast), color var(--transition-fast);
}

.btn-move-corner:hover {
  background: var(--primary-color);
  color: #ffffff;
}

.btn-shortcut-corner.active,
.btn-shortcut-corner:hover {
  background: rgba(250, 204, 21, 0.95);
  color: #0f172a;
}

.btn-delete-corner:hover {
  background: #ef4444;
  color: #ffffff;
}

.card-body {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.card-title {
  color: var(--appearance-card-text-color);
  font-size: 15.5px;
  font-weight: var(--appearance-card-font-weight);
  line-height: 1.35;
  margin-bottom: 5px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.card-description {
  color: var(--appearance-card-text-color);
  font-size: 13px;
  line-height: 1.5;
  opacity: 0.66;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  word-break: break-word;
  margin-bottom: 10px;
  min-height: 39px;
}

.card-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
}

.card-domain {
  color: var(--appearance-card-text-color);
  opacity: 0.45;
  font-family: var(--font-mono);
  font-size: 11px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.card-category-badge {
  flex-shrink: 0;
  max-width: 100px;
  padding: 2px 8px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--primary-color) 24%, rgba(15, 23, 42, 0.65));
  border: 1px solid color-mix(in srgb, var(--primary-color) 45%, transparent);
  color: var(--appearance-card-text-color);
  font-size: 11px;
  font-weight: 500;
  line-height: 1.3;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

@media (max-width: 768px) {
  .site-card.is-featured {
    grid-column: span 1;
  }
}
</style>
