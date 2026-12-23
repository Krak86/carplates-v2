<?php
/**
 * Block registration.
 *
 * @package Carsua
 */

namespace Carsua;

/**
 * Registers the blocks from their built block.json.
 *
 * A switched-off block stays registered, so posts that already hold it do not
 * break in the editor. It renders nothing and leaves the inserter.
 */
function register_blocks(): void {
	$args = array();

	if ( ! is_block_enabled( 'check' ) ) {
		$args['supports'] = array(
			'html'     => false,
			'inserter' => false,
		);
	}

	register_block_type( dirname( __DIR__ ) . '/build/check', $args );
}
