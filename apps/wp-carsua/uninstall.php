<?php
/**
 * Removes the plugin's option and cache when the plugin is deleted, and nothing else.
 *
 * @package Carsua
 */

if ( ! defined( 'WP_UNINSTALL_PLUGIN' ) ) {
	exit;
}

require_once __DIR__ . '/includes/options.php';

if ( is_multisite() ) {
	$carsua_site_ids = get_sites(
		array(
			'fields' => 'ids',
			'number' => 0,
		)
	);
	foreach ( $carsua_site_ids as $carsua_site_id ) {
		switch_to_blog( $carsua_site_id );
		delete_option( Carsua\OPTION );
		delete_transient( Carsua\REGION_STATS_TRANSIENT );
		restore_current_blog();
	}
} else {
	delete_option( Carsua\OPTION );
	delete_transient( Carsua\REGION_STATS_TRANSIENT );
}
