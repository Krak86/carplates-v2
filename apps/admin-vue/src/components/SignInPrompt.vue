<script setup lang="ts">
import { SIGN_IN_URL } from '@/lib/urls'

const brandIcon = `${import.meta.env.BASE_URL}brand-icon.png`
</script>

<template>
  <main class="notice">
    <h1>
      <img
        :src="brandIcon"
        width="32"
        height="32"
        alt=""
        class="brand-icon"
      > Cars UA admin
    </h1>
    <p>This area is for administrators.</p>
    <a :href="SIGN_IN_URL">Sign in on carsua.app</a>
  </main>
</template>
