<template>
  <div class="editorial-layout">
    <!-- 章节快速跳转锚点与分类管理条 -->
    <div class="anchor-toolbar">
      <nav
        class="anchor-bar"
        :class="{ 'is-reordering': isDraggingCategory }"
        aria-label="分类目录"
      >
        <div
          v-for="(item, idx) in displayCategories"
          :key="item.category"
          class="anchor-chip"
          :class="{
            active: !isSearching && activeCategory === item.category,
            'drop-target': dropTargetCategory === item.category,
            dragging: draggingCategoryIndex === idx,
            'drag-before': dropTargetIndex === idx && draggingCategoryIndex !== null && draggingCategoryIndex > idx,
            'drag-after': dropTargetIndex === idx && draggingCategoryIndex !== null && draggingCategoryIndex < idx
          }"
          :draggable="canManage"
          role="button"
          tabindex="0"
          @click="scrollToChapter(item.category, idx)"
          @keydown.enter.prevent="scrollToChapter(item.category, idx)"
          @keydown.space.prevent="scrollToChapter(item.category, idx)"
          @dragstart="handleCategoryDragStart(idx, $event)"
          @dragend="handleCategoryDragEnd"
          @dragover.prevent="handleDragOver(item.category, idx, $event)"
          @dragleave="handleDragLeave($event)"
          @drop="handleDrop(item.category, idx, $event)"
        >
          <span class="anchor-num">{{ String(idx + 1).padStart(2, '0') }}</span>
          <span class="anchor-name">{{ item.category }}</span>
          <small class="anchor-count">{{ item.sites.length }}</small>
        </div>

        <div v-if="visibleCategories.length === 0" class="anchor-empty">
          <span>分类已全部屏蔽</span>
          <button type="button" @click="clearHiddenCategories">恢复显示</button>
        </div>
      </nav>

      <div class="anchor-tools">
        <button
          v-if="canUseLocalCategoryHiding"
          type="button"
          class="anchor-tool-btn"
          title="筛选可见分类"
          @click="showHiddenCategoryModal = true"
        >
          <AppIcon name="filter" :size="14" />
          <span>筛选</span>
        </button>
        <button
          v-if="showActions"
          type="button"
          class="anchor-tool-btn primary"
          title="新增分类"
          @click="handleAddCategory"
        >
          <AppIcon name="addSite" :size="14" />
          <span>新增分类</span>
        </button>
      </div>
    </div>

    <!-- 全分类纵向章节流 / 搜索结果章节 -->
    <main class="chapters-feed">
      <section v-if="isSearching" class="chapter-section">
        <div class="chapter-header">
          <div class="chapter-title-wrap">
            <span class="chapter-index">SEARCH</span>
            <h2>搜索结果</h2>
            <span class="chapter-count">{{ searchResultSites.length }} sites</span>
          </div>
          <div class="chapter-rule"></div>
        </div>

        <div v-if="searchResultSites.length === 0" class="empty-state">
          <p>没有匹配的站点</p>
        </div>

        <div v-else class="chapter-bento">
          <SiteCard
            v-for="site in searchResultSites"
            :key="site.id"
            :site="site"
            :show-actions="showActions"
            :can-drag="false"
            :show-category-badge="true"
            @edit="$emit('edit', site)"
            @delete="$emit('delete', site)"
            @move="openMoveModal"
            @enter-edit-mode="$emit('enterEditMode')"
          />
        </div>
      </section>

      <div v-else-if="displayCategories.length === 0" class="empty-state">
        <p>{{ emptyMessage }}</p>
      </div>

      <template v-else>
        <section
          v-for="(cat, idx) in displayCategories"
          :id="`chapter-${idx}`"
          :key="cat.category"
          class="chapter-section"
        >
          <div class="chapter-header">
            <div class="chapter-title-wrap">
              <span class="chapter-index">{{ String(idx + 1).padStart(2, '0') }}</span>
              <h2>{{ cat.category }}</h2>
              <span class="chapter-count">{{ cat.sites.length }} sites</span>
            </div>
            <div class="chapter-rule"></div>
            <div v-if="canManage" class="chapter-actions">
              <button
                v-if="showActions"
                type="button"
                class="chapter-action-btn"
                title="编辑分类名称"
                @click="handleEditCategory(cat)"
              >
                <AppIcon name="editMode" :size="13" />
                <span>重命名</span>
              </button>
              <button
                v-if="showActions && cat.sites.length === 0"
                type="button"
                class="chapter-action-btn danger"
                title="删除空分类"
                @click="handleDeleteCategory(cat.categoryId, cat.category)"
              >
                <AppIcon name="trash" :size="13" />
                <span>删除</span>
              </button>
              <button
                v-if="authStore.isAuthenticated"
                type="button"
                class="chapter-add-btn"
                @click="$emit('addSite', cat.category)"
              >
                + 添加到该分类
              </button>
            </div>
          </div>

          <div v-if="cat.sites.length === 0" class="chapter-empty-box">
            <span>该分类下暂无站点</span>
          </div>

          <div
            v-else
            class="chapter-bento"
            :class="{ 'is-site-reordering': isDraggingSite && draggingSiteCategory === cat.category }"
          >
            <SiteCard
              v-for="(site, sIdx) in cat.sites"
              :key="site.id"
              :site="site"
              :featured="!showActions && sIdx === 0 && cat.sites.length >= 3"
              :show-actions="showActions"
              :can-drag="canManage"
              :show-category-badge="false"
              :class="{
                'site-drop-before':
                  draggingSiteCategory === cat.category &&
                  siteDropTargetIndex === sIdx &&
                  draggingSiteIndex !== null &&
                  draggingSiteIndex > sIdx,
                'site-drop-after':
                  draggingSiteCategory === cat.category &&
                  siteDropTargetIndex === sIdx &&
                  draggingSiteIndex !== null &&
                  draggingSiteIndex < sIdx
              }"
              @edit="$emit('edit', site)"
              @delete="$emit('delete', site)"
              @move="openMoveModal"
              @enter-edit-mode="$emit('enterEditMode')"
              @drag-start="handleSiteDragStart"
              @drag-end="handleSiteDragEnd"
              @dragover.prevent="handleSiteDragOver(site, sIdx, $event)"
              @dragleave="handleSiteDragLeave($event)"
              @drop="handleSiteDrop(cat.category, sIdx, $event)"
            />
          </div>
        </section>
      </template>
    </main>

    <!-- 分类可见性筛选弹窗 -->
    <div v-if="showHiddenCategoryModal" class="modal-overlay" @click="showHiddenCategoryModal = false">
      <div class="modal-content category-visibility-modal" @click.stop>
        <h3>筛选可见分类</h3>

        <div class="visibility-list">
          <label
            v-for="category in props.categories"
            :key="category.category"
            class="visibility-item"
          >
            <input
              type="checkbox"
              :checked="!hiddenCategoryNames.has(category.category)"
              @change="toggleCategoryVisibility(category.category)"
            />
            <span>{{ category.category }}</span>
            <small>{{ category.sites.length }}</small>
          </label>
        </div>

        <div class="modal-actions">
          <button class="btn-cancel" type="button" @click="clearHiddenCategories">全部显示</button>
          <button class="btn-confirm" type="button" @click="showHiddenCategoryModal = false">完成</button>
        </div>
      </div>
    </div>

    <!-- 站点移动分类弹窗 -->
    <div v-if="showMoveModal" class="modal-overlay" @click="closeMoveModal">
      <div class="modal-content move-site-modal" @click.stop>
        <h3>移动到分类</h3>

        <div v-if="movingSite" class="move-site-summary">
          <span>站点</span>
          <strong>{{ movingSite.name }}</strong>
        </div>

        <div class="category-combobox">
          <input
            ref="moveCategorySearchInput"
            v-model="moveCategorySearch"
            type="text"
            placeholder="搜索分类"
            autocomplete="off"
          />

          <div class="move-category-list" role="listbox">
            <button
              v-for="category in filteredMoveCategories"
              :key="category.category"
              type="button"
              class="move-category-option"
              :class="{
                active: selectedMoveCategory === category.category,
                current: movingSite?.category === category.category
              }"
              role="option"
              :aria-selected="selectedMoveCategory === category.category"
              @click="selectedMoveCategory = category.category"
            >
              <span class="radio-dot" aria-hidden="true"></span>
              <span class="move-category-name">{{ category.category }}</span>
              <small>{{ category.sites.length }}</small>
            </button>
            <div v-if="filteredMoveCategories.length === 0" class="move-category-empty">
              没有匹配的分类
            </div>
          </div>
        </div>

        <div class="modal-actions">
          <button class="btn-cancel" type="button" @click="closeMoveModal">取消</button>
          <button
            class="btn-confirm"
            type="button"
            :disabled="!canConfirmMove"
            @click="confirmMoveSite"
          >
            确定
          </button>
        </div>
      </div>
    </div>

    <!-- 新增/重命名分类弹窗 -->
    <div v-if="showCategoryModal" class="modal-overlay" @click="closeCategoryModal">
      <div class="modal-content" @click.stop>
        <h3>{{ categoryModalTitle }}</h3>
        <input
          v-model="newCategoryName"
          type="text"
          placeholder="请输入分类名称"
          maxlength="20"
          @keyup.enter="confirmCategoryModal"
          ref="categoryInput"
        />
        <div class="modal-actions">
          <button class="btn-cancel" type="button" @click="closeCategoryModal">取消</button>
          <button class="btn-confirm" type="button" @click="confirmCategoryModal" :disabled="!canConfirmCategoryModal">确定</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, nextTick, watch } from 'vue'
import type { Site } from '@/stores/sites'
import { useAuthStore } from '@/stores/auth'
import SiteCard from './SiteCard.vue'
import AppIcon from './AppIcon.vue'

interface CategoryItem {
  category: string
  categoryId?: number
  sort: number
  sites: Site[]
}

interface Props {
  categories: CategoryItem[]
  showActions?: boolean
  canEdit?: boolean
  searchQuery?: string
}

const props = defineProps<Props>()
const emit = defineEmits<{
  edit: [site: Site]
  delete: [site: Site]
  changeCategory: [site: Site, newCategory: string]
  reorderCategory: [fromIndex: number, toIndex: number]
  reorderSite: [category: string, fromIndex: number, toIndex: number]
  addCategory: [name: string]
  renameCategory: [categoryId: number, oldName: string, newName: string]
  addSite: [category: string]
  deleteCategory: [categoryId: number, categoryName: string]
  selectCategory: [category: string]
  toggleEditMode: []
  enterEditMode: []
}>()

const LOCAL_HIDDEN_CATEGORY_KEY = 'navigation-hidden-categories'
const authStore = useAuthStore()

const showCategoryModal = ref(false)
const showHiddenCategoryModal = ref(false)
const newCategoryName = ref('')
const editingCategory = ref<CategoryItem | null>(null)
const categoryInput = ref<HTMLInputElement>()
const moveCategorySearchInput = ref<HTMLInputElement>()
const hiddenCategoryNames = ref<Set<string>>(loadHiddenCategories())
const showMoveModal = ref(false)
const movingSite = ref<Site | null>(null)
const moveCategorySearch = ref('')
const selectedMoveCategory = ref('')

const activeCategory = ref(props.categories[0]?.category || '')
const dropTargetCategory = ref('')
const draggingCategoryIndex = ref<number | null>(null)
const dropTargetIndex = ref<number | null>(null)

const draggingSiteId = ref<number | null>(null)
const draggingSiteCategory = ref('')
const siteDropTargetIndex = ref<number | null>(null)

const isDraggingCategory = computed(() => draggingCategoryIndex.value !== null)
const isDraggingSite = computed(() => draggingSiteId.value !== null && !isSearching.value)
const canManage = computed(() => Boolean(props.canEdit || props.showActions))

const draggingSiteIndex = computed(() => {
  if (draggingSiteId.value === null || !draggingSiteCategory.value) return null
  const category = displayCategories.value.find((item) => item.category === draggingSiteCategory.value)
  if (!category) return null
  const index = category.sites.findIndex((site) => site.id === draggingSiteId.value)
  return index >= 0 ? index : null
})

const normalizedSearchQuery = computed(() => (props.searchQuery || '').trim().toLowerCase())
const isSearching = computed(() => Boolean(normalizedSearchQuery.value))
const canUseLocalCategoryHiding = computed(() => !props.showActions && !authStore.isAuthenticated)

const visibleCategories = computed(() => {
  if (!canUseLocalCategoryHiding.value) return props.categories
  return props.categories.filter((category) => !hiddenCategoryNames.value.has(category.category))
})

const displayCategories = computed(() => {
  if (props.showActions || authStore.isAuthenticated) {
    return visibleCategories.value
  }

  return visibleCategories.value.filter((category) => category.sites.length > 0)
})

const searchResultSites = computed(() => {
  if (!isSearching.value) return []

  return visibleCategories.value
    .flatMap((category) => category.sites)
    .filter((site) => {
      const searchableText = `${site.name} ${site.url} ${site.description || ''}`.toLowerCase()
      return searchableText.includes(normalizedSearchQuery.value)
    })
    .sort((a, b) => (b.sort || 0) - (a.sort || 0))
})

const filteredMoveCategories = computed(() => {
  const keyword = moveCategorySearch.value.trim().toLowerCase()
  if (!keyword) return props.categories

  return props.categories.filter((category) => category.category.toLowerCase().includes(keyword))
})

const canConfirmMove = computed(() => {
  if (!movingSite.value || !selectedMoveCategory.value) return false
  return selectedMoveCategory.value !== movingSite.value.category
})

const categoryModalTitle = computed(() => editingCategory.value ? '编辑分类' : '新增分类')
const canConfirmCategoryModal = computed(() => {
  const name = newCategoryName.value.trim()
  if (!name) return false
  if (!editingCategory.value) return true
  return name !== editingCategory.value.category
})

const emptyMessage = computed(() => {
  if (visibleCategories.value.length === 0 && props.categories.length > 0) {
    return '所有分类已在本机屏蔽，可点击右上角筛选恢复显示'
  }
  return '暂无可展示的站点'
})

function loadHiddenCategories() {
  try {
    const rawValue = window.localStorage.getItem(LOCAL_HIDDEN_CATEGORY_KEY)
    const parsed = rawValue ? JSON.parse(rawValue) : []
    if (!Array.isArray(parsed)) return new Set<string>()
    return new Set(parsed.filter((item): item is string => typeof item === 'string' && Boolean(item.trim())))
  } catch {
    return new Set<string>()
  }
}

function saveHiddenCategories() {
  window.localStorage.setItem(
    LOCAL_HIDDEN_CATEGORY_KEY,
    JSON.stringify(Array.from(hiddenCategoryNames.value))
  )
}

function toggleCategoryVisibility(category: string) {
  const nextHiddenCategories = new Set(hiddenCategoryNames.value)
  if (nextHiddenCategories.has(category)) {
    nextHiddenCategories.delete(category)
  } else {
    nextHiddenCategories.add(category)
  }
  hiddenCategoryNames.value = nextHiddenCategories
  saveHiddenCategories()
}

function clearHiddenCategories() {
  hiddenCategoryNames.value = new Set()
  saveHiddenCategories()
}

function scrollToChapter(category: string, index: number) {
  activeCategory.value = category
  emit('selectCategory', category)
  const el = document.getElementById(`chapter-${index}`)
  el?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

function openMoveModal(site: Site) {
  movingSite.value = site
  selectedMoveCategory.value = site.category || ''
  moveCategorySearch.value = ''
  showMoveModal.value = true

  nextTick(() => {
    moveCategorySearchInput.value?.focus()
  })
}

function closeMoveModal() {
  showMoveModal.value = false
  movingSite.value = null
  selectedMoveCategory.value = ''
  moveCategorySearch.value = ''
}

function confirmMoveSite() {
  if (!movingSite.value || !canConfirmMove.value) return
  emit('changeCategory', movingSite.value, selectedMoveCategory.value)
  closeMoveModal()
}

watch([() => props.categories, visibleCategories], () => {
  const categoryNames = new Set(props.categories.map((category) => category.category))
  const nextHiddenCategories = new Set(
    Array.from(hiddenCategoryNames.value).filter((category) => categoryNames.has(category))
  )

  if (nextHiddenCategories.size !== hiddenCategoryNames.value.size) {
    hiddenCategoryNames.value = nextHiddenCategories
    saveHiddenCategories()
  }

  if (!displayCategories.value.some((category) => category.category === activeCategory.value)) {
    activeCategory.value = displayCategories.value[0]?.category || ''
  }
}, { deep: true, flush: 'post', immediate: true })

watch(activeCategory, (category) => {
  if (category) {
    emit('selectCategory', category)
  }
}, { immediate: true })

function handleCategoryDragStart(index: number, e: DragEvent) {
  if (!canManage.value) return
  if (!props.showActions) emit('enterEditMode')

  draggingCategoryIndex.value = index
  e.dataTransfer!.effectAllowed = 'move'
  e.dataTransfer!.setData('text/plain', 'category')
}

function handleCategoryDragEnd() {
  draggingCategoryIndex.value = null
  dropTargetCategory.value = ''
  dropTargetIndex.value = null
}

function handleDragOver(category: string, index: number, e: DragEvent) {
  e.preventDefault()
  if (e.dataTransfer) {
    e.dataTransfer.dropEffect = 'move'
  }

  if (draggingCategoryIndex.value !== null) {
    if (draggingCategoryIndex.value !== index) {
      dropTargetIndex.value = index
      dropTargetCategory.value = ''
    } else {
      dropTargetIndex.value = null
    }
    return
  }

  dropTargetCategory.value = category
}

function handleSiteDragStart(site: Site) {
  if (!canManage.value || isSearching.value || !site.id) return
  if (!props.showActions) emit('enterEditMode')

  draggingSiteId.value = site.id
  draggingSiteCategory.value = site.category || ''
}

function handleSiteDragEnd() {
  draggingSiteId.value = null
  draggingSiteCategory.value = ''
  siteDropTargetIndex.value = null
}

function handleSiteDragOver(site: Site, index: number, e: DragEvent) {
  if (!canManage.value || isSearching.value || draggingSiteId.value === null) return
  if (draggingSiteCategory.value !== site.category) return

  e.preventDefault()
  if (e.dataTransfer) {
    e.dataTransfer.dropEffect = 'move'
  }

  siteDropTargetIndex.value = draggingSiteId.value === site.id ? null : index
}

function handleSiteDragLeave(e: DragEvent) {
  if (draggingSiteId.value === null) return

  const currentTarget = e.currentTarget as HTMLElement | null
  const relatedTarget = e.relatedTarget as Node | null
  if (currentTarget && relatedTarget && currentTarget.contains(relatedTarget)) {
    return
  }

  siteDropTargetIndex.value = null
}

function handleSiteDrop(category: string, toIndex: number, e: DragEvent) {
  if (!canManage.value || isSearching.value || draggingSiteId.value === null) return

  e.preventDefault()
  const dataType = e.dataTransfer?.getData('text/plain')
  if (dataType !== 'site') return

  const fromIndex = draggingSiteIndex.value
  if (fromIndex !== null && fromIndex !== toIndex && draggingSiteCategory.value === category) {
    emit('reorderSite', category, fromIndex, toIndex)
  }

  handleSiteDragEnd()
}

function handleDragLeave(e: DragEvent) {
  if (draggingCategoryIndex.value !== null) return

  const currentTarget = e.currentTarget as HTMLElement | null
  const relatedTarget = e.relatedTarget as Node | null
  if (currentTarget && relatedTarget && currentTarget.contains(relatedTarget)) {
    return
  }

  dropTargetCategory.value = ''
  dropTargetIndex.value = null
}

function handleDrop(category: string, toIndex: number, e: DragEvent) {
  e.preventDefault()
  dropTargetCategory.value = ''
  dropTargetIndex.value = null

  const dataType = e.dataTransfer?.getData('text/plain')

  if (dataType === 'category' && draggingCategoryIndex.value !== null) {
    emit('reorderCategory', draggingCategoryIndex.value, toIndex)
    return
  }

  try {
    const siteData = e.dataTransfer?.getData('application/json')
    if (!siteData) return

    const site = JSON.parse(siteData) as Site
    if (site.category === category) return

    emit('changeCategory', site, category)
  } catch (error) {
    console.error('拖放处理失败:', error)
  }
}

function handleAddCategory() {
  showCategoryModal.value = true
  editingCategory.value = null
  newCategoryName.value = ''
  setTimeout(() => {
    categoryInput.value?.focus()
  }, 80)
}

function handleEditCategory(category: CategoryItem) {
  if (!category.categoryId) return

  editingCategory.value = category
  newCategoryName.value = category.category
  showCategoryModal.value = true
  nextTick(() => {
    categoryInput.value?.focus()
    categoryInput.value?.select()
  })
}

function closeCategoryModal() {
  showCategoryModal.value = false
  editingCategory.value = null
  newCategoryName.value = ''
}

function confirmCategoryModal() {
  const name = newCategoryName.value.trim()
  if (!name) return

  if (editingCategory.value?.categoryId) {
    emit('renameCategory', editingCategory.value.categoryId, editingCategory.value.category, name)
    if (activeCategory.value === editingCategory.value.category) {
      activeCategory.value = name
    }
    closeCategoryModal()
    return
  }

  emit('addCategory', name)
  closeCategoryModal()
}

function handleDeleteCategory(categoryId: number | undefined, categoryName: string) {
  if (!categoryId) return
  emit('deleteCategory', categoryId, categoryName)
}
</script>

<style scoped>
.editorial-layout {
  max-width: 1380px;
  margin: 0 auto;
}

.anchor-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 32px;
  padding-bottom: 18px;
  border-bottom: 1px solid color-mix(in srgb, var(--appearance-menu-border-color) 18%, rgba(255, 255, 255, 0.1));
}

.anchor-bar {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  overflow-x: auto;
  padding: 2px 0;
  scrollbar-width: none;
  -ms-overflow-style: none;
}

.anchor-bar::-webkit-scrollbar {
  display: none;
}

.anchor-chip {
  position: relative;
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 7px 12px;
  border-radius: 10px;
  font-size: 13px;
  font-weight: var(--appearance-menu-font-weight);
  color: var(--appearance-menu-text-color);
  background: color-mix(in srgb, var(--appearance-menu-bg) 82%, rgba(255, 255, 255, 0.04));
  border: 1px solid color-mix(in srgb, var(--appearance-menu-border-color) 16%, rgba(255, 255, 255, 0.08));
  cursor: pointer;
  opacity: 0.84;
  transition: background-color var(--transition-fast), border-color var(--transition-fast), opacity var(--transition-fast);
}

.anchor-chip:hover {
  opacity: 1;
  background: rgba(255, 255, 255, 0.1);
  border-color: rgba(255, 255, 255, 0.22);
}

.anchor-chip:focus-visible {
  outline: none;
  border-color: var(--primary-color);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--primary-color) 28%, transparent);
}

.anchor-chip.active {
  opacity: 1;
  background: color-mix(in srgb, var(--appearance-menu-active-bg) 28%, rgba(255, 255, 255, 0.08));
  border-color: color-mix(in srgb, var(--appearance-menu-active-bg) 72%, rgba(255, 255, 255, 0.28));
  box-shadow: 0 2px 12px color-mix(in srgb, var(--appearance-menu-active-bg) 24%, transparent);
  color: #ffffff;
}

.anchor-chip.drop-target {
  background: rgba(59, 130, 246, 0.26);
  border: 1px dashed var(--primary-color);
  opacity: 1;
}

.anchor-bar.is-reordering .anchor-chip.dragging {
  opacity: 0.5;
  border-color: var(--primary-color);
}

.anchor-chip.drag-before {
  box-shadow: -3px 0 0 var(--primary-color);
}

.anchor-chip.drag-after {
  box-shadow: 3px 0 0 var(--primary-color);
}

.anchor-num {
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 700;
  color: #60a5fa;
}

.anchor-name {
  white-space: nowrap;
}

.anchor-count {
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
  font-size: 11px;
  opacity: 0.56;
}

.anchor-empty {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  font-size: 13px;
  opacity: 0.75;
}

.anchor-empty button {
  color: #60a5fa;
  text-decoration: underline;
  font-weight: 600;
}

.anchor-tools {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.anchor-tool-btn {
  height: 34px;
  padding: 0 12px;
  border-radius: 10px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--appearance-menu-text-color);
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid rgba(255, 255, 255, 0.12);
  transition: background-color var(--transition-fast), border-color var(--transition-fast);
}

.anchor-tool-btn:hover {
  background: rgba(255, 255, 255, 0.12);
}

.anchor-tool-btn.primary {
  background: var(--primary-color);
  border-color: var(--primary-color);
  color: #ffffff;
}

/* 章节流 */
.chapters-feed {
  display: flex;
  flex-direction: column;
  gap: 44px;
}

.chapter-section {
  scroll-margin-top: 20px;
}

.chapter-header {
  display: flex;
  align-items: center;
  gap: 14px;
  margin-bottom: 18px;
  flex-wrap: wrap;
}

.chapter-title-wrap {
  display: flex;
  align-items: baseline;
  gap: 10px;
}

.chapter-index {
  font-family: var(--font-mono);
  font-size: 13px;
  font-weight: 700;
  color: #60a5fa;
}

.chapter-header h2 {
  font-size: 22px;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: inherit;
}

.chapter-count {
  font-family: var(--font-mono);
  font-size: 11.5px;
  opacity: 0.52;
}

.chapter-rule {
  flex: 1;
  min-width: 40px;
  height: 1px;
  background: rgba(255, 255, 255, 0.1);
}

.chapter-actions {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.chapter-action-btn,
.chapter-add-btn {
  height: 28px;
  padding: 0 10px;
  border-radius: 8px;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  font-weight: 600;
}

.chapter-action-btn {
  color: #cbd5e1;
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid rgba(255, 255, 255, 0.1);
}

.chapter-action-btn:hover {
  background: rgba(255, 255, 255, 0.12);
  color: #ffffff;
}

.chapter-action-btn.danger:hover {
  background: rgba(239, 68, 68, 0.22);
  border-color: rgba(239, 68, 68, 0.45);
  color: #fca5a5;
}

.chapter-add-btn {
  color: #93c5fd;
  background: rgba(59, 130, 246, 0.15);
  border: 1px solid rgba(59, 130, 246, 0.28);
}

.chapter-add-btn:hover {
  background: rgba(59, 130, 246, 0.26);
}

.chapter-empty-box {
  padding: 28px;
  text-align: center;
  border: 1px dashed rgba(255, 255, 255, 0.12);
  border-radius: 14px;
  font-size: 13px;
  opacity: 0.56;
}

.chapter-bento {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 14px;
}

.chapter-bento.is-site-reordering :deep(.site-card)::before,
.chapter-bento.is-site-reordering :deep(.site-card)::after {
  content: '';
  position: absolute;
  top: 10px;
  bottom: 10px;
  z-index: 4;
  width: 3px;
  border-radius: 999px;
  background: linear-gradient(180deg, #22d3ee, var(--primary-color));
  opacity: 0;
  pointer-events: none;
}

.chapter-bento.is-site-reordering :deep(.site-card.site-drop-before)::before {
  left: 4px;
  opacity: 1;
}

.chapter-bento.is-site-reordering :deep(.site-card.site-drop-after)::after {
  right: 4px;
  opacity: 1;
}

.chapter-bento.is-site-reordering :deep(.site-card.site-drop-before),
.chapter-bento.is-site-reordering :deep(.site-card.site-drop-after) {
  border-color: var(--primary-color);
}

.empty-state {
  text-align: center;
  padding: 64px 24px;
  border: 1px dashed rgba(255, 255, 255, 0.14);
  border-radius: 16px;
  opacity: 0.65;
}

@media (max-width: 768px) {
  .anchor-toolbar {
    flex-direction: column;
    align-items: stretch;
    margin-bottom: 24px;
  }

  .anchor-tools {
    justify-content: flex-end;
  }

  .chapters-feed {
    gap: 32px;
  }

  .chapter-bento {
    grid-template-columns: 1fr;
  }
}

/* 弹窗样式 */
.modal-overlay {
  position: fixed;
  inset: 0;
  background: rgba(2, 6, 23, 0.62);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 2000;
}

.modal-content {
  background: white;
  border-radius: var(--radius-lg);
  padding: var(--spacing-xl);
  width: 90%;
  max-width: 400px;
  box-shadow: var(--shadow-lg);
}

.modal-content h3 {
  margin: 0 0 var(--spacing-lg) 0;
  font-size: 18px;
  font-weight: 600;
  color: #1f2937;
}

.category-visibility-modal,
.move-site-modal {
  max-width: 460px;
}

.category-visibility-modal h3 {
  margin-bottom: var(--spacing-md);
}

.move-site-summary {
  min-height: 42px;
  margin-bottom: var(--spacing-md);
  padding: 0 var(--spacing-md);
  border: 1px solid rgba(0, 0, 0, 0.08);
  border-radius: var(--radius-md);
  background: rgba(59, 130, 246, 0.08);
  color: #1f2937;
  display: grid;
  grid-template-columns: auto 1fr;
  align-items: center;
  gap: var(--spacing-sm);
}

.move-site-summary span {
  color: #6b7280;
  font-size: 13px;
}

.move-site-summary strong {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 14px;
}

.category-combobox {
  margin-bottom: var(--spacing-lg);
}

.category-combobox input {
  width: 100%;
  height: 42px;
  padding: 0 var(--spacing-md);
  border: 2px solid rgba(0, 0, 0, 0.1);
  border-radius: var(--radius-md);
  font-size: 14px;
  color: #111827;
  background: white;
}

.category-combobox input:focus {
  outline: none;
  border-color: var(--primary-color);
  box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.14);
}

.move-category-list {
  max-height: min(44vh, 320px);
  margin-top: var(--spacing-sm);
  padding: var(--spacing-xs);
  border: 1px solid rgba(0, 0, 0, 0.08);
  border-radius: var(--radius-md);
  background: rgba(0, 0, 0, 0.025);
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: var(--spacing-xs);
  scrollbar-width: none;
  -ms-overflow-style: none;
}

.move-category-list::-webkit-scrollbar,
.visibility-list::-webkit-scrollbar {
  display: none;
}

.move-category-option {
  width: 100%;
  min-height: 42px;
  padding: 0 var(--spacing-md);
  border: 1px solid transparent;
  border-radius: var(--radius-md);
  background: transparent;
  color: #1f2937;
  display: grid;
  grid-template-columns: auto 1fr auto;
  align-items: center;
  gap: var(--spacing-sm);
  text-align: left;
  cursor: pointer;
}

.move-category-option:hover {
  background: rgba(59, 130, 246, 0.08);
}

.move-category-option.active {
  background: rgba(59, 130, 246, 0.14);
  border-color: rgba(59, 130, 246, 0.36);
}

.move-category-option.current:not(.active) {
  opacity: 0.72;
}

.radio-dot {
  width: 15px;
  height: 15px;
  border-radius: 999px;
  border: 2px solid rgba(107, 114, 128, 0.58);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.move-category-option.active .radio-dot {
  border-color: var(--primary-color);
}

.move-category-option.active .radio-dot::after {
  content: '';
  width: 7px;
  height: 7px;
  border-radius: 999px;
  background: var(--primary-color);
}

.move-category-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 600;
}

.move-category-option small,
.visibility-item small {
  min-width: 28px;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.08);
  color: #4b5563;
  text-align: center;
}

.move-category-empty {
  min-height: 64px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #6b7280;
  font-size: 14px;
}

.visibility-list {
  max-height: min(48vh, 360px);
  margin-bottom: var(--spacing-lg);
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: var(--spacing-xs);
  scrollbar-width: none;
  -ms-overflow-style: none;
}

.visibility-item {
  min-height: 42px;
  padding: 0 var(--spacing-md);
  border: 1px solid rgba(0, 0, 0, 0.08);
  border-radius: var(--radius-md);
  background: rgba(0, 0, 0, 0.025);
  display: grid;
  grid-template-columns: auto 1fr auto;
  align-items: center;
  gap: var(--spacing-sm);
  color: #1f2937;
  cursor: pointer;
}

.visibility-item:hover {
  background: rgba(59, 130, 246, 0.08);
}

.visibility-item input {
  width: 16px;
  height: 16px;
  margin: 0;
  accent-color: var(--primary-color);
}

.visibility-item span {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 600;
}

.modal-content > input {
  width: 100%;
  padding: var(--spacing-md);
  border: 2px solid rgba(0, 0, 0, 0.1);
  border-radius: var(--radius-md);
  font-size: 14px;
  margin-bottom: var(--spacing-lg);
}

.modal-content > input:focus {
  outline: none;
  border-color: var(--primary-color);
}

.modal-actions {
  display: flex;
  gap: var(--spacing-sm);
  justify-content: flex-end;
}

.modal-actions button {
  padding: var(--spacing-sm) var(--spacing-lg);
  border-radius: var(--radius-md);
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
}

.btn-cancel {
  background: transparent;
  color: #6b7280;
  border: 1px solid rgba(0, 0, 0, 0.1);
}

.btn-cancel:hover {
  background: rgba(0, 0, 0, 0.05);
}

.btn-confirm {
  background: var(--primary-color);
  color: white;
  border: none;
}

.btn-confirm:hover:not(:disabled) {
  background: var(--primary-hover);
}

.btn-confirm:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
</style>
