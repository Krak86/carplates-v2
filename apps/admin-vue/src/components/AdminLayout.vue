<script setup lang="ts">
import { ref } from 'vue'

import { CMS_ADMIN_URL, LANDING_URL, SITE_ADMIN_URL, SITE_URL } from '@/lib/urls'
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()
const brandIcon = `${import.meta.env.BASE_URL}brand-icon.png`
const signOutFailed = ref(false)

async function signOut(): Promise<void> {
  signOutFailed.value = false
  try {
    await auth.signOut()
  } catch {
    signOutFailed.value = true
  }
}

// Grows with the pages (4.4+); each entry is a named route.
const nav = [
  { to: { name: 'home' }, label: 'Overview' },
  { to: { name: 'drafts' }, label: 'Drafts' },
  { to: { name: 'content-gaps' }, label: 'Content gaps' }
] as const
</script>

<template>
  <div class="layout">
    <nav class="sidebar" aria-label="Admin">
      <RouterLink :to="{ name: 'home' }" class="brand">
        <img :src="brandIcon" width="28" height="28" alt="" class="brand-icon" />
        <span><strong>Cars UA</strong><small>content admin</small></span>
      </RouterLink>
      <RouterLink v-for="item in nav" :key="item.label" :to="item.to" class="nav-link">{{ item.label }}</RouterLink>
    </nav>
    <div class="page">
      <header class="topbar">
        <nav class="external" aria-label="Other apps">
          <a :href="SITE_ADMIN_URL">Classic admin</a>
          <a :href="CMS_ADMIN_URL">CMS (Strapi)</a>
          <a :href="LANDING_URL">Landing (Astro)</a>
          <a :href="SITE_URL">Back to carsua.app</a>
        </nav>
        <div class="account">
          <span>
            Signed in as <strong>{{ auth.displayName }}</strong>
          </span>
          <button type="button" @click="signOut">Sign out</button>
          <span v-if="signOutFailed" role="alert" class="danger">Could not sign out. Try again.</span>
        </div>
      </header>
      <main class="content">
        <RouterView />
      </main>
    </div>
  </div>
</template>
