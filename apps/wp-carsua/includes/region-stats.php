<?php
/**
 * The data behind carsua/region-stats: carsua.app's public aggregate, fetched by the server and cached.
 *
 * Nothing here may break the partner's page: every failure ends as null.
 *
 * @package Carsua
 */

namespace Carsua;

const REGION_STATS_URL = APP_URL . '/api/stats/region-brands';

const REGION_STATS_TTL         = 86400;
const REGION_STATS_FAILURE_TTL = 300;
const REGION_STATS_TIMEOUT     = 3;
const REGION_STATS_MAX_BYTES   = 262144;

/**
 * Checks the response shape and keeps only the fields the block prints.
 *
 * Mirrors regionBrandStatsResponseSchema in carsua's packages/shared. An empty
 * list is a failure too, so it is not kept for a day.
 *
 * @param mixed $data Decoded JSON.
 * @return list<array{region: string, fleet: int, brands: list<array{brand: string, n: int}>}>|null
 */
function parse_region_stats( $data ): ?array {
	if ( ! is_array( $data ) || ! is_array( $data['regions'] ?? null ) || array() === $data['regions'] ) {
		return null;
	}

	$regions = array();
	foreach ( $data['regions'] as $row ) {
		if ( ! is_array( $row ) || ! is_string( $row['region'] ?? null ) || ! is_count( $row['fleet'] ?? null ) || ! is_array( $row['brands'] ?? null ) ) {
			return null;
		}

		$brands = array();
		foreach ( $row['brands'] as $brand ) {
			if ( ! is_array( $brand ) || ! is_string( $brand['brand'] ?? null ) || ! is_count( $brand['n'] ?? null ) ) {
				return null;
			}
			$brands[] = array(
				'brand' => $brand['brand'],
				'n'     => $brand['n'],
			);
		}

		$regions[] = array(
			'region' => $row['region'],
			'fleet'  => $row['fleet'],
			'brands' => $brands,
		);
	}

	return $regions;
}

/**
 * A non-negative integer.
 *
 * @param mixed $value Untrusted value.
 * @phpstan-assert-if-true int $value
 */
function is_count( $value ): bool {
	return is_int( $value ) && $value >= 0;
}

/**
 * The statistics from the cache or carsua.app; null while carsua is unreachable.
 *
 * A failure is cached as an empty array for a few minutes, so a dead carsua
 * does not slow down every page view.
 *
 * @return list<array{region: string, fleet: int, brands: list<array{brand: string, n: int}>}>|null
 */
function region_stats(): ?array {
	$cached = get_transient( REGION_STATS_TRANSIENT );
	if ( is_array( $cached ) ) {
		// Checked again: an older version of the plugin may have written it.
		return parse_region_stats( array( 'regions' => $cached ) );
	}

	$response = wp_remote_get(
		REGION_STATS_URL,
		array(
			'timeout'             => REGION_STATS_TIMEOUT,
			'limit_response_size' => REGION_STATS_MAX_BYTES,
			'headers'             => array( 'Accept' => 'application/json' ),
		)
	);

	$stats = null;
	if ( ! is_wp_error( $response ) && 200 === wp_remote_retrieve_response_code( $response ) ) {
		$stats = parse_region_stats( json_decode( wp_remote_retrieve_body( $response ), true ) );
	}

	set_transient( REGION_STATS_TRANSIENT, $stats ?? array(), null === $stats ? REGION_STATS_FAILURE_TTL : REGION_STATS_TTL );

	return $stats;
}
