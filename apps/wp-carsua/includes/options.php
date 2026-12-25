<?php
/**
 * The plugin's one option: defaults, sanitizing, reading.
 *
 * @package Carsua
 */

namespace Carsua;

const OPTION = 'carsua_settings';

// 'auto' follows the site language; the others are carsua.app's own `?lang=` codes.
const LANGUAGES = array( 'auto', 'ua', 'ru', 'en' );
// 'auto' keeps the partner theme's colours.
const THEMES = array( 'auto', 'light', 'dark' );
const BLOCKS = array( 'check', 'region-stats' );

// Cached answer of carsua.app; uninstall.php removes it.
const REGION_STATS_TRANSIENT = 'carsua_region_stats';

const DEFAULT_LANGUAGE = 'auto';
const DEFAULT_THEME    = 'auto';

/**
 * Settings of a site that never saved the settings page.
 *
 * @return array{language: string, theme: string, blocks: list<string>}
 */
function default_settings(): array {
	return array(
		'language' => DEFAULT_LANGUAGE,
		'theme'    => DEFAULT_THEME,
		'blocks'   => BLOCKS,
	);
}

/**
 * Turns anything (a form post, a stored value) into valid settings.
 *
 * @param mixed $input Untrusted value.
 * @return array{language: string, theme: string, blocks: list<string>}
 */
function sanitize_settings( $input ): array {
	if ( ! is_array( $input ) ) {
		return default_settings();
	}

	$language = is_string( $input['language'] ?? null ) ? sanitize_key( $input['language'] ) : '';
	$theme    = is_string( $input['theme'] ?? null ) ? sanitize_key( $input['theme'] ) : '';
	// No `blocks` key means every checkbox was cleared.
	$blocks = is_array( $input['blocks'] ?? null ) ? array_filter( $input['blocks'], 'is_string' ) : array();

	return array(
		'language' => in_array( $language, LANGUAGES, true ) ? $language : DEFAULT_LANGUAGE,
		'theme'    => in_array( $theme, THEMES, true ) ? $theme : DEFAULT_THEME,
		'blocks'   => array_values( array_intersect( BLOCKS, array_map( 'sanitize_key', $blocks ) ) ),
	);
}

/**
 * The saved settings, always complete and valid.
 *
 * @return array{language: string, theme: string, blocks: list<string>}
 */
function plugin_settings(): array {
	return sanitize_settings( get_option( OPTION, default_settings() ) );
}

/**
 * Whether the site owner left a block switched on.
 *
 * @param string $block One of BLOCKS.
 */
function is_block_enabled( string $block ): bool {
	return in_array( $block, plugin_settings()['blocks'], true );
}
