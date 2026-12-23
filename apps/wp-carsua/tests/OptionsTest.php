<?php
/**
 * Settings sanitizing.
 *
 * @package Carsua
 */

namespace Carsua\Tests;

use function Carsua\default_settings;
use function Carsua\plugin_settings;
use function Carsua\is_block_enabled;
use function Carsua\sanitize_settings;

final class OptionsTest extends TestCase {

	public function test_a_site_that_never_saved_gets_the_defaults(): void {
		$this->assertSame( default_settings(), plugin_settings() );
		$this->assertTrue( is_block_enabled( 'check' ) );
	}

	public function test_valid_values_are_kept(): void {
		$input = array(
			'language' => 'ua',
			'theme'    => 'dark',
			'blocks'   => array( 'check', 'region-stats' ),
		);

		$this->assertSame( $input, sanitize_settings( $input ) );
	}

	public function test_unknown_values_fall_back(): void {
		$result = sanitize_settings(
			array(
				'language' => 'uk',
				'theme'    => array( 'dark' ),
				'blocks'   => array( 'check', 'evil', 5 ),
				'extra'    => '<script>',
			)
		);

		$this->assertSame(
			array(
				'language' => 'auto',
				'theme'    => 'auto',
				'blocks'   => array( 'check' ),
			),
			$result
		);
	}

	public function test_clearing_every_checkbox_disables_the_block(): void {
		$this->stored = array( 'language' => 'auto' );

		$this->assertFalse( is_block_enabled( 'check' ) );
	}

	public function test_a_value_that_is_not_an_array_gives_the_defaults(): void {
		$this->assertSame( default_settings(), sanitize_settings( 'broken' ) );
	}
}
