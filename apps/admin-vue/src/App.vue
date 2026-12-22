<script setup lang="ts">
import { onMounted } from 'vue'

import AdminLayout from '@/components/AdminLayout.vue'
import SignInPrompt from '@/components/SignInPrompt.vue'
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()

onMounted(() => {
  void auth.load()
})
</script>

<template>
  <!-- `idle` is the frame before `onMounted` runs: same as loading. -->
  <main
    v-if="auth.status === 'idle' || auth.status === 'loading'"
    class="notice"
  >
    <h1>Cars UA admin</h1>
    <p role="status">
      Loading...
    </p>
  </main>
  <main
    v-else-if="auth.status === 'failed'"
    class="notice"
  >
    <h1>Cars UA admin</h1>
    <p
      role="alert"
      class="danger"
    >
      Could not reach the API. Reload to retry.
    </p>
  </main>
  <SignInPrompt v-else-if="!auth.isAdmin" />
  <AdminLayout v-else />
</template>
