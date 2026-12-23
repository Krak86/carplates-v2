<?php
/**
 * The [carsua_check] shortcode, for classic themes and page builders.
 *
 * @package Carsua
 */

namespace Carsua;

/**
 * Registers the shortcodes.
 */
function register_shortcodes(): void {
	add_shortcode( 'carsua_check', __NAMESPACE__ . '\\check_shortcode' );
}

/**
 * Renders [carsua_check] with the block's own style and view script.
 */
function check_shortcode(): string {
	$html  = render_check();
	$block = \WP_Block_Type_Registry::get_instance()->get_registered( 'carsua/check' );

	if ( '' !== $html && null !== $block ) {
		array_map( 'wp_enqueue_style', $block->style_handles );
		array_map( 'wp_enqueue_script', $block->view_script_handles );
	}

	return $html;
}
