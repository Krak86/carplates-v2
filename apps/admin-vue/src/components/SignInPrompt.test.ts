import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import SignInPrompt from '@/components/SignInPrompt.vue'

describe('SignInPrompt', () => {
  it('tells a non-admin the area is closed and links to sign in on the site', () => {
    const wrapper = mount(SignInPrompt)
    expect(wrapper.get('h1').text()).toBe('Cars UA admin')
    expect(wrapper.get('p').text()).toBe('This area is for administrators.')
    const link = wrapper.get('a')
    expect(link.text()).toBe('Sign in on carsua.app')
    expect(link.attributes('href')).toBe('http://localhost:5173/')
  })

  it('decorates the brand icon with an empty alt (the heading already names the app)', () => {
    const icon = mount(SignInPrompt).get('img')
    expect(icon.attributes('alt')).toBe('')
    expect(icon.attributes('src')).toBe(`${import.meta.env.BASE_URL}brand-icon.png`)
  })
})
