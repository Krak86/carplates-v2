<?php
/**
 * Plugin Name: carsua demo - Site admin link
 * Description: Admin bar link from the demo site back to carsua.app/admin. Only for wp.carsua.app: never part of the partner plugin.
 *
 * Loaded through WPMU_PLUGIN_DIR (infra/docker-compose.prod.yml), outside the wp_files volume.
 */

defined( 'ABSPATH' ) || exit;

add_action(
	'admin_bar_menu',
	static function ( WP_Admin_Bar $bar ): void {
		if ( ! current_user_can( 'manage_options' ) ) {
			return;
		}
		$bar->add_node(
			array(
				'id'    => 'carsua-site-admin',
				'title' => 'Site admin ↗',
				'href'  => 'https://carsua.app/admin',
			)
		);
	},
	90
);
