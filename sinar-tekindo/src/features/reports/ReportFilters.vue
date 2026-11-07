<script setup>
defineProps({
  from: { type: String, default: '' },
  to: { type: String, default: '' },
})
const emit = defineEmits(['update:from', 'update:to'])
</script>

<template>
  <div class="mb-6 flex flex-wrap items-end gap-3 rounded-lg border border-slate-200 bg-white p-4">
    <div>
      <label class="label">Dari Tanggal</label>
      <input :value="from" class="input w-44" type="date" @input="emit('update:from', $event.target.value)" />
    </div>
    <div>
      <label class="label">Sampai Tanggal</label>
      <input :value="to" class="input w-44" type="date" @input="emit('update:to', $event.target.value)" />
    </div>
    <div class="flex flex-wrap items-end gap-3">
      <slot />
    </div>
    <button class="btn-secondary ml-auto" @click="emit('update:from', ''); emit('update:to', '')">Reset Filter</button>
  </div>
</template>
