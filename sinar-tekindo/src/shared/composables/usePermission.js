import { useAuthStore } from '@/auth/authStore'

export function usePermission() {
  const auth = useAuthStore()
  return {
    can: (capability) => auth.can(capability),
    canAny: (list) => auth.canAny(list),
  }
}

export const vCan = {
  mounted(el, binding) {
    const auth = useAuthStore()
    const list = Array.isArray(binding.value) ? binding.value : [binding.value]
    if (!auth.canAny(list)) el.remove()
  },
}
