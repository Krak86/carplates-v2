<?php
/**
 * Links to carsua.app.
 *
 * @package Carsua
 */

namespace Carsua\Tests;

use PHPUnit\Framework\Attributes\DataProvider;

use function Carsua\app_link;
use function Carsua\lang_code;
use function Carsua\link_params;
use function Carsua\site_ref;

final class UrlTest extends TestCase {

	/**
	 * @return array<string, array{string, string, string}>
	 */
	public static function languages(): array {
		return array(
			'Ukrainian is ua for carsua' => array( 'auto', 'uk', 'ua' ),
			'Russian'                    => array( 'auto', 'ru_RU', 'ru' ),
			'English'                    => array( 'auto', 'en_GB', 'en' ),
			'any other locale'           => array( 'auto', 'de_DE', 'en' ),
			'the setting wins'           => array( 'ru', 'uk', 'ru' ),
		);
	}

	#[DataProvider( 'languages' )]
	public function test_lang_code( string $setting, string $locale, string $expected ): void {
		$this->assertSame( $expected, lang_code( $setting, $locale ) );
	}

	public function test_ref_names_the_partner_host(): void {
		$this->assertSame( 'wp-dealer.example', site_ref( 'https://Dealer.example:8443/blog' ) );
		$this->assertSame( 'wp', site_ref( 'not a url' ) );
	}

	public function test_link_carries_language_and_ref(): void {
		$this->locale = 'uk';

		$this->assertSame( 'https://carsua.app/?lang=ua&ref=wp-dealer.example', app_link( link_params() ) );
	}
}
