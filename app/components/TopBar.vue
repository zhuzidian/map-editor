<script setup lang="ts">
import type { ToolMode } from '~/types/map'

const store = useEditorStore()
const clearPopoverOpen = ref(false)

const tools: { id: ToolMode; label: string; icon: string }[] = [
  { id: 'pan', label: '移动', icon: 'i-lucide-hand' },
  { id: 'select', label: '选择', icon: 'i-lucide-mouse-pointer-2' },
  { id: 'pose', label: '添加任务点', icon: 'i-lucide-navigation' },
  { id: 'wall', label: '添加虚拟墙', icon: 'i-lucide-shield-alert' },
]

function confirmClear() {
  store.clearAllAnnotations()
  clearPopoverOpen.value = false
}
</script>

<template>
  <div
    class="absolute top-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 rounded-xl bg-white/95 border border-zinc-200 shadow-sm px-2 py-1.5 backdrop-blur-sm"
  >
    <!-- Main Editing Tools -->
    <div class="flex items-center gap-1">
      <UButton
        v-for="item in tools"
        :key="item.id"
        :icon="item.icon"
        :label="item.label"
        size="sm"
        :color="store.tool.value === item.id ? 'primary' : 'neutral'"
        :variant="store.tool.value === item.id ? 'solid' : 'ghost'"
        @click="store.setTool(item.id)"
      />
    </div>

    <USeparator orientation="vertical" class="h-5" />

    <!-- Undo / Redo -->
    <div class="flex items-center gap-0.5">
      <UTooltip text="撤销">
        <UButton
          icon="i-lucide-undo-2"
          size="sm"
          color="neutral"
          variant="ghost"
          :disabled="!store.canUndo.value"
          @click="store.undo()"
        />
      </UTooltip>
      <UTooltip text="重做">
        <UButton
          icon="i-lucide-redo-2"
          size="sm"
          color="neutral"
          variant="ghost"
          :disabled="!store.canRedo.value"
          @click="store.redo()"
        />
      </UTooltip>
    </div>

    <USeparator orientation="vertical" class="h-5" />

    <!-- Clear -->
    <UPopover v-model:open="clearPopoverOpen">
      <UButton
        icon="i-lucide-trash-2"
        label="清空"
        size="sm"
        color="error"
        variant="ghost"
        :disabled="store.waypoints.value.length === 0 && store.virtualWalls.value.length === 0"
      />

      <template #content>
        <div class="p-3 w-56 space-y-3">
          <p class="text-xs text-zinc-700 leading-relaxed">
            确定要清空当前所有任务点和虚拟墙吗？
          </p>
          <div class="flex justify-end gap-2">
            <UButton
              size="xs"
              color="neutral"
              variant="outline"
              label="取消"
              @click="clearPopoverOpen = false"
            />
            <UButton
              size="xs"
              color="error"
              label="确认清空"
              @click="confirmClear"
            />
          </div>
        </div>
      </template>
    </UPopover>
  </div>
</template>
