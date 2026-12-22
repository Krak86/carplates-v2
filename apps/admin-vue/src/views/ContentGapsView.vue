<script setup lang="ts">
import { computed, ref } from 'vue'

import { useCreateStoryDraft } from '@/composables/useCreateStoryDraft'
import { useMakes } from '@/composables/useMakes'
import { useStoryBrandSlugs } from '@/composables/useStoryBrandSlugs'
import { cmsEditUrl } from '@/lib/cms-entries'
import { findContentGaps } from '@/lib/content-gaps'
import { GraphqlError } from '@/lib/graphql'
import type { Make } from '@/lib/makes'
import { StrapiError } from '@/lib/strapi'
import { storyDraftErrorText } from '@/lib/story-draft'

const LIMITS = [10, 25, 50, 100] as const
const DEFAULT_LIMIT = 25

const limit = ref<number>(DEFAULT_LIMIT)

const makes = useMakes()
const slugs = useStoryBrandSlugs()

const result = computed(() =>
  makes.data.value && slugs.data.value ? findContentGaps(makes.data.value, slugs.data.value) : null
)
const shown = computed(() => result.value?.gaps.slice(0, limit.value) ?? [])
const numbers = new Intl.NumberFormat('en-GB')

const create = useCreateStoryDraft()
/** Drafts made in this visit: the row leaves the table once the story exists, so the link to the draft lives here. */
const created = ref<{ makeName: string; documentId: string }[]>([])
const createError = computed(() =>
  create.isError.value
    ? `${create.variables.value?.name ?? 'the make'}: ${storyDraftErrorText(create.error.value)}`
    : null
)

function createStory(make: Make): void {
  create.mutate(make, {
    onSuccess: ({ documentId }) => {
      created.value.push({ makeName: make.name, documentId })
    }
  })
}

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

    <div
      role="status"
      class="created"
    >
      <p
        v-for="story in created"
        :key="story.documentId"
      >
        Draft created for {{ story.makeName }}.
        <a
          :href="cmsEditUrl('data-stories', story.documentId)"
          target="_blank"
          rel="noopener noreferrer"
        >Finish {{ story.makeName }} in Strapi</a>
      </p>
    </div>
    <p
      v-if="createError"
      role="alert"
      class="danger"
    >
      {{ createError }}
    </p>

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
                <button
                  type="button"
                  :disabled="create.isPending.value"
                  @click="createStory(gap.make)"
                >
                  {{
                    create.isPending.value && create.variables.value?.id === gap.make.id
                      ? 'Creating draft...'
                      : `Create draft for ${gap.make.name}`
                  }}
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="muted">
        The button creates an unpublished draft in Strapi (Ukrainian, with the make's brand slug, a summary and two
        figures from the registry). Finish and publish it there.
      </p>
    </template>
  </section>
</template>
