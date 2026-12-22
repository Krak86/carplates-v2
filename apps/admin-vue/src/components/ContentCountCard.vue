<script setup lang="ts">
import type { AdminCmsType } from '@carplates/shared'
import { computed } from 'vue'

import { useContentCount } from '@/composables/useContentCount'
import { StrapiError } from '@/lib/strapi'

const props = defineProps<{ type: AdminCmsType; label: string }>()

const { data, isPending, isError, error } = useContentCount(() => props.type)

// 503 = the api has no CMS URL / token (local setup without the CMS); anything else is a failed call.
const errorText = computed(() =>
  error.value instanceof StrapiError && error.value.status === 503
    ? 'The CMS is not configured on this API.'
    : 'Could not load the CMS counts.'
)
</script>

<template>
  <article class="count-card">
    <h2>{{ label }}</h2>
    <p
      v-if="isPending"
      role="status"
    >
      Loading...
    </p>
    <p
      v-else-if="isError"
      role="alert"
      class="danger"
    >
      {{ errorText }}
    </p>
    <dl
      v-else-if="data"
      class="count-stats"
    >
      <div>
        <dt>Never published</dt>
        <dd class="count-value">
          {{ data.unpublished }}
        </dd>
      </div>
      <div>
        <dt>Published</dt>
        <dd>{{ data.published }}</dd>
      </div>
      <div>
        <dt>Documents</dt>
        <dd>{{ data.documents }}</dd>
      </div>
    </dl>
  </article>
</template>
