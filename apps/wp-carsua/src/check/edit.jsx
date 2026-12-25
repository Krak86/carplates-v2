import { useBlockProps } from '@wordpress/block-editor'
import { Disabled } from '@wordpress/components'
import ServerSideRender from '@wordpress/server-side-render'

import metadata from './block.json'
import './editor.scss'

// The editor shows the same PHP output as the page, so there is one markup to maintain.
export default function Edit({ attributes }) {
  return (
    <div {...useBlockProps()}>
      <Disabled>
        <ServerSideRender block={metadata.name} attributes={attributes} skipBlockSupportAttributes />
      </Disabled>
    </div>
  )
}
