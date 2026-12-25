<?php
/**
 * Fetching, caching and printing the region statistics.
 *
 * @package Carsua
 */

namespace Carsua\Tests;

use Brain\Monkey\Functions;
use PHPUnit\Framework\Attributes\DataProvider;

use function Carsua\parse_region_stats;
use function Carsua\region_stats;
use function Carsua\render_region_stats;

final class RegionStatsTest extends TestCase {

	/** @var mixed The transient; false means not cached. */
	private $cache = false;

	/** @var list<int> The lifetimes the transient was saved with. */
	private array $ttls = array();

	private int $requests = 0;

	private int $status = 200;

	private string $body = '';

	protected function setUp(): void {
		parent::setUp();
		$this->body = (string) json_encode( self::response() );
		Functions\when( 'get_transient' )->alias( fn () => $this->cache );
		Functions\when( 'set_transient' )->alias(
			function ( string $key, $value, int $ttl ): bool {
				$this->cache  = $value;
				$this->ttls[] = $ttl;
				return true;
			}
		);
		Functions\when( 'wp_remote_get' )->alias(
			function ( string $url ): array {
				$this->assertSame( 'https://carsua.app/api/stats/region-brands', $url );
				++$this->requests;
				return array();
			}
		);
		Functions\when( 'is_wp_error' )->justReturn( false );
		Functions\when( 'wp_remote_retrieve_response_code' )->alias( fn () => $this->status );
		Functions\when( 'wp_remote_retrieve_body' )->alias( fn () => $this->body );
		Functions\when( 'number_format_i18n' )->alias( fn ( $n, int $decimals = 0 ) => number_format( $n, $decimals ) );
	}

	/**
	 * @return array<string, mixed>
	 */
	private static function response(): array {
		return array(
			'regions' => array(
				array(
					'region' => 'Львівська область',
					'fleet'  => 1000,
					'brands' => array(
						array(
							'brand' => 'VOLKSWAGEN',
							'n'     => 150,
						),
						array(
							'brand' => '<script>x</script>',
							'n'     => 100,
						),
					),
				),
				array(
					'region' => 'Київ',
					'fleet'  => 2000,
					'brands' => array(
						array(
							'brand' => 'TOYOTA',
							'n'     => 500,
						),
					),
				),
			),
		);
	}

	public function test_a_good_answer_is_cached_for_a_day(): void {
		$this->assertNotNull( region_stats() );
		$this->assertNotNull( region_stats() );

		$this->assertSame( 1, $this->requests );
		$this->assertSame( array( 86400 ), $this->ttls );
	}

	public function test_a_failure_is_cached_briefly(): void {
		$this->status = 503;

		$this->assertNull( region_stats() );
		$this->assertNull( region_stats() );

		$this->assertSame( 1, $this->requests );
		$this->assertSame( array( 300 ), $this->ttls );
	}

	public function test_a_network_error_is_a_failure(): void {
		Functions\when( 'is_wp_error' )->justReturn( true );

		$this->assertNull( region_stats() );
		$this->assertSame( array( 300 ), $this->ttls );
	}

	/**
	 * @return array<string, array{mixed}>
	 */
	public static function broken(): array {
		$brand = array(
			'brand' => 'A',
			'n'     => 1,
		);
		$row   = array(
			'region' => 'Київ',
			'fleet'  => 1,
			'brands' => array( $brand ),
		);
		$wrap  = fn ( array $changed ) => array( array( 'regions' => array( array_merge( $row, $changed ) ) ) );

		return array(
			'not JSON'           => array( null ),
			'no regions'         => array( array( 'error' => 'x' ) ),
			'empty rollup'       => array( array( 'regions' => array() ) ),
			'region not text'    => $wrap( array( 'region' => 5 ) ),
			'negative fleet'     => $wrap( array( 'fleet' => -1 ) ),
			'fleet as text'      => $wrap( array( 'fleet' => '1' ) ),
			'brands not a list'  => $wrap( array( 'brands' => 'A' ) ),
			'brand without name' => $wrap( array( 'brands' => array( array( 'n' => 1 ) ) ) ),
		);
	}

	/**
	 * @param mixed $data Decoded JSON.
	 */
	#[DataProvider( 'broken' )]
	public function test_a_wrong_shape_is_refused( $data ): void {
		$this->assertNull( parse_region_stats( $data ) );
	}

	public function test_all_regions_are_listed_by_fleet_with_their_leader(): void {
		$html = render_region_stats( '', 'class="x"' );

		$this->assertStringStartsWith( '<div class="x">', $html );
		$this->assertLessThan( strpos( $html, 'Lviv Oblast' ), strpos( $html, 'Kyiv' ) );
		$this->assertStringContainsString( '<td>TOYOTA</td>', $html );
		$this->assertStringContainsString( '<td>25.0%</td>', $html );
		$this->assertStringNotContainsString( '<script>', $html );
		$this->assertStringContainsString( 'https://carsua.app/stats?lang=en', $html );
	}

	public function test_one_region_lists_its_brands_escaped(): void {
		$html = render_region_stats( 'Львівська область', 'class="x"' );

		$this->assertStringContainsString( 'Lviv Oblast', $html );
		$this->assertStringContainsString( '<td>15.0%</td>', $html );
		$this->assertStringContainsString( '&lt;script&gt;', $html );
		$this->assertStringNotContainsString( '<script>', $html );
		$this->assertStringNotContainsString( 'TOYOTA', $html );
	}

	public function test_an_outage_or_unknown_region_gives_a_quiet_line(): void {
		$this->assertStringContainsString( 'carsua-region-stats__empty', render_region_stats( 'Nowhere', 'class="x"' ) );

		$this->cache = array();
		$html        = render_region_stats( '', 'class="x"' );

		$this->assertStringContainsString( 'carsua-region-stats__empty', $html );
		$this->assertStringNotContainsString( '<table', $html );
	}

	public function test_a_disabled_block_renders_nothing_and_asks_nothing(): void {
		$this->stored = array( 'blocks' => array( 'check' ) );

		$this->assertSame( '', render_region_stats( '', 'class="x"' ) );
		$this->assertSame( 0, $this->requests );
	}
}
