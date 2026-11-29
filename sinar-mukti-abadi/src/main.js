import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router'
import { vCan } from './shared/composables/usePermission'
import { useAuthStore } from './auth/authStore'
import './assets/main.css'

const app = createApp(App)
app.use(createPinia())
// Sesi lama (cookie) dipulihkan dan data dimuat sebelum halaman pertama dibuka.
await useAuthStore().restore()
app.use(router)
app.directive('can', vCan)
app.mount('#app')
