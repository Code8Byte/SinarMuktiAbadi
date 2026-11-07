import { ref } from 'vue'

export function useDateRange() {
  const from = ref('')
  const to = ref('')

  function inRange(dateStr) {
    if (!dateStr) return true
    if (from.value && dateStr < from.value) return false
    if (to.value && dateStr > to.value) return false
    return true
  }

  return { from, to, inRange }
}
