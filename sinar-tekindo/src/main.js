import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router'
import { vCan } from './shared/composables/usePermission'
import './assets/main.css'

const app = createApp(App)
app.use(createPinia())
app.use(router)
app.directive('can', vCan)
app.mount('#app')
