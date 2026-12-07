<template>
  <div class="home-view">
    <header class="home-header">
      <div class="title-area">
        <router-link
          to="/"
          class="site-title"
          :title="`${displaySiteTitle || 'Nav'} · 前往搜索页`"
          :aria-label="displaySiteTitle || '前往搜索页'"
        >
          <img
            v-if="showCustomLogo"
            class="site-title-logo-image"
            :src="normalizedSiteLogo"
            alt="Logo"
            @error="logoLoadFailed = true"
          />
          <img
            v-else
            class="site-title-logo-image"
            src="/logo.svg"
            alt="Logo"
          />
          <span class="site-title-text">{{ displaySiteTitle || 'Nav' }}</span>
        </router-link>
        <PrivacyHotspot @changed="refreshSiteData" />
      </div>

      <div class="header-actions">
        <div class="site-search-box">
          <AppIcon name="search" :size="15" />
          <input
            ref="searchInputEl"
            v-model="siteSearchQuery"
            type="search"
            placeholder="筛选全部章节..."
            autocomplete="off"
          />
          <button
            v-if="siteSearchQuery"
            class="btn-clear-search"
            type="button"
            title="清空搜索 (Esc)"
            @click="siteSearchQuery = ''"
          >
            ×
          </button>
          <kbd v-else class="search-kbd" aria-hidden="true">/</kbd>
        </div>

        <router-link to="/" class="mag-btn" title="搜索页">
          搜索页
        </router-link>

        <template v-if="authStore.isAuthenticated">
          <button
            type="button"
            class="btn-admin btn-docs"
            title="MCP 接入文档"
            aria-label="MCP 接入文档"
            @click="showDocsModal = true"
          >
            <AppIcon name="docs" :size="15" />
          </button>
          <button
            v-if="privacyStore.isUnlocked"
            type="button"
            class="btn-admin btn-vault"
            title="随身记录"
            aria-label="随身记录"
            @click="showVaultModal = true"
          >
            <AppIcon name="records" :size="15" />
          </button>
          <button
            type="button"
            class="btn-admin btn-review"
            title="投稿审核"
            aria-label="投稿审核"
            @click="showReviewModal = true"
          >
            <AppIcon name="review" :size="15" />
          </button>
          <button
            type="button"
            class="btn-admin btn-import-cf"
            title="同步 Cloudflare 项目"
            aria-label="同步 Cloudflare 项目"
            @click="showImportModal = true"
          >
            <AppIcon name="cloudSync" :size="15" />
          </button>
          <button
            type="button"
            class="btn-admin btn-import-bookmarks"
            title="导入书签"
            aria-label="导入书签"
            @click="showBookmarkImportModal = true"
          >
            <AppIcon name="bookmarkImport" :size="15" />
          </button>
          <BookmarkExport />
          <button
            class="btn-settings"
            type="button"
            @click="showSettings = !showSettings"
            title="外观设置"
            aria-label="外观设置"
          >
            <AppIcon name="settings" :size="15" />
          </button>
          <button
            type="button"
            class="mag-btn"
            :class="{ editing: editMode }"
            @click="editMode = !editMode"
          >
            {{ editMode ? '完成编辑' : '编辑' }}
          </button>
          <button
            type="button"
            class="mag-btn primary"
            @click="handleAddSite(selectedCategory || sitesStore.categories[0]?.category)"
          >
            + 新增
          </button>
        </template>
        <template v-else>
          <button type="button" class="mag-btn" @click="showSubmissionModal = true">
            推荐
          </button>
          <button type="button" class="mag-btn primary" @click="handleAuthEntry">
            登录
          </button>
        </template>
      </div>
    </header>

    <main class="home-content">
      <Loading v-if="sitesStore.loading" :loading="true" message="加载中..." />

      <div v-else-if="sitesStore.error" class="error-message">
        {{ sitesStore.error }}
      </div>

      <div v-else-if="sitesStore.categories.length === 0" class="empty-state">
        <p>暂无站点，前往<button type="button" class="empty-admin-link" @click="handleAuthEntry">认证</button>后添加</p>
      </div>

      <SitesLayout
        v-else
        :categories="sitesStore.categories"
        :search-query="siteSearchQuery"
        :show-actions="editMode"
        :can-edit="authStore.isAuthenticated"
        @edit="handleEdit"
        @delete="handleDelete"
        @toggle-edit-mode="editMode = !editMode"
        @enter-edit-mode="editMode = true"
        @change-category="handleChangeCategory"
        @reorder-category="handleReorderCategory"
        @reorder-site="handleReorderSite"
        @add-category="handleAddCategory"
        @rename-category="handleRenameCategory"
        @add-site="handleAddSite"
        @delete-category="handleDeleteCategory"
        @select-category="handleSelectCategory"
      />
    </main>

    <transition name="fade">
      <div v-if="showEditor" class="modal-overlay" @click="closeEditor">
        <div class="modal-content" @click.stop>
          <SiteEditor
            :site="editingSite"
            :default-category="selectedCategory"
            @save="handleSave"
            @cancel="closeEditor"
          />
        </div>
      </div>
    </transition>

    <SiteSubmissionModal
      v-if="showSubmissionModal"
      @close="showSubmissionModal = false"
      @submitted="handleSubmitted"
    />

    <AdminLoginModal
      v-if="showAdminLogin"
      @close="showAdminLogin = false"
      @success="handleAdminLoginSuccess"
    />

    <CloudflareImport
      v-if="showImportModal"
      @close="showImportModal = false"
      @imported="handleImported"
    />

    <BookmarkImport
      v-if="showBookmarkImportModal"
      @close="showBookmarkImportModal = false"
      @imported="handleImported"
    />

    <SubmissionReviewModal
      v-if="showReviewModal"
      @close="showReviewModal = false"
      @changed="refreshSiteData"
    />

    <PasswordVault
      v-if="showVaultModal && authStore.isAuthenticated && privacyStore.isUnlocked"
      @close="showVaultModal = false"
    />

    <McpDocsModal
      v-if="showDocsModal && authStore.isAuthenticated"
      @close="showDocsModal = false"
    />

    <!-- 设置面板 -->
    <transition name="slide">
      <div v-if="showSettings && authStore.isAuthenticated" class="settings-overlay" @click="showSettings = false">
        <div class="settings-panel" @click.stop>
          <div class="panel-header">
            <h2>外观设置</h2>
            <button class="btn-close" @click="showSettings = false">✕</button>
          </div>
          <div class="settings-panel-body">
            <PresetConfig />
            <ThemeSwitcher />
            <BackgroundConfig />
            <AppearanceConfig />
            <div class="settings-footer">
              <button class="btn-logout-auth" type="button" @click="handleLogout">退出认证</button>
            </div>
          </div>
        </div>
      </div>
    </transition>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, onBeforeUnmount, onMounted, watch } from 'vue'
import { useSitesStore } from '@/stores/sites'
import { useSettingsStore } from '@/stores/settings'
import { useAuthStore } from '@/stores/auth'
import { usePrivacyStore } from '@/stores/privacy'
import { useVaultStore } from '@/stores/vault'
import type { Site } from '@/stores/sites'
import SitesLayout from '@/components/common/SitesLayout.vue'
import Loading from '@/components/common/Loading.vue'
import SiteEditor from '@/components/admin/SiteEditor.vue'
import PresetConfig from '@/components/settings/PresetConfig.vue'
import ThemeSwitcher from '@/components/settings/ThemeSwitcher.vue'
import BackgroundConfig from '@/components/settings/BackgroundConfig.vue'
import AppearanceConfig from '@/components/settings/AppearanceConfig.vue'
import PrivacyHotspot from '@/components/common/PrivacyHotspot.vue'
import SiteSubmissionModal from '@/components/common/SiteSubmissionModal.vue'
import AdminLoginModal from '@/components/common/AdminLoginModal.vue'
import AppIcon from '@/components/common/AppIcon.vue'
import CloudflareImport from '@/components/admin/CloudflareImport.vue'
import BookmarkImport from '@/components/admin/BookmarkImport.vue'
import BookmarkExport from '@/components/admin/BookmarkExport.vue'
import SubmissionReviewModal from '@/components/admin/SubmissionReviewModal.vue'
import PasswordVault from '@/components/admin/PasswordVault.vue'
import McpDocsModal from '@/components/common/McpDocsModal.vue'

const sitesStore = useSitesStore()
const settingsStore = useSettingsStore()
const authStore = useAuthStore()
const privacyStore = usePrivacyStore()
const vaultStore = useVaultStore()
const showSettings = ref(false)
const showSubmissionModal = ref(false)
const showAdminLogin = ref(false)
const showEditor = ref(false)
const showImportModal = ref(false)
const showBookmarkImportModal = ref(false)
const showReviewModal = ref(false)
const showVaultModal = ref(false)
const showDocsModal = ref(false)
const editMode = ref(false)
const editingSite = ref<Site | null>(null)
const selectedCategory = ref('')
const siteSearchQuery = ref('')
const searchInputEl = ref<HTMLInputElement | null>(null)
const logoLoadFailed = ref(false)
const displaySiteTitle = computed(() => settingsStore.siteTitle.trim())
const normalizedSiteLogo = computed(() => normalizeLogoUrl(settingsStore.siteLogo))
const showCustomLogo = computed(() => Boolean(normalizedSiteLogo.value) && !logoLoadFailed.value)

function handleGlobalKeydown(event: KeyboardEvent) {
  const target = event.target as HTMLElement | null
  const isTyping = Boolean(
    target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)
  )

  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault()
    searchInputEl.value?.focus()
    searchInputEl.value?.select()
    return
  }

  if (event.key === '/' && !isTyping) {
    event.preventDefault()
    searchInputEl.value?.focus()
    return
  }

  if (event.key === 'Escape' && document.activeElement === searchInputEl.value) {
    if (siteSearchQuery.value) {
      siteSearchQuery.value = ''
    } else {
      searchInputEl.value?.blur()
    }
  }
}

onMounted(() => {
  refreshSiteData()
  window.addEventListener('keydown', handleGlobalKeydown)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleGlobalKeydown)
})

watch(() => authStore.isAuthenticated, (isAuthenticated) => {
  if (!isAuthenticated) {
    showSettings.value = false
    editMode.value = false
    showVaultModal.value = false
    showDocsModal.value = false
    vaultStore.lock()
  }
})

watch(() => privacyStore.isUnlocked, (isUnlocked) => {
  if (!isUnlocked) {
    showVaultModal.value = false
    vaultStore.lock()
  }
})

watch(normalizedSiteLogo, () => {
  logoLoadFailed.value = false
})

function refreshSiteData() {
  sitesStore.fetchCategories()
  sitesStore.fetchSites()
}

function handleSubmitted() {
  window.setTimeout(() => {
    showSubmissionModal.value = false
  }, 1200)
}

function handleImported() {
  refreshSiteData()
}

function handleAuthEntry() {
  if (authStore.isAuthenticated) {
    return
  }

  showAdminLogin.value = true
}

function handleAdminLoginSuccess() {
  showAdminLogin.value = false
  refreshSiteData()
}

function handleLogout() {
  authStore.logout()
  showSettings.value = false
  editMode.value = false
}

function handleEdit(site: Site) {
  editingSite.value = { ...site }
  showEditor.value = true
}

function handleAddSite(category?: string) {
  if (category) {
    selectedCategory.value = category
  }
  editingSite.value = null
  showEditor.value = true
}

async function handleDelete(site: Site) {
  if (confirm(`确定要删除站点"${site.name}"吗？`)) {
    await sitesStore.deleteSite(site.id!)
  }
}

async function handleSave(siteData: Site) {
  let success = false

  if (editingSite.value?.id) {
    success = await sitesStore.updateSite(editingSite.value.id, siteData)
  } else {
    success = await sitesStore.createSite(siteData)
  }

  if (!success) {
    alert(sitesStore.error || '保存失败')
    return
  }

  closeEditor()
}

function closeEditor() {
  showEditor.value = false
  editingSite.value = null
}

async function handleChangeCategory(site: Site, newCategory: string) {
  await sitesStore.updateSite(site.id!, {
    ...site,
    category: newCategory
  })
}

function handleSelectCategory(category: string) {
  selectedCategory.value = category
}

async function handleReorderCategory(fromIndex: number, toIndex: number) {
  const categories = [...sitesStore.categoryList]
  const [movedCategory] = categories.splice(fromIndex, 1)
  categories.splice(toIndex, 0, movedCategory)

  for (let i = 0; i < categories.length; i += 1) {
    const newSort = 100 - i * 10
    if (categories[i].id && categories[i].sort !== newSort) {
      await sitesStore.updateCategorySort(categories[i].id!, newSort)
    }
  }
}

async function handleReorderSite(category: string, fromIndex: number, toIndex: number) {
  const categoryGroup = sitesStore.categories.find((item) => item.category === category)
  if (!categoryGroup) return

  const sites = [...categoryGroup.sites]
  const [movedSite] = sites.splice(fromIndex, 1)
  if (!movedSite) return

  sites.splice(toIndex, 0, movedSite)

  for (let i = 0; i < sites.length; i += 1) {
    const site = sites[i]
    const newSort = 1000 - i * 10
    if (site.id && site.sort !== newSort) {
      await sitesStore.updateSite(site.id, { sort: newSort })
    }
  }
}

function handleAddCategory(name: string) {
  if (name && name.trim()) {
    sitesStore.createCategory(name.trim())
  }
}

async function handleRenameCategory(categoryId: number, oldName: string, newName: string) {
  const normalizedName = newName.trim()
  if (!normalizedName || normalizedName === oldName) return

  const success = await sitesStore.updateCategoryName(categoryId, normalizedName)
  if (!success) {
    alert(sitesStore.error || '分类更新失败')
  }
}

async function handleDeleteCategory(categoryId: number, categoryName: string) {
  if (confirm(`确定要删除分类"${categoryName}"吗？`)) {
    await sitesStore.deleteCategory(categoryId)
  }
}

function normalizeLogoUrl(url: string) {
  const trimmedUrl = url.trim().slice(0, 500)

  if (!trimmedUrl) return ''
  if (trimmedUrl.startsWith('/') && !trimmedUrl.startsWith('//')) return trimmedUrl
  if (/^https?:\/\//i.test(trimmedUrl)) return trimmedUrl

  return ''
}
</script>

<style scoped>
.home-view {
  min-height: 100vh;
  padding: 24px 28px 96px;
}

.home-header {
  max-width: 1380px;
  margin: 0 auto 20px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
  flex-wrap: wrap;
  color: var(--appearance-topbar-text-color);
}

.title-area {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  min-width: 0;
}

.site-title {
  display: inline-flex;
  align-items: center;
  gap: 12px;
  color: var(--appearance-topbar-text-color);
  text-decoration: none;
  cursor: pointer;
  transition: opacity var(--transition-fast);
}

.site-title:hover {
  opacity: 0.85;
}

.site-title-logo-image {
  display: block;
  width: 34px;
  height: 34px;
  max-width: 34px;
  max-height: 34px;
  object-fit: contain;
}

.site-title-text {
  font-size: 28px;
  font-weight: 800;
  letter-spacing: -0.03em;
  line-height: 1.1;
}

.header-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  flex-wrap: wrap;
}

.site-search-box {
  width: 240px;
  height: 36px;
  padding: 0 10px 0 12px;
  border-radius: 999px;
  display: flex;
  align-items: center;
  gap: 8px;
  background: color-mix(in srgb, var(--appearance-topbar-bg) 72%, rgba(255, 255, 255, 0.06));
  border: 1px solid color-mix(in srgb, var(--appearance-topbar-border-color) 18%, rgba(255, 255, 255, 0.12));
  color: var(--appearance-topbar-text-color);
  transition: border-color var(--transition-fast), background-color var(--transition-fast);
}

.site-search-box:focus-within {
  border-color: var(--primary-color);
  background: rgba(15, 23, 42, 0.72);
}

.site-search-box :deep(.app-icon) {
  flex-shrink: 0;
  opacity: 0.65;
}

.site-search-box input {
  min-width: 0;
  flex: 1;
  border: 0;
  outline: none;
  background: transparent;
  color: var(--appearance-topbar-text-color);
  font-size: 13px;
}

.site-search-box input:focus,
.site-search-box input:focus-visible {
  outline: none;
  box-shadow: none;
}

.site-search-box input::placeholder {
  color: color-mix(in srgb, var(--appearance-topbar-text-color) 52%, transparent);
}

.search-kbd {
  flex-shrink: 0;
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  border-radius: 4px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  font-family: var(--font-mono);
  font-size: 10.5px;
  line-height: 16px;
  text-align: center;
  opacity: 0.55;
}

.btn-clear-search {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.16);
  color: inherit;
  font-size: 14px;
  line-height: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.mag-btn {
  height: 36px;
  padding: 0 14px;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
  font-weight: 600;
  color: var(--appearance-topbar-text-color);
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid rgba(255, 255, 255, 0.12);
  transition: background-color var(--transition-fast), border-color var(--transition-fast);
}

.mag-btn:hover {
  background: rgba(255, 255, 255, 0.12);
}

.mag-btn.primary {
  background: #f8fafc;
  color: #090d16;
  border-color: #f8fafc;
}

.mag-btn.primary:hover {
  background: #e2e8f0;
}

.mag-btn.editing {
  background: #f59e0b;
  color: #090d16;
  border-color: #fbbf24;
}

.btn-settings,
.btn-admin {
  width: 34px;
  height: 34px;
  padding: 0;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--appearance-topbar-text-color);
  background: var(--appearance-topbar-control-bg);
  border: 1px solid color-mix(in srgb, var(--appearance-topbar-border-color) 16%, transparent);
  transition: background-color var(--transition-fast), border-color var(--transition-fast);
}

.btn-settings:hover,
.btn-admin:hover {
  background: var(--appearance-topbar-control-bg-hover);
  border-color: rgba(255, 255, 255, 0.24);
}

.home-content {
  min-width: 0;
}

.error-message,
.empty-state {
  max-width: 560px;
  margin: 48px auto;
  text-align: center;
  padding: var(--spacing-xl);
  border: 1px dashed rgba(255, 255, 255, 0.16);
  border-radius: var(--radius-lg);
  font-size: 15px;
  opacity: 0.78;
}

.empty-admin-link {
  color: var(--primary-color);
  text-decoration: underline;
  vertical-align: baseline;
}

.modal-overlay {
  position: fixed;
  inset: 0;
  z-index: 1000;
  padding: var(--spacing-lg);
  background: rgba(2, 6, 23, 0.62);
  display: flex;
  align-items: center;
  justify-content: center;
}

.modal-content {
  width: 100%;
  max-width: 600px;
  max-height: 92vh;
  overflow-y: auto;
  background: white;
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-lg);
  scrollbar-width: none;
  -ms-overflow-style: none;
}

.modal-content::-webkit-scrollbar {
  display: none;
}

/* 设置面板 */
.settings-overlay {
  position: fixed;
  inset: 0;
  background: rgba(2, 6, 23, 0.52);
  z-index: 1000;
  display: flex;
  justify-content: flex-end;
}

.settings-panel {
  width: 410px;
  max-width: 92vw;
  height: 100%;
  background: white;
  box-shadow: -8px 0 32px rgba(0, 0, 0, 0.24);
  overflow-y: auto;
  display: flex;
  flex-direction: column;
}

.panel-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 16px 22px;
  border-bottom: 1px solid rgba(15, 23, 42, 0.08);
  position: sticky;
  top: 0;
  background: inherit;
  z-index: 10;
}

.panel-header h2 {
  font-size: 17px;
  font-weight: 700;
}

.settings-panel-body {
  flex: 1;
  display: flex;
  flex-direction: column;
}

.settings-footer {
  margin-top: auto;
  padding: var(--spacing-lg);
  display: flex;
  justify-content: center;
}

.btn-logout-auth {
  height: 36px;
  min-width: 120px;
  padding: 0 var(--spacing-lg);
  border-radius: var(--radius-sm);
  background: rgba(15, 23, 42, 0.06);
  color: #475569;
  font-size: 13px;
  font-weight: 600;
}

.btn-logout-auth:hover {
  background: rgba(239, 68, 68, 0.12);
  color: #dc2626;
}

.btn-close {
  width: 30px;
  height: 30px;
  border-radius: var(--radius-sm);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 18px;
}

.btn-close:hover {
  background: rgba(0, 0, 0, 0.08);
}

/* 过渡动画 */
.fade-enter-active,
.fade-leave-active,
.slide-enter-active,
.slide-leave-active {
  transition: opacity var(--transition-normal);
}

.slide-enter-active .settings-panel,
.slide-leave-active .settings-panel {
  transition: transform var(--transition-normal);
}

.slide-enter-from,
.slide-leave-to,
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

.slide-enter-from .settings-panel,
.slide-leave-to .settings-panel {
  transform: translateX(100%);
}

@media (max-width: 768px) {
  .home-view {
    padding: 16px 16px 72px;
  }

  .home-header {
    gap: 12px;
  }

  .site-title-text {
    font-size: 22px;
  }

  .header-actions {
    width: 100%;
    justify-content: flex-start;
  }

  .site-search-box {
    width: 100%;
  }

  .search-kbd {
    display: none;
  }
}
</style>
