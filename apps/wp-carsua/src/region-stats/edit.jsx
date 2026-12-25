import { InspectorControls, useBlockProps } from '@wordpress/block-editor'
import { Disabled, PanelBody, SelectControl } from '@wordpress/components'
import ServerSideRender from '@wordpress/server-side-render'

import metadata from './block.json'

export default function Edit({ attributes, setAttributes }) {
  // Set by register_blocks(): the labels are translated once, in PHP.
  const { panel, label, allRegions, regions = [] } = window.carsuaRegionStats ?? {}

  return (
    <>
      <InspectorControls>
        <PanelBody title={panel}>
          <SelectControl
            __next40pxDefaultSize
            label={label}
            value={attributes.region}
            options={[{ value: '', label: allRegions }, ...regions]}
            onChange={region => setAttributes({ region })}
          />
        </PanelBody>
      </InspectorControls>
      <div {...useBlockProps()}>
        <Disabled>
          <ServerSideRender block={metadata.name} attributes={attributes} skipBlockSupportAttributes />
        </Disabled>
      </div>
    </>
  )
}
