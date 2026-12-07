<template>
  <div class="search-engine-page">
    <header class="zen-header">
      <div class="zen-brand">
        <img
          v-if="showCustomLogo"
          class="zen-logo-image"
          :src="normalizedSiteLogo"
          :alt="displaySiteTitle"
          @error="logoLoadFailed = true"
        />
        <img
          v-else
          class="zen-logo-image"
          src="/logo.svg"
          :alt="displaySiteTitle"
        />
        <span>{{ displaySiteTitle }}</span>
      </div>

      <div class="zen-header-actions">
        <button
          v-if="!authStore.isAuthenticated"
          type="button"
          class="zen-submit-link"
          @click="showSubmissionModal = true"
        >
          推荐站点
        </button>
        <router-link to="/sites" class="zen-nav-link">
          站点库 ↗
        </router-link>
      </div>
    </header>

    <main class="zen-main">
      <div class="zen-engines" role="tablist" aria-label="搜索引擎">
        <button
          v-for="(engine, idx) in searchEngines"
          :key="engine.id"
          type="button"
          role="tab"
          :aria-selected="currentEngine.id === engine.id"
          class="zen-engine"
          :class="{ active: currentEngine.id === engine.id }"
          @click="currentEngine = engine"
        >
          <span class="zen-idx">0{{ idx + 1 }}</span>
          <span>{{ engine.name }}</span>
        </button>
      </div>

      <div class="zen-prompt-row">
        <input
          v-model="searchQuery"
          type="text"
          class="zen-input"
          :placeholder="currentEngine.placeholder"
          aria-label="搜索关键词"
          autofocus
          @keyup.enter="handleSearch"
        />
        <button
          v-if="searchQuery"
          type="button"
          class="zen-clear"
          title="清空"
          @click="searchQuery = ''"
        >
          ×
        </button>
        <button
          type="button"
          class="zen-submit"
          :disabled="!searchQuery.trim()"
          title="搜索 (Enter)"
          @click="handleSearch"
        >
          ↵
        </button>
      </div>

      <section v-if="shortcuts.length > 0 || authStore.isAuthenticated" class="zen-shortcuts" aria-label="快捷方式">
        <div
          v-for="shortcut in shortcuts"
          :key="shortcut.id || shortcut.url"
          class="zen-shortcut-wrap"
        >
          <button
            type="button"
            class="zen-shortcut-pill"
            :title="shortcut.url"
            @click="openShortcut(shortcut.url)"
          >
            {{ shortcut.name }}
          </button>
          <button
            v-if="authStore.isAuthenticated && shortcut.id"
            type="button"
            class="zen-pill-menu-btn"
            title="快捷方式选项"
            aria-label="快捷方式选项"
            :aria-expanded="activeShortcutMenuId === shortcut.id"
            @click.stop="toggleShortcutMenu(shortcut.id)"
          >
            <AppIcon name="moreVertical" :size="12" />
          </button>

          <div
            v-if="authStore.isAuthenticated && shortcut.id && activeShortcutMenuId === shortcut.id"
            class="shortcut-options"
            @click.stop
          >
            <button type="button" @click="openEditShortcutModal(shortcut)">
              <AppIcon name="editMode" :size="15" />
              <span>修改快捷方式</span>
            </button>
            <button type="button" class="danger" @click="removeShortcut(shortcut.id)">
              <AppIcon name="trash" :size="15" />
              <span>移除</span>
            </button>
          </div>
        </div>

        <button
          v-if="authStore.isAuthenticated"
          type="button"
          class="zen-shortcut-pill zen-shortcut-add"
          @click="openShortcutModal"
        >
          + 添加快捷方式
        </button>
      </section>
    </main>

    <SiteSubmissionModal
      v-if="showSubmissionModal"
      @close="showSubmissionModal = false"
      @submitted="handleSubmitted"
    />

    <teleport to="body">
      <div v-if="showShortcutModal" class="shortcut-modal" @click.self="closeShortcutModal">
        <form class="shortcut-dialog" @submit.prevent="saveShortcut">
          <div class="shortcut-dialog-header">
            <h2>{{ editingShortcutId ? '修改快捷方式' : '添加快捷方式' }}</h2>
            <button class="shortcut-dialog-close" type="button" title="关闭" @click="closeShortcutModal">×</button>
          </div>

          <label class="shortcut-field">
            <span>名称</span>
            <input
              v-model="shortcutForm.name"
              type="text"
              maxlength="18"
              autocomplete="off"
              placeholder="例如 GitHub"
            />
          </label>

          <label class="shortcut-field">
            <span>URL</span>
            <input
              v-model="shortcutForm.url"
              type="text"
              autocomplete="off"
              placeholder="example.com"
            />
          </label>

          <p v-if="shortcutError" class="shortcut-error">{{ shortcutError }}</p>

          <div class="shortcut-actions">
            <button class="shortcut-cancel" type="button" @click="closeShortcutModal">取消</button>
            <button class="shortcut-save" type="submit">完成</button>
          </div>
        </form>
      </div>
    </teleport>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { useShortcutsStore } from '@/stores/shortcuts'
import { useSettingsStore } from '@/stores/settings'
import SiteSubmissionModal from '@/components/common/SiteSubmissionModal.vue'
import AppIcon from '@/components/common/AppIcon.vue'
import type { Shortcut } from '@/stores/shortcuts'

interface SearchEngine {
  id: string
  name: string
  urlTemplate: string
  placeholder: string
}

const searchEngines: SearchEngine[] = [
  {
    id: 'google',
    name: 'Google',
    urlTemplate: 'https://www.google.com/search?q={query}',
    placeholder: '在 Google 中搜索...'
  },
  {
    id: 'bing',
    name: 'Bing',
    urlTemplate: 'https://www.bing.com/search?q={query}',
    placeholder: '在 Bing 中搜索...'
  },
  {
    id: 'baidu',
    name: '百度',
    urlTemplate: 'https://www.baidu.com/s?wd={query}',
    placeholder: '百度一下，你就知道'
  },
  {
    id: 'github',
    name: 'GitHub',
    urlTemplate: 'https://github.com/search?q={query}&type=repositories',
    placeholder: '搜索 GitHub 仓库...'
  }
]

const currentEngine = ref<SearchEngine>(searchEngines[0])
const searchQuery = ref('')
const authStore = useAuthStore()
const shortcutsStore = useShortcutsStore()
const settingsStore = useSettingsStore()
const shortcuts = computed(() => shortcutsStore.shortcuts)
const displaySiteTitle = computed(() => settingsStore.siteTitle.trim() || 'Nav')
const logoLoadFailed = ref(false)
const normalizedSiteLogo = computed(() => normalizeLogoUrl(settingsStore.siteLogo))
const showCustomLogo = computed(() => Boolean(normalizedSiteLogo.value) && !logoLoadFailed.value)
const showShortcutModal = ref(false)
const showSubmissionModal = ref(false)
const activeShortcutMenuId = ref<number | null>(null)
const editingShortcutId = ref<number | null>(null)
const shortcutForm = ref({
  name: '',
  url: ''
})
const shortcutError = ref('')

onMounted(() => {
  shortcutsStore.fetchShortcuts()
  window.addEventListener('click', closeShortcutMenu)
})

onBeforeUnmount(() => {
  window.removeEventListener('click', closeShortcutMenu)
})

watch(normalizedSiteLogo, () => {
  logoLoadFailed.value = false
})

function handleSearch() {
  if (!searchQuery.value.trim()) return

  const url = currentEngine.value.urlTemplate.replace(
    '{query}',
    encodeURIComponent(searchQuery.value.trim())
  )

  window.open(url, '_blank', 'noopener,noreferrer')
  searchQuery.value = ''
}

function getFallbackShortcutIcon(url: string) {
  try {
    const hostname = new URL(normalizeShortcutUrl(url)).hostname
    return hostname ? `https://www.google.com/s2/favicons?domain=${hostname}&sz=128` : null
  } catch {
    return null
  }
}

function normalizeLogoUrl(url: string) {
  const trimmedUrl = url.trim().slice(0, 500)

  if (!trimmedUrl) return ''
  if (trimmedUrl.startsWith('/') && !trimmedUrl.startsWith('//')) return trimmedUrl
  if (/^https?:\/\//i.test(trimmedUrl)) return trimmedUrl

  return ''
}

function normalizeShortcutUrl(url: string) {
  const trimmedUrl = url.trim()

  if (!trimmedUrl) return ''
  if (trimmedUrl.startsWith('/') || trimmedUrl.startsWith('#')) return trimmedUrl
  if (/^[a-z][a-z\d+\-.]*:\/\//i.test(trimmedUrl)) return trimmedUrl

  return `https://${trimmedUrl}`
}

function isValidShortcutUrl(url: string) {
  if (url.startsWith('/') || url.startsWith('#')) return true

  try {
    const parsedUrl = new URL(url)
    return parsedUrl.protocol === 'http:' || parsedUrl.protocol === 'https:'
  } catch {
    return false
  }
}

function openShortcut(url: string) {
  closeShortcutMenu()
  window.open(normalizeShortcutUrl(url), '_blank', 'noopener,noreferrer')
}

function openShortcutModal() {
  editingShortcutId.value = null
  activeShortcutMenuId.value = null
  shortcutForm.value = {
    name: '',
    url: ''
  }
  shortcutError.value = ''
  showShortcutModal.value = true
}

function openEditShortcutModal(shortcut: Shortcut) {
  if (!shortcut.id) return

  editingShortcutId.value = shortcut.id
  activeShortcutMenuId.value = null
  shortcutForm.value = {
    name: shortcut.name,
    url: shortcut.url
  }
  shortcutError.value = ''
  showShortcutModal.value = true
}

function closeShortcutModal() {
  showShortcutModal.value = false
  shortcutError.value = ''
  editingShortcutId.value = null
}

function toggleShortcutMenu(id?: number) {
  if (!id) return
  activeShortcutMenuId.value = activeShortcutMenuId.value === id ? null : id
}

function closeShortcutMenu() {
  activeShortcutMenuId.value = null
}

async function saveShortcut() {
  const name = shortcutForm.value.name.trim()
  const url = normalizeShortcutUrl(shortcutForm.value.url)

  if (!name || !url) {
    shortcutError.value = '请填写名称和 URL'
    return
  }

  if (!isValidShortcutUrl(url)) {
    shortcutError.value = '请输入有效的 URL'
    return
  }

  const success = editingShortcutId.value
    ? await shortcutsStore.updateShortcut(editingShortcutId.value, {
      name,
      url,
      icon: getFallbackShortcutIcon(url)
    })
    : await shortcutsStore.createShortcut({
      name,
      url,
      icon: getFallbackShortcutIcon(url),
      sort: shortcuts.value.length
    })

  if (success) {
    closeShortcutModal()
    return
  }

  shortcutError.value = shortcutsStore.error || '保存失败'
}

function removeShortcut(id?: number) {
  if (!id) return
  activeShortcutMenuId.value = null
  shortcutsStore.deleteShortcut(id)
}

function handleSubmitted() {
  window.setTimeout(() => {
    showSubmissionModal.value = false
  }, 1200)
}
</script>

<style scoped>
.search-engine-page {
  min-height: 100vh;
  padding: 28px 36px;
  display: flex;
  flex-direction: column;
  color: #f8fafc;
}

.zen-header {
  max-width: 1080px;
  width: 100%;
  margin: 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.zen-brand {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  font-family: var(--font-mono);
  font-size: 14px;
  font-weight: 700;
  letter-spacing: 0.06em;
  opacity: 0.9;
}

.zen-logo-image {
  width: 26px;
  height: 26px;
  object-fit: contain;
}

.zen-header-actions {
  display: inline-flex;
  align-items: center;
  gap: 18px;
}

.zen-submit-link {
  font-size: 13px;
  font-weight: 500;
  color: #94a3b8;
  transition: color var(--transition-fast);
}

.zen-submit-link:hover {
  color: #f8fafc;
}

.zen-nav-link {
  font-size: 13.5px;
  font-weight: 600;
  color: #93c5fd;
  border-bottom: 1px solid rgba(147, 197, 253, 0.4);
  padding-bottom: 2px;
  transition: color var(--transition-fast), border-color var(--transition-fast);
}

.zen-nav-link:hover {
  color: #ffffff;
  border-bottom-color: #ffffff;
}

:global(.theme-cyberpunk) .zen-nav-link {
  color: #22d3ee;
  border-bottom-color: rgba(34, 211, 238, 0.45);
}

.zen-main {
  flex: 1;
  max-width: 780px;
  width: 100%;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  justify-content: center;
  padding-bottom: 10vh;
}

.zen-engines {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 22px;
}

.zen-engine {
  position: relative;
  display: inline-flex;
  align-items: baseline;
  gap: 6px;
  padding: 5px 10px;
  border-radius: 999px;
  font-size: 14.5px;
  color: rgba(148, 163, 184, 0.68);
  transition: color var(--transition-fast), background-color var(--transition-fast);
}

.zen-engine:hover {
  color: #e2e8f0;
  background: rgba(255, 255, 255, 0.05);
}

.zen-engine:focus-visible {
  outline: none;
  box-shadow: inset 0 0 0 1px rgba(59, 130, 246, 0.65);
  color: #ffffff;
}

.zen-idx {
  font-family: var(--font-mono);
  font-size: 11px;
  opacity: 0.55;
}

.zen-engine.active {
  color: #ffffff;
  font-weight: 600;
  background: rgba(59, 130, 246, 0.14);
  box-shadow: inset 0 0 0 1px rgba(59, 130, 246, 0.36);
}

.zen-engine.active .zen-idx {
  color: #60a5fa;
  opacity: 1;
}

:global(.theme-cyberpunk) .zen-engine.active {
  background: rgba(34, 211, 238, 0.12);
  box-shadow: inset 0 0 0 1px rgba(34, 211, 238, 0.45);
}

:global(.theme-cyberpunk) .zen-engine.active .zen-idx {
  color: #22d3ee;
}

.zen-prompt-row {
  position: relative;
  display: flex;
  align-items: center;
  gap: 12px;
  padding-bottom: 12px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.18);
}

.zen-prompt-row::after {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  bottom: -1px;
  height: 2px;
  background: linear-gradient(90deg, var(--primary-color), #60a5fa 55%, rgba(96, 165, 250, 0.2));
  transform: scaleX(0);
  transform-origin: left center;
  transition: transform 220ms cubic-bezier(0.2, 0.8, 0.2, 1);
  pointer-events: none;
}

.zen-prompt-row:focus-within::after {
  transform: scaleX(1);
}

:global(.theme-cyberpunk) .zen-prompt-row::after {
  background: linear-gradient(90deg, #22d3ee, #ec4899 75%, rgba(236, 72, 153, 0.2));
}

.zen-input {
  flex: 1;
  min-width: 0;
  border: 0;
  outline: none;
  background: transparent;
  color: #ffffff;
  font-size: clamp(24px, 3.6vw, 38px);
  font-weight: 600;
  letter-spacing: -0.02em;
}

.zen-input:focus,
.zen-input:focus-visible {
  outline: none;
  box-shadow: none;
}

.zen-input::placeholder {
  color: rgba(148, 163, 184, 0.38);
}

.zen-clear {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.12);
  color: #f8fafc;
  font-size: 18px;
  line-height: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.zen-clear:hover {
  background: rgba(255, 255, 255, 0.22);
}

.zen-submit {
  width: 44px;
  height: 44px;
  flex-shrink: 0;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.1);
  color: #ffffff;
  font-family: var(--font-mono);
  font-size: 18px;
  transition: background-color var(--transition-fast);
}

.zen-submit:not(:disabled):hover {
  background: var(--primary-color);
}

:global(.theme-cyberpunk) .zen-submit:not(:disabled):hover {
  background: #22d3ee;
  color: #050710;
}

.zen-submit:disabled {
  opacity: 0.3;
  cursor: not-allowed;
}

.zen-shortcuts {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 32px;
}

.zen-shortcut-wrap {
  position: relative;
  display: inline-flex;
  align-items: center;
}

.zen-shortcut-pill {
  padding: 7px 14px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  color: #cbd5e1;
  font-size: 13px;
  transition: border-color var(--transition-fast), color var(--transition-fast), background-color var(--transition-fast), box-shadow var(--transition-fast);
}

.zen-shortcut-pill:hover {
  border-color: rgba(255, 255, 255, 0.42);
  color: #ffffff;
  background: rgba(255, 255, 255, 0.06);
}

.zen-shortcut-pill:focus-visible {
  outline: none;
  border-color: var(--primary-color);
  box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.25);
  color: #ffffff;
}

.zen-shortcut-add {
  border-style: dashed;
  color: #93c5fd;
  border-color: rgba(147, 197, 253, 0.35);
}

.zen-pill-menu-btn {
  width: 22px;
  height: 22px;
  margin-left: -10px;
  margin-right: 4px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: rgba(15, 23, 42, 0.85);
  color: #e2e8f0;
  opacity: 0;
  transition: opacity var(--transition-fast);
}

.zen-shortcut-wrap:hover .zen-pill-menu-btn,
.zen-pill-menu-btn[aria-expanded="true"] {
  opacity: 1;
}

.shortcut-options {
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  z-index: 20;
  width: 164px;
  padding: 6px;
  border-radius: 10px;
  background: rgba(15, 23, 42, 0.96);
  color: #f8fafc;
  border: 1px solid rgba(255, 255, 255, 0.14);
  box-shadow: var(--shadow-lg);
}

.shortcut-options button {
  width: 100%;
  height: 34px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: inherit;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 10px;
  font-size: 13px;
  text-align: left;
}

.shortcut-options button:hover {
  background: rgba(255, 255, 255, 0.1);
}

.shortcut-options button.danger {
  color: #fca5a5;
}

.shortcut-modal {
  position: fixed;
  inset: 0;
  z-index: 1200;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--spacing-lg);
  background: rgba(2, 6, 23, 0.62);
}

.shortcut-dialog {
  width: min(100%, 420px);
  padding: 22px;
  border-radius: var(--radius-lg);
  background: #ffffff;
  color: #0f172a;
  box-shadow: var(--shadow-lg);
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.shortcut-dialog-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--spacing-md);
}

.shortcut-dialog-header h2 {
  font-size: 18px;
  font-weight: 700;
}

.shortcut-dialog-close {
  width: 30px;
  height: 30px;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: inherit;
  font-size: 22px;
  line-height: 1;
}

.shortcut-dialog-close:hover {
  background: rgba(0, 0, 0, 0.06);
}

.shortcut-field {
  display: flex;
  flex-direction: column;
  gap: 8px;
  font-size: 13px;
  color: #475569;
}

.shortcut-field input {
  height: 42px;
  border: 1px solid rgba(15, 23, 42, 0.14);
  border-radius: var(--radius-sm);
  padding: 0 12px;
  background: #f8fafc;
  color: #0f172a;
  font-size: 14px;
}

.shortcut-field input:focus {
  border-color: var(--primary-color);
  background: #ffffff;
}

.shortcut-error {
  margin: -4px 0 0;
  color: #dc2626;
  font-size: 13px;
}

.shortcut-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}

.shortcut-cancel,
.shortcut-save {
  height: 36px;
  padding: 0 18px;
  border-radius: var(--radius-sm);
  font-size: 14px;
  font-weight: 600;
}

.shortcut-cancel {
  color: #64748b;
}

.shortcut-cancel:hover {
  background: rgba(0, 0, 0, 0.06);
}

.shortcut-save {
  background: var(--primary-color);
  color: white;
}

@media (max-width: 768px) {
  .search-engine-page {
    padding: 18px 20px;
  }

  .zen-engines {
    gap: 16px;
  }

  .zen-submit {
    width: 38px;
    height: 38px;
    font-size: 16px;
  }
}
</style>
