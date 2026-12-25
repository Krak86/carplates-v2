<?php
/**
 * Plugin Name:       Carsua vehicle check
 * Plugin URI:        https://carsua.app
 * Description:       Lets visitors check a Ukrainian vehicle by plate number or VIN on carsua.app (a block and a shortcode) and shows car brands by region.
 * Version:           0.1.0
 * Requires at least: 6.9
 * Requires PHP:      8.1
 * Author:            carsua.app
 * Author URI:        https://carsua.app
 * License:           GPL-2.0-or-later
 * License URI:       https://www.gnu.org/licenses/gpl-2.0.html
 * Text Domain:       carsua
 * Domain Path:       /languages
 *
 * @package Carsua
 */

namespace Carsua;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

require_once __DIR__ . '/includes/options.php';
require_once __DIR__ . '/includes/url.php';
require_once __DIR__ . '/includes/render.php';
require_once __DIR__ . '/includes/regions.php';
require_once __DIR__ . '/includes/region-stats.php';
require_once __DIR__ . '/includes/render-region-stats.php';
require_once __DIR__ . '/includes/block.php';
require_once __DIR__ . '/includes/shortcode.php';
require_once __DIR__ . '/includes/settings.php';

add_action( 'init', __NAMESPACE__ . '\\register_blocks' );
add_action( 'init', __NAMESPACE__ . '\\register_shortcodes' );
add_action( 'admin_menu', __NAMESPACE__ . '\\add_settings_page' );
add_action( 'admin_init', __NAMESPACE__ . '\\register_settings' );
