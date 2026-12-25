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
	foreach ( BLOCKS as $block ) {
		$args = array();

		if ( ! is_block_enabled( $block ) ) {
			$args['supports'] = array(
				'html'     => false,
				'inserter' => false,
			);
		}

		$type = register_block_type( dirname( __DIR__ ) . '/build/' . $block, $args );

		if ( 'region-stats' === $block && false !== $type ) {
			add_region_editor_data( $type->editor_script_handles );
		}
	}
}

/**
 * Hands the editor the region picker's translated labels.
 *
 * @param string[] $handles The block's editor script handles.
 */
function add_region_editor_data( array $handles ): void {
	$regions = array();
	foreach ( region_labels() as $value => $label ) {
		$regions[] = array(
			'value' => $value,
			'label' => $label,
		);
	}

	$data = array(
		'panel'      => __( 'Settings', 'carsua' ),
		'label'      => __( 'Region', 'carsua' ),
		'allRegions' => __( 'All regions', 'carsua' ),
		'regions'    => $regions,
	);

	foreach ( $handles as $handle ) {
		wp_add_inline_script( $handle, 'window.carsuaRegionStats = ' . wp_json_encode( $data, JSON_HEX_TAG ) . ';', 'before' );
	}
}
