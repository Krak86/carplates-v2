<script setup lang="ts">
import { ADMIN_CMS_TYPES } from '@carplates/shared'

import ContentCountCard from '@/components/ContentCountCard.vue'
import { CMS_TYPE_LABELS } from '@/lib/cms-entries'
</script>

<template>
  <section>
    <h1>Cars UA content admin</h1>
    <p>
      Content in the CMS. See the <RouterLink :to="{ name: 'drafts' }">drafts and publish queue</RouterLink> and the <RouterLink :to="{ name: 'content-gaps' }">content gaps</RouterLink> (makes without a data story); quick-create for data stories is coming next.
    </p>
    <div class="count-grid">
      <ContentCountCard
        v-for="type in ADMIN_CMS_TYPES"
        :key="type"
        :type="type"
        :label="CMS_TYPE_LABELS[type]"
      />
    </div>
  </section>
</template>
