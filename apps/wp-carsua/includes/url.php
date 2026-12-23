<?php
/**
 * Everything about links to carsua.app.
 *
 * No plate or VIN logic here: carsua.app normalizes the query on arrival.
 *
 * @package Carsua
 */

namespace Carsua;

const APP_URL          = 'https://carsua.app';
const MAX_QUERY_LENGTH = 32;

/**
 * The carsua.app `?lang=` code. carsua says `ua` where WordPress says `uk`.
 *
 * @param string $setting One of LANGUAGES.
 * @param string $locale  WordPress locale, such as `uk` or `ru_RU`.
 */
function lang_code( string $setting, string $locale ): string {
	if ( 'auto' !== $setting ) {
		return $setting;
	}

	return match ( strtolower( substr( $locale, 0, 2 ) ) ) {
		'uk'    => 'ua',
		'ru'    => 'ru',
		default => 'en',
	};
}

/**
 * The `ref` value that names the partner site.
 *
 * @param string $home The site's home URL.
 */
function site_ref( string $home ): string {
	$host = wp_parse_url( $home, PHP_URL_HOST );

	return is_string( $host ) && '' !== $host ? 'wp-' . strtolower( $host ) : 'wp';
}

/**
 * Query parameters of every link to carsua.app.
 *
 * @return array{lang: string, ref: string}
 */
function link_params(): array {
	return array(
		'lang' => lang_code( plugin_settings()['language'], determine_locale() ),
		'ref'  => site_ref( home_url() ),
	);
}

/**
 * The link shown to visitors without JavaScript.
 *
 * @param array{lang: string, ref: string} $params From link_params().
 */
function app_link( array $params ): string {
	return APP_URL . '/?' . http_build_query( $params, '', '&' );
}
