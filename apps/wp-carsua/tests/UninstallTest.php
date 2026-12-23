<?php
/**
 * Removing the plugin.
 *
 * @package Carsua
 */

namespace Carsua\Tests;

use Brain\Monkey\Functions;
use PHPUnit\Framework\Attributes\PreserveGlobalState;
use PHPUnit\Framework\Attributes\RunInSeparateProcess;

final class UninstallTest extends TestCase {

	// A separate process: uninstall.php needs a constant that must not leak into other tests.
	#[RunInSeparateProcess]
	#[PreserveGlobalState( false )]
	public function test_uninstall_deletes_only_our_data(): void {
		define( 'WP_UNINSTALL_PLUGIN', 'carsua/carsua.php' );
		Functions\when( 'is_multisite' )->justReturn( false );
		Functions\expect( 'delete_option' )->once()->with( 'carsua_settings' );
		Functions\expect( 'delete_transient' )->once()->with( 'carsua_region_stats' );

		require dirname( __DIR__ ) . '/uninstall.php';
	}
}
