import { getCollection, type CollectionEntry } from 'astro:content'

import { env } from '../env'

import { newestFirst, orderedFaqs, splitLandingBlocks } from './groups'
import type { Locale } from './locales'
import { absoluteMediaUrl } from './strapi'

/** Typed reads of the Content Layer collections, per locale. */

export type StoryEntry = CollectionEntry<'dataStories'>
export type ArticleEntry = CollectionEntry<'articles'>

export const mediaUrl = (url: string): string => absoluteMediaUrl(env.CMS_URL, url)

export async function storiesIn(locale: Locale): Promise<StoryEntry[]> {
  const all = await getCollection('dataStories')
  return newestFirst(
    all.filter(e => e.data.locale === locale),
    e => e.data.publishedAt
  )
}

export async function articlesIn(locale: Locale): Promise<ArticleEntry[]> {
  const all = await getCollection('articles')
  return newestFirst(
    all.filter(e => e.data.locale === locale),
    e => e.data.publishedAt
  )
}

export async function landingIn(locale: Locale) {
  const blocks = (await getCollection('landingBlocks')).filter(e => e.data.locale === locale).map(e => e.data)
  return splitLandingBlocks(blocks)
}

export async function faqsIn(locale: Locale) {
  return orderedFaqs((await getCollection('faqs')).filter(e => e.data.locale === locale).map(e => e.data))
}

export async function brands() {
  return (await getCollection('makes')).map(e => e.data).sort((a, b) => b.n - a.n)
}

export async function regions() {
  return (await getCollection('regionStats')).map(e => e.data).sort((a, b) => b.fleet - a.fleet)
}

/** Which content kinds have at least one published entry in a locale (the nav only links to pages that exist). */
export async function hasContent(locale: Locale): Promise<{ stories: boolean; articles: boolean }> {
  const [stories, articles] = await Promise.all([storiesIn(locale), articlesIn(locale)])
  return { stories: stories.length > 0, articles: articles.length > 0 }
}
