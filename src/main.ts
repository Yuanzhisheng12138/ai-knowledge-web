import { createApp } from 'vue'

import ElementPlus from 'element-plus'
import zhCn from 'element-plus/es/locale/lang/zh-cn'
import 'element-plus/dist/index.css'

import './styles/main.css'

import App from './App.vue'
import { setUnauthorizedHandler } from './api/http'
import router from './router'
import { pinia } from './stores'
import { useAuthStore } from './stores/auth'

const app = createApp(App)

app.use(pinia)
app.use(router)
app.use(ElementPlus, { locale: zhCn })

const authStore = useAuthStore(pinia)

setUnauthorizedHandler(() => {
  authStore.clearSession()
  const current = router.currentRoute.value
  if (current.name !== 'login') {
    void router.replace({
      name: 'login',
      query: current.fullPath === '/' ? undefined : { redirect: current.fullPath },
    })
  }
})

app.mount('#app')
