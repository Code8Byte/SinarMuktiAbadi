import { konfirmasi } from '@/shared/composables/useToast'
import { defineStore } from 'pinia'
import { db, api, muatDariServer, kosongkan, dataBrowserLama, pindahkanDataLama } from '@/services/db'
import { syncAllSoStatus } from '@/services/sales'
import { capabilitiesFor, ROLES } from './permissions'

// Login dicek di server (password di-hash). Sesi memakai cookie PHP.
export const useAuthStore = defineStore('auth', {
  state: () => ({ user: null }),
  getters: {
    isLoggedIn: (state) => Boolean(state.user),
    role: (state) => state.user?.role || null,
    roleLabel() {
      return ROLES[this.role] || '-'
    },
    capabilities() {
      return capabilitiesFor(this.role)
    },
  },
  actions: {
    async masukDenganData(user) {
      this.user = user
      await muatDariServer()
      // Data yang dulu tersimpan di browser dipindah sekali ke server.
      const lama = user.role === 'admin' && !db_punyaData() ? dataBrowserLama() : null
      if (lama && (await konfirmasi('Ada data lama yang tersimpan di browser ini. Pindahkan ke database server sekarang?'))) {
        await pindahkanDataLama(lama, user.id)
      }
      // Status SO lama tersimpan dengan aturan "Close = lunas"; samakan dengan aturan sekarang.
      syncAllSoStatus()
    },
    async restore() {
      try {
        const { user } = await api('me')
        await this.masukDenganData(user)
      } catch {
        this.user = null
      }
    },
    async login(identifier, password) {
      try {
        const { user } = await api('login', { identifier, password })
        await this.masukDenganData(user)
        return { ok: true }
      } catch (e) {
        return { ok: false, message: e.message }
      }
    },
    async logout() {
      await api('logout', {}).catch(() => {})
      this.user = null
      kosongkan()
    },
    can(capability) {
      if (!capability) return true
      return this.capabilities.includes(capability)
    },
    canAny(list) {
      if (!list || !list.length) return true
      return list.some((c) => this.can(c))
    },
  },
})

function db_punyaData() {
  return db.customers.length > 0 || db.salesOrders.length > 0 || db.items.length > 0
}
