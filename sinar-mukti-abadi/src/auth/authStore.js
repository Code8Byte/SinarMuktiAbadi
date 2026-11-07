import { defineStore } from 'pinia'
import { db } from '@/services/db'
import { capabilitiesFor, ROLES } from './permissions'
import { company } from '@/config/company'

const SESSION_KEY = `erp.${company.code}.session`

export const useAuthStore = defineStore('auth', {
  state: () => ({
    userId: Number(localStorage.getItem(SESSION_KEY)) || null,
  }),
  getters: {
    user: (state) => db.users.find((u) => u.id === state.userId) || null,
    isLoggedIn: (state) => Boolean(state.userId && db.users.some((u) => u.id === state.userId && u.isActive)),
    role() {
      return this.user?.role || null
    },
    roleLabel() {
      return ROLES[this.role] || '-'
    },
    capabilities() {
      return capabilitiesFor(this.role)
    },
  },
  actions: {
    login(identifier, password) {
      const key = String(identifier || '').trim().toLowerCase()
      const user = db.users.find(
        (u) => u.username.toLowerCase() === key || u.email.toLowerCase() === key,
      )
      if (!user) return { ok: false, message: 'Username atau email tidak ditemukan.' }
      if (!user.isActive) return { ok: false, message: 'Akun ini sedang dinonaktifkan.' }
      if (user.password !== password) return { ok: false, message: 'Kata sandi salah.' }
      this.userId = user.id
      localStorage.setItem(SESSION_KEY, String(user.id))
      return { ok: true }
    },
    logout() {
      this.userId = null
      localStorage.removeItem(SESSION_KEY)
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
