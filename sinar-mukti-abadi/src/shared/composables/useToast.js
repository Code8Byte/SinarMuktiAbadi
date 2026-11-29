import { reactive } from 'vue'

export const toasts = reactive([])

let seq = 0

export function pushToast(message, type = 'success') {
  const id = ++seq
  toasts.push({ id, message, type })
  setTimeout(() => {
    const idx = toasts.findIndex((t) => t.id === id)
    if (idx >= 0) toasts.splice(idx, 1)
  }, 3500)
}

export function useToast() {
  return {
    success: (m) => pushToast(m, 'success'),
    error: (m) => pushToast(m, 'error'),
    info: (m) => pushToast(m, 'info'),
  }
}

// Pengganti window.confirm: modal dari aplikasi, bukan kotak "localhost says".
export const dialog = reactive({ open: false, message: '', resolve: null })

export function konfirmasi(message) {
  dialog.resolve?.(false)
  return new Promise((resolve) => Object.assign(dialog, { open: true, message, resolve }))
}

export function jawabKonfirmasi(ya) {
  dialog.resolve?.(ya)
  Object.assign(dialog, { open: false, resolve: null })
}
