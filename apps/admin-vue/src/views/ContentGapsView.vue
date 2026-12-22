<script setup lang="ts">
import { computed, ref } from 'vue'

import { useMakes } from '@/composables/useMakes'
import { useStoryBrandSlugs } from '@/composables/useStoryBrandSlugs'
import { cmsCreateUrl } from '@/lib/cms-entries'
import { findContentGaps } from '@/lib/content-gaps'
import { GraphqlError } from '@/lib/graphql'
import { StrapiError } from '@/lib/strapi'

const LIMITS = [10, 25, 50, 100] as const
const DEFAULT_LIMIT = 25

const limit = ref<number>(DEFAULT_LIMIT)

const makes = useMakes()
const slugs = useStoryBrandSlugs()

const result = computed(() =>
  makes.data.value && slugs.data.value ? findContentGaps(makes.data.value, slugs.data.value) : null
)
const shown = computed(() => result.value?.gaps.slice(0, limit.value) ?? [])
const createUrl = cmsCreateUrl('data-stories')
const numbers = new Intl.NumberFormat('en-GB')

const isPending = computed(() => makes.isPending.value || slugs.isPending.value)
const errorText = computed(() => {
  const error = slugs.error.value ?? makes.error.value
  if (!error) return null
  if (error instanceof StrapiError) {
    if (error.status === 503) return 'The CMS is not configured on this API.'
    if (error.status === 401 || error.status === 403) return 'Your session is not an admin session. Sign in again.'
    return 'Could not read the data stories from the CMS.'
  }
  if (error instanceof GraphqlError) return 'Could not load the makes from the API.'
  return 'Could not load the content gaps.'
})
</script>

<template>
  <section>
    <h1>Content gaps</h1>
    <p>
      The biggest makes in the registry that have no data story yet, drafts included. A story counts for a make when its
      brand slug equals the make's URL slug.
    </p>

    <form
      class="filters"
      @submit.prevent
    >
      <label for="gaps-limit">
        Show
        <select
          id="gaps-limit"
          v-model.number="limit"
        >
          <option
            v-for="n in LIMITS"
            :key="n"
            :value="n"
          >Top {{ n }} gaps</option>
        </select>
      </label>
    </form>

    <p
      v-if="errorText"
      role="alert"
      class="danger"
    >
      {{ errorText }}
    </p>
    <p
      v-else-if="isPending"
      role="status"
    >
      Loading...
    </p>
    <template v-else-if="result">
      <p
        v-if="result.gaps.length === 0"
        role="status"
      >
        Every make has a data story.
      </p>
      <div
        v-else
        class="table-wrap"
      >
        <table class="entries">
          <caption>
            {{ result.gaps.length }} of {{ result.total }} makes have no data story; the biggest {{ shown.length }} are listed.
          </caption>
          <thead>
            <tr>
              <th scope="col">
                Rank
              </th>
              <th scope="col">
                Make
              </th>
              <th scope="col">
                Cars
              </th>
              <th scope="col">
                Models
              </th>
              <th scope="col">
                Story
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="gap in shown"
              :key="gap.make.id"
            >
              <td>{{ gap.rank }}</td>
              <th scope="row">
                {{ gap.make.name }} <small class="muted">{{ gap.make.id }}</small>
              </th>
              <td>{{ numbers.format(gap.make.cars) }}</td>
              <td>{{ numbers.format(gap.make.modelCount) }}</td>
              <td>
                <a :href="createUrl">Create story for {{ gap.make.name }}</a>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="muted">
        The link opens an empty form in Strapi: set the brand slug to the slug shown beside the make.
      </p>
    </template>
  </section>
</template>
