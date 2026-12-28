import 'server-only'
import { Fragment } from 'react'

import { safeHref } from '@/lib/stories'
import type { BlockNode, InlineNode, ListNode } from '@/lib/stories'

const HEADING_CLASS: Record<1 | 2 | 3 | 4 | 5 | 6, string> = {
  1: 'text-2xl font-semibold tracking-tight',
  2: 'text-xl font-semibold tracking-tight',
  3: 'text-lg font-semibold',
  4: 'text-base font-semibold',
  5: 'text-sm font-semibold',
  6: 'text-sm font-medium'
}

function Inline({ nodes }: { nodes: readonly InlineNode[] }) {
  return (
    <>
      {nodes.map((node, index) => {
        if (node.type === 'link') {
          const href = safeHref(node.url)
          const inner = <Inline nodes={node.children} />
          return href ? (
            <a key={index} href={href} rel="noopener noreferrer" className="underline underline-offset-4">
              {inner}
            </a>
          ) : (
            <Fragment key={index}>{inner}</Fragment>
          )
        }
        let content = <>{node.text}</>
        if (node.code) content = <code className="rounded bg-muted px-1 py-0.5 font-mono text-[0.9em]">{content}</code>
        if (node.bold) content = <strong>{content}</strong>
        if (node.italic) content = <em>{content}</em>
        if (node.underline) content = <u>{content}</u>
        if (node.strikethrough) content = <s>{content}</s>
        return <Fragment key={index}>{content}</Fragment>
      })}
    </>
  )
}

function List({ list }: { list: ListNode }) {
  const Tag = list.format === 'ordered' ? 'ol' : 'ul'
  return (
    <Tag className={list.format === 'ordered' ? 'list-decimal pl-6' : 'list-disc pl-6'}>
      {list.children.map((item, index) => (
        <li key={index}>
          {item.children.map((child, childIndex) =>
            child.type === 'list' ? <List key={childIndex} list={child} /> : <Inline key={childIndex} nodes={[child]} />
          )}
        </li>
      ))}
    </Tag>
  )
}

/**
 * Strapi 5 "Blocks" rich text as React elements. React escapes every text node, a link must be http(s) or mailto (anything else
 * is plain text), and `mediaUrl` turns a CMS media url into an absolute one. Pure: nothing here reads env or the network.
 */
export function RichText({ nodes, mediaUrl }: { nodes: readonly BlockNode[]; mediaUrl: (url: string) => string }) {
  return (
    <div className="flex flex-col gap-3 leading-7">
      {nodes.map((node, index) => {
        switch (node.type) {
          case 'paragraph':
            return (
              <p key={index}>
                <Inline nodes={node.children} />
              </p>
            )
          case 'heading': {
            const Tag = `h${node.level}` as const
            return (
              <Tag key={index} className={HEADING_CLASS[node.level]}>
                <Inline nodes={node.children} />
              </Tag>
            )
          }
          case 'quote':
            return (
              <blockquote key={index} className="text-muted-foreground border-l-4 pl-4 italic">
                <Inline nodes={node.children} />
              </blockquote>
            )
          case 'code':
            return (
              <pre key={index} className="overflow-x-auto rounded-md bg-muted p-3 font-mono text-sm leading-6">
                <code>
                  <Inline nodes={node.children} />
                </code>
              </pre>
            )
          case 'list':
            return <List key={index} list={node} />
          case 'image': {
            const src = mediaUrl(node.image.url)
            if (!src) return null
            return (
              // A CMS upload: a plain img like the curation photos (no next/image quota, no host to allow-list).
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={index}
                src={src}
                alt={node.image.alternativeText ?? ''}
                width={node.image.width ?? undefined}
                height={node.image.height ?? undefined}
                loading="lazy"
                referrerPolicy="no-referrer"
                className="h-auto max-w-full rounded-md"
              />
            )
          }
        }
      })}
    </div>
  )
}
