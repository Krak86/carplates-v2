<?php
/**
 * Plugin Name: Carsua API stub (Playground only)
 *
 * Answers every request to carsua.app, so development and tests never call
 * production. `?carsua_stub=down` on any page imitates an outage,
 * `?carsua_stub=up` ends it; both drop the plugin's cache.
 *
 * @package Carsua
 */

// Lets the e2e make sure the stub is mounted before it renders anything.
add_action(
	'send_headers',
	function () {
		header( 'X-Carsua-Stub: 1' );
	}
);

add_action(
	'init',
	function () {
		$mode = isset( $_GET['carsua_stub'] ) ? sanitize_key( $_GET['carsua_stub'] ) : '';
		if ( in_array( $mode, array( 'up', 'down' ), true ) ) {
			update_option( 'carsua_stub_down', 'down' === $mode );
			delete_transient( 'carsua_region_stats' );
		}
	}
);

add_filter(
	'pre_http_request',
	function ( $pre, $args, $url ) {
		if ( 'carsua.app' !== wp_parse_url( $url, PHP_URL_HOST ) ) {
			return $pre;
		}
		if ( get_option( 'carsua_stub_down' ) || ! str_ends_with( $url, '/api/stats/region-brands' ) ) {
			return new WP_Error( 'carsua_stub', 'carsua.app is stubbed as unreachable' );
		}

		$region = fn ( $name, $fleet, $brands ) => array(
			'region' => $name,
			'fleet'  => $fleet,
			'brands' => array_map( fn ( $brand, $n ) => compact( 'brand', 'n' ), array_keys( $brands ), $brands ),
		);

		return array(
			'response' => array( 'code' => 200 ),
			'body'     => wp_json_encode(
				array(
					'regions' => array(
						$region( 'Київ', 900000, array( 'TOYOTA' => 99000, 'VOLKSWAGEN' => 81000, 'RENAULT' => 63000 ) ),
						$region( 'Львівська область', 500000, array( 'VOLKSWAGEN' => 75000, 'ВАЗ' => 60000, 'OPEL' => 45000, 'RENAULT' => 35000, 'SKODA' => 30000 ) ),
					),
				)
			),
		);
	},
	10,
	3
);
