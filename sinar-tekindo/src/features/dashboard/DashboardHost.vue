<script setup>
import { computed, defineAsyncComponent } from 'vue'
import { useAuthStore } from '@/auth/authStore'

const auth = useAuthStore()

const VIEWS = {
  admin: defineAsyncComponent(() => import('./AdminDashboardView.vue')),
  owner: defineAsyncComponent(() => import('./OwnerDashboardView.vue')),
}

const current = computed(() => VIEWS[auth.role] || VIEWS.admin)
</script>

<template>
  <component :is="current" />
</template>
