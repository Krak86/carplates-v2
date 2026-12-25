<?php
/**
 * The shared renderer.
 *
 * @package Carsua
 */

namespace Carsua\Tests;

use function Carsua\render_check;

final class RenderTest extends TestCase {

	public function test_shortcode_output_has_its_own_wrapper_and_theme(): void {
		$this->stored = array(
			'language' => 'en',
			'theme'    => 'dark',
			'blocks'   => array( 'check' ),
		);

		$html = render_check();

		$this->assertStringStartsWith( '<div class="wp-block-carsua-check carsua-theme-dark">', $html );
		$this->assertStringContainsString( 'data-base="https://carsua.app" data-lang="en" data-ref="wp-dealer.example" hidden', $html );
		$this->assertStringContainsString( 'maxlength="32"', $html );
		$this->assertStringContainsString( 'for="carsua-query-1"', $html );
		$this->assertStringContainsString( 'target="_blank" rel="noopener"', $html );
	}

	public function test_block_output_uses_the_attributes_from_core(): void {
		$html = render_check( 'class="wp-block-carsua-check alignwide"' );

		$this->assertStringStartsWith( '<div class="wp-block-carsua-check alignwide">', $html );
	}

	public function test_a_hostile_host_is_escaped(): void {
		$this->home = 'https://a"onmouseover="x.example';

		$this->assertStringNotContainsString( '"onmouseover="', render_check() );
	}

	public function test_a_disabled_block_renders_nothing(): void {
		$this->stored = array( 'blocks' => array() );

		$this->assertSame( '', render_check() );
		$this->assertSame( '', render_check( 'class="x"' ) );
	}
}
