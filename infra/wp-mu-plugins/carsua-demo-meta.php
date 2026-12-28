<?php
/**
 * Plugin Name: carsua demo - favicon and link preview
 * Description: carsua.app's favicon, meta description and Open Graph / Twitter tags on the demo site. Only for wp.carsua.app: never part of the partner plugin.
 *
 * Loaded through WPMU_PLUGIN_DIR (infra/docker-compose.prod.yml), outside the wp_files volume. The images are carsua.app's own (no copies to keep in step).
 */

defined( 'ABSPATH' ) || exit;

// Core's site icon tags (front, admin, login) and the /favicon.ico redirect all go through this filter.
add_filter(
	'get_site_icon_url',
	static function ( string $url, int $size ): string {
		if ( $size <= 48 ) {
			return 'https://carsua.app/favicon.ico';
		}
		return 'https://carsua.app/apple-touch-icon-180x180.png';
	},
	10,
	2
);

add_action(
	'wp_head',
	static function (): void {
		$title       = wp_get_document_title();
		$description = 'Demo site of the carsua.app WordPress plugin: check a Ukrainian vehicle by plate number or VIN.';
		$url         = is_singular() ? (string) get_permalink() : home_url( '/' );
		$image       = 'https://carsua.app/og/default.png';

		$tags = array(
			array( 'name', 'description', $description ),
			array( 'property', 'og:site_name', 'Cars UA' ),
			array( 'property', 'og:type', 'website' ),
			array( 'property', 'og:title', $title ),
			array( 'property', 'og:description', $description ),
			array( 'property', 'og:url', $url ),
			array( 'property', 'og:image', $image ),
			array( 'property', 'og:image:type', 'image/png' ),
			array( 'property', 'og:image:width', '1200' ),
			array( 'property', 'og:image:height', '630' ),
			array( 'name', 'twitter:card', 'summary_large_image' ),
			array( 'name', 'twitter:title', $title ),
			array( 'name', 'twitter:description', $description ),
			array( 'name', 'twitter:image', $image ),
		);

		foreach ( $tags as list( $attribute, $key, $value ) ) {
			printf( '<meta %s="%s" content="%s">' . "\n", esc_attr( $attribute ), esc_attr( $key ), esc_attr( $value ) );
		}
	},
	5
);
