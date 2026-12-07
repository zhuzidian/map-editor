<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'

interface ToggleMenuItem extends DropdownMenuItem {
  isChecked?: boolean
}

const store = useEditorStore()
const showPanel = ref(false)

const menuItems = computed<ToggleMenuItem[][]>(() => [
  [
    {
      label: '显示任务点和虚拟墙标签',
      isChecked: store.showLabels.value,
      onSelect(e: Event) {
        e.preventDefault()
        store.showLabels.value = !store.showLabels.value
      },
    },
    {
      label: '显示网格',
      isChecked: store.showGrid.value,
      onSelect(e: Event) {
        e.preventDefault()
        store.showGrid.value = !store.showGrid.value
      },
    },
  ],
])

function onGlobalKeyDown(e: KeyboardEvent) {
  const target = e.target as HTMLElement | null
  if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
    return
  }

  if ((e.ctrlKey || e.metaKey) && !e.altKey) {
    if (e.key.toLowerCase() === 'z' && !e.shiftKey) {
      e.preventDefault()
      store.undo()
      return
    }
    if (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey)) {
      e.preventDefault()
      store.redo()
      return
    }
  }

  if (!e.ctrlKey && !e.metaKey && !e.altKey) {
    if (e.key === 'Delete' || (e.key === 'Backspace' && store.tool.value === 'select')) {
      store.deleteSelected()
    }
  }
}

onMounted(() => {
  window.addEventListener('keydown', onGlobalKeyDown)
  store.loadDefaultMap()
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onGlobalKeyDown)
})
</script>

<template>
  <UApp>
    <div class="relative w-screen h-screen overflow-hidden bg-zinc-100 text-zinc-900">
      <!-- Full-screen Canvas -->
      <MapCanvas />

      <!-- Top-left Floating Menu -->
      <div
        class="absolute top-4 left-4 z-20 rounded-xl bg-white/95 border border-zinc-200 shadow-sm p-1 backdrop-blur-sm"
      >
        <UDropdownMenu :items="menuItems" :content="{ align: 'start' }">
          <UButton
            icon="i-lucide-menu"
            size="sm"
            color="neutral"
            variant="ghost"
            aria-label="菜单"
          />

          <template #item-leading="{ item }">
            <span class="inline-flex items-center justify-center size-4 shrink-0">
              <UIcon
                v-if="(item as ToggleMenuItem).isChecked"
                name="i-lucide-check"
                class="size-4 text-primary"
              />
            </span>
          </template>
        </UDropdownMenu>
      </div>

      <!-- Centered Floating Top Toolbar -->
      <TopBar />

      <!-- Top-right Floating Expand Sidebar Button -->
      <div
        v-if="!showPanel"
        class="absolute top-4 right-4 z-20 rounded-xl bg-white/95 border border-zinc-200 shadow-sm p-1 backdrop-blur-sm"
      >
        <UButton
          icon="i-lucide-panel-right"
          label="展开右侧栏"
          size="sm"
          color="neutral"
          variant="ghost"
          @click="showPanel = true"
        />
      </div>

      <!-- Full-height Right Inspector Sidebar -->
      <InspectorPanel v-show="showPanel" @close="showPanel = false" />
    </div>
  </UApp>
</template>
