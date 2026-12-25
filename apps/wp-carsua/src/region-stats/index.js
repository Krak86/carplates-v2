import { registerBlockType } from '@wordpress/blocks'

import metadata from './block.json'
import Edit from './edit'
import './style.scss'

// No `save`: PHP renders the block, so the post stores only the block comment.
registerBlockType(metadata.name, { edit: Edit })
