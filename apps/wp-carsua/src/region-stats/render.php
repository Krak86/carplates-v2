<?php
/**
 * Front-end output of carsua/region-stats.
 *
 * @package Carsua
 */

/**
 * Set by core when it includes this file.
 *
 * @var array<string, mixed> $attributes
 */
$carsua_region = is_string( $attributes['region'] ?? null ) ? $attributes['region'] : '';

// phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- render_region_stats() returns escaped HTML.
echo Carsua\render_region_stats( $carsua_region, get_block_wrapper_attributes( array( 'class' => Carsua\theme_class() ) ) );
