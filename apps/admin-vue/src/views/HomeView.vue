<script setup lang="ts">
import { ADMIN_CMS_TYPES } from '@carplates/shared'
import type { AdminCmsType } from '@carplates/shared'

import ContentCountCard from '@/components/ContentCountCard.vue'

// A `Record` keeps this list complete when a content type is added to the shared contract.
const labels: Record<AdminCmsType, string> = {
  articles: 'Articles',
  'data-stories': 'Data stories',
  faqs: 'FAQ',
  'landing-blocks': 'Landing blocks'
}
</script>

<template>
  <section>
    <h1>Cars UA content admin</h1>
    <p>Content in the CMS. The drafts page, content gaps and quick-create for data stories are coming next.</p>
    <div class="count-grid">
      <ContentCountCard
        v-for="type in ADMIN_CMS_TYPES"
        :key="type"
        :type="type"
        :label="labels[type]"
      />
    </div>
  </section>
</template>
