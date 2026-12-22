import { mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { describe, expect, it } from 'vitest'

import App from '@/App.vue'
import { router } from '@/router'

describe('App', () => {
  it('renders the home view under the router', async () => {
    await router.push('/')
    await router.isReady()
    const wrapper = mount(App, { global: { plugins: [createPinia(), router] } })
    expect(wrapper.get('h1').text()).toBe('Cars UA content admin')
  })
})
