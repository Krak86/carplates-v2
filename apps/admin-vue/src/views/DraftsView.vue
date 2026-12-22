<script setup lang="ts">
import { ADMIN_CMS_STATUSES, ADMIN_CMS_TYPES } from '@carplates/shared'
import type { AdminCmsStatus, AdminCmsType } from '@carplates/shared'
import { computed, ref } from 'vue'

import { useCmsList } from '@/composables/useCmsList'
import { CMS_TYPE_LABELS, cmsEditUrl, entryTitle, formatUpdated } from '@/lib/cms-entries'
import { StrapiError } from '@/lib/strapi'

const STATUS_LABELS: Record<AdminCmsStatus, string> = {
  draft: 'Drafts (working copies)',
  published: 'Published (live)'
}

const type = ref<AdminCmsType>('articles')
const status = ref<AdminCmsStatus>('draft')
const page = ref(1)

// A different type or status is a different list: back to its first page.
function choose(): void {
  page.value = 1
}

const { data, isPending, isError, error, isPlaceholderData } = useCmsList(type, () => ({
  status: status.value,
  page: page.value
}))

const pagination = computed(() => data.value?.meta.pagination)
const errorText = computed(() => {
  if (!(error.value instanceof StrapiError)) return 'Could not load the list.'
  if (error.value.status === 503) return 'The CMS is not configured on this API.'
  if (error.value.status === 401 || error.value.status === 403) return 'Your session is not an admin session. Sign in again.'
  return 'Could not load the list.'
})
</script>

<template>
  <section>
    <h1>Drafts and publish queue</h1>
    <p>
      Newest edit first, default locale. In Strapi 5 every document has a draft copy, so "Drafts" lists all of them; a document
      missing from "Published" has never been published.
    </p>

    <form
      class="filters"
      @submit.prevent
    >
      <label for="drafts-type">
        Content type
        <select
          id="drafts-type"
          v-model="type"
          @change="choose"
        >
          <option
            v-for="t in ADMIN_CMS_TYPES"
            :key="t"
            :value="t"
          >{{ CMS_TYPE_LABELS[t] }}</option>
        </select>
      </label>
      <label for="drafts-status">
        Copy
        <select
          id="drafts-status"
          v-model="status"
          @change="choose"
        >
          <option
            v-for="s in ADMIN_CMS_STATUSES"
            :key="s"
            :value="s"
          >{{ STATUS_LABELS[s] }}</option>
        </select>
      </label>
    </form>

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
    <template v-else-if="data">
      <p
        v-if="data.data.length === 0"
        role="status"
      >
        Nothing here.
      </p>
      <div
        v-else
        class="table-wrap"
        :aria-busy="isPlaceholderData"
      >
        <table class="entries">
          <caption>
            {{ CMS_TYPE_LABELS[type] }}, {{ status === 'draft' ? 'drafts' : 'published' }}: {{ pagination?.total }} in total
          </caption>
          <thead>
            <tr>
              <th scope="col">
                Title
              </th>
              <th scope="col">
                Slug
              </th>
              <th scope="col">
                Locale
              </th>
              <th scope="col">
                Updated
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="entry in data.data"
              :key="entry.documentId"
            >
              <th scope="row">
                <a :href="cmsEditUrl(type, entry.documentId)">{{ entryTitle(entry) }}</a>
              </th>
              <td>{{ entry.slug ?? '-' }}</td>
              <td>{{ entry.locale ?? '-' }}</td>
              <td>
                <time :datetime="entry.updatedAt">{{ formatUpdated(entry.updatedAt) }}</time>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <nav
        v-if="pagination && pagination.pageCount > 1"
        class="pager"
        aria-label="Pages"
      >
        <button
          type="button"
          :disabled="page <= 1"
          @click="page -= 1"
        >
          Previous
        </button>
        <span>Page {{ pagination.page }} of {{ pagination.pageCount }}</span>
        <button
          type="button"
          :disabled="page >= pagination.pageCount"
          @click="page += 1"
        >
          Next
        </button>
      </nav>
    </template>
  </section>
</template>
