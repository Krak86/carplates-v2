<?php
/**
 * Shared stubs.
 *
 * @package Carsua
 */

namespace Carsua\Tests;

use Brain\Monkey;
use Brain\Monkey\Functions;
use Mockery\Adapter\Phpunit\MockeryPHPUnitIntegration;

abstract class TestCase extends \PHPUnit\Framework\TestCase {

	use MockeryPHPUnitIntegration;

	/** @var mixed The stored option; null means never saved. */
	protected $stored = null;

	protected string $locale = 'en_US';

	protected string $home = 'https://Dealer.example/blog';

	protected function setUp(): void {
		parent::setUp();
		Monkey\setUp();
		Monkey\Functions\stubEscapeFunctions();
		Monkey\Functions\stubTranslationFunctions();
		Functions\when( 'sanitize_key' )->alias(
			fn ( string $key ) => preg_replace( '/[^a-z0-9_\-]/', '', strtolower( $key ) )
		);
		Functions\when( 'get_option' )->alias(
			fn ( string $name, $fallback = false ) => $this->stored ?? $fallback
		);
		Functions\when( 'determine_locale' )->alias( fn () => $this->locale );
		Functions\when( 'home_url' )->alias( fn () => $this->home );
		Functions\when( 'wp_parse_url' )->alias( 'parse_url' );
		Functions\when( 'wp_unique_id' )->alias( fn ( string $prefix = '' ) => $prefix . '1' );
	}

	protected function tearDown(): void {
		Monkey\tearDown();
		parent::tearDown();
	}
}
