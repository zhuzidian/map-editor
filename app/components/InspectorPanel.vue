<script setup lang="ts">
import type { TabsItem } from '@nuxt/ui'

const emit = defineEmits<{
  close: []
}>()

const store = useEditorStore()
const activeTab = ref<string>('waypoints')

const tabItems = computed<TabsItem[]>(() => [
  {
    label: `任务点 (${store.waypoints.value.length})`,
    icon: 'i-lucide-navigation',
    value: 'waypoints',
  },
  {
    label: `虚拟墙 (${store.virtualWalls.value.length})`,
    icon: 'i-lucide-shield-alert',
    value: 'walls',
  },
])

watch(
  () => store.selection.value,
  (sel) => {
    if (sel?.type === 'waypoint') activeTab.value = 'waypoints'
    else if (sel?.type === 'wall') activeTab.value = 'walls'
  }
)

function selectWaypoint(id: string) {
  store.selection.value = { type: 'waypoint', id }
}

function selectWall(id: string) {
  store.selection.value = { type: 'wall', id }
}
</script>

<template>
  <aside
    class="absolute top-0 right-0 bottom-0 z-30 w-84 flex flex-col bg-white border-l border-zinc-200 shadow-xl overflow-hidden"
  >
    <!-- Header bar: Tabs + Close button -->
    <div class="shrink-0 flex items-center justify-between gap-2 px-3 py-2.5 border-b border-zinc-200 bg-zinc-50/70">
      <UTabs
        v-model="activeTab"
        :items="tabItems"
        :content="false"
        size="sm"
        class="flex-1"
      />
      <UTooltip text="收起右侧栏">
        <UButton
          icon="i-lucide-x"
          color="neutral"
          variant="ghost"
          @click="emit('close')"
        />
      </UTooltip>
    </div>

    <!-- Waypoints Panel -->
    <div v-if="activeTab === 'waypoints'" class="flex-1 flex flex-col min-h-0">
      <div class="flex-1 overflow-y-auto p-3 space-y-2">
        <UEmpty
          v-if="store.waypoints.value.length === 0"
          icon="i-lucide-navigation"
          title="暂无任务点"
          description="点击顶部「添加任务点」，在地图上拖拽设置位置与朝向"
          size="sm"
          variant="naked"
          class="py-10"
        />

        <div
          v-for="wp in store.waypoints.value"
          :key="wp.id"
          class="flex items-center justify-between gap-2 rounded-lg border px-3 py-2.5 transition cursor-pointer"
          :class="
            store.selection.value?.type === 'waypoint' && store.selection.value.id === wp.id
              ? 'border-green-400 bg-green-50/80 shadow-2xs'
              : 'border-zinc-200 bg-white hover:border-zinc-300 hover:bg-zinc-50/60'
          "
          @click="selectWaypoint(wp.id)"
        >
          <div class="flex items-center gap-2.5 min-w-0">
            <span class="size-2.5 rounded-full bg-green-500 shrink-0" />
            <span class="text-sm font-medium text-zinc-800 truncate">{{ wp.name }}</span>
          </div>
          <UTooltip text="删除">
            <UButton
              icon="i-lucide-trash-2"
              size="xs"
              color="error"
              variant="ghost"
              @click.stop="store.deleteWaypoint(wp.id)"
            />
          </UTooltip>
        </div>
      </div>

      <!-- Rename selected waypoint -->
      <div
        v-if="store.selectedWaypoint.value"
        class="p-3.5 border-t border-zinc-200 bg-zinc-50/90"
      >
        <UFormField label="任务点名称" size="sm">
          <UInput
            :model-value="store.selectedWaypoint.value.name"
            placeholder="输入任务点名称"
            size="sm"
            class="w-full"
            @update:model-value="
              store.updateWaypoint(store.selectedWaypoint.value!.id, { name: String($event) })
            "
          />
        </UFormField>
      </div>
    </div>

    <!-- Virtual Walls Panel -->
    <div v-else class="flex-1 flex flex-col min-h-0">
      <div class="flex-1 overflow-y-auto p-3 space-y-2">
        <UEmpty
          v-if="store.virtualWalls.value.length === 0"
          icon="i-lucide-shield-alert"
          title="暂无虚拟墙"
          description="点击顶部「画虚拟墙」，在地图上依次点击绘制禁行线"
          size="sm"
          variant="naked"
          class="py-10"
        />

        <div
          v-for="wall in store.virtualWalls.value"
          :key="wall.id"
          class="flex items-center justify-between gap-2 rounded-lg border px-3 py-2.5 transition cursor-pointer"
          :class="
            store.selection.value?.type === 'wall' && store.selection.value.id === wall.id
              ? 'border-red-400 bg-red-50/80 shadow-2xs'
              : 'border-zinc-200 bg-white hover:border-zinc-300 hover:bg-zinc-50/60'
          "
          @click="selectWall(wall.id)"
        >
          <div class="flex items-center gap-2.5 min-w-0">
            <span class="size-2.5 rounded-full bg-red-500 shrink-0" />
            <span class="text-sm font-medium text-zinc-800 truncate">{{ wall.name }}</span>
          </div>
          <UTooltip text="删除">
            <UButton
              icon="i-lucide-trash-2"
              size="xs"
              color="error"
              variant="ghost"
              @click.stop="store.deleteVirtualWall(wall.id)"
            />
          </UTooltip>
        </div>
      </div>

      <!-- Rename selected virtual wall -->
      <div
        v-if="store.selectedWall.value"
        class="p-3.5 border-t border-zinc-200 bg-zinc-50/90"
      >
        <UFormField label="虚拟墙名称" size="sm">
          <UInput
            :model-value="store.selectedWall.value.name"
            placeholder="输入虚拟墙名称"
            size="sm"
            class="w-full"
            @update:model-value="
              store.updateVirtualWall(store.selectedWall.value!.id, { name: String($event) })
            "
          />
        </UFormField>
      </div>
    </div>
  </aside>
</template>
