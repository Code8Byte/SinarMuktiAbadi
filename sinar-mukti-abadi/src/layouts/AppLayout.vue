<script setup>
import { konfirmasi } from '@/shared/composables/useToast'
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/auth/authStore'
import { company } from '@/config/company'
import { buildMenu } from '@/navigation/menu'
import ToastHost from '@/shared/components/ToastHost.vue'

const auth = useAuthStore()
const router = useRouter()
const route = useRoute()

const groups = computed(() => buildMenu(auth))
const openGroup = ref(null)
const mobileOpen = ref(false)

watch(() => route.fullPath, () => {
  openGroup.value = null
  mobileOpen.value = false
})

function toggle(title) {
  openGroup.value = openGroup.value === title ? null : title
}

function isActiveGroup(group) {
  // Menu satu pintu tetap menyala di semua halaman bagiannya (detail nota, hutang, dst.).
  if (!group.items) {
    const bagian = (p) => p.split('/')[1]
    return group.to.name === 'dashboard' ? route.name === 'dashboard' : bagian(route.path) === bagian(router.resolve(group.to).path)
  }
  return group.items.some((item) => route.name === item.to.name)
}

async function logout() {
  if (!(await konfirmasi('Keluar dari aplikasi?'))) return
  await auth.logout()
  router.push({ name: 'login' })
}
</script>

<template>
  <div class="flex min-h-screen flex-col">
    <header class="no-print sticky top-0 z-30 border-b border-slate-300 bg-surface">
      <div class="mx-auto flex max-w-[1240px] items-center justify-between gap-4 px-4 py-2.5">
        <RouterLink :to="{ name: 'dashboard' }" class="flex min-w-0 shrink-0 items-center gap-2.5">
          <img :src="company.icon" alt="" class="h-9 w-9 shrink-0" />
          <div class="min-w-0">
          <div class="truncate text-base font-bold leading-tight text-slate-900">{{ company.title }}</div>
          </div>
        </RouterLink>

        <nav class="navreel relative hidden lg:flex">
          <template v-for="group in groups" :key="group.title">
            <RouterLink
              v-if="!group.items"
              :to="group.to"
              class="navreel-item"
              :class="isActiveGroup(group) ? 'navreel-item-active' : ''"
            >
              <span :key="route.name" class="block" :class="isActiveGroup(group) ? 'navreel-roll' : ''">{{ group.title }}</span>
            </RouterLink>

            <div v-else class="relative">
              <button
                class="navreel-item"
                :class="isActiveGroup(group) ? 'navreel-item-active' : ''"
                @click="toggle(group.title)"
              >
                <span :key="route.name" class="block" :class="isActiveGroup(group) ? 'navreel-roll' : ''">{{ group.title }}</span>
              </button>

              <div v-if="openGroup === group.title" class="absolute left-0 top-full z-40 mt-1 w-56 overflow-hidden rounded-lg bg-surface py-1 shadow-[0_2px_4px_rgba(17,17,17,.08),0_12px_28px_-12px_rgba(17,17,17,.3)]">
                <RouterLink
                  v-for="item in group.items" :key="item.label" :to="item.to"
                  class="block px-3 py-2 text-sm text-slate-700 hover:bg-slate-100"
                  active-class="bg-brand-50 font-semibold !text-brand-700"
                >
                  {{ item.label }}
                </RouterLink>
              </div>
            </div>
          </template>
        </nav>

        <div class="hidden shrink-0 items-center gap-2 lg:flex">
          <RouterLink :to="{ name: 'account' }" class="text-[13px] font-medium text-slate-700 underline-offset-2 hover:underline" title="Akun saya">{{ auth.user?.name }}</RouterLink>
          <span class="border-l border-slate-200 pl-2 text-xs text-slate-500">{{ auth.roleLabel }}</span>
          <button class="btn-secondary btn-sm ml-1" @click="logout">Keluar</button>
        </div>

        <button class="btn-secondary btn-sm lg:hidden" @click="mobileOpen = !mobileOpen">Menu</button>
      </div>

      <div v-if="mobileOpen" class="border-t border-slate-200 px-4 pb-4 pt-1 lg:hidden">
        <div v-for="group in groups" :key="group.title" class="py-1">
          <RouterLink v-if="!group.items" :to="group.to" class="block rounded-md px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100">
            {{ group.title }}
          </RouterLink>
          <template v-else>
            <p class="px-3 pb-0.5 pt-1 text-xs font-semibold text-slate-500">{{ group.title }}</p>
            <RouterLink
              v-for="item in group.items" :key="item.label" :to="item.to"
              class="block rounded-md px-3 py-2 text-sm text-slate-700 hover:bg-slate-100"
              active-class="bg-brand-50 font-semibold !text-brand-700"
            >
              {{ item.label }}
            </RouterLink>
          </template>
        </div>
        <div class="mt-2 flex items-center justify-between border-t border-slate-200 pt-3">
          <RouterLink :to="{ name: 'account' }" class="text-[13px] text-slate-700 underline" @click="mobileOpen = false">{{ auth.user?.name }} &middot; {{ auth.roleLabel }}</RouterLink>
          <button class="btn-secondary btn-sm" @click="logout">Keluar</button>
        </div>
      </div>
    </header>

    <div v-if="openGroup" class="fixed inset-0 z-20" @click="openGroup = null" />

    <main class="mx-auto w-full max-w-[1240px] flex-1 p-4">
      <RouterView v-slot="{ Component }">
        <component :is="Component" />
      </RouterView>
    </main>

    <footer class="no-print border-t border-slate-300 py-3.5">
      <div class="mx-auto max-w-[1240px] px-4 text-[13px] text-slate-500">&copy; {{ new Date().getFullYear() }} {{ company.title }}</div>
    </footer>

    <ToastHost />
  </div>
</template>
