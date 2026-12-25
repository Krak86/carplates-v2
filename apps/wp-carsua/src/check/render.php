<?php
/**
 * Front-end output of carsua/check.
 *
 * @package Carsua
 */

// phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- render_check() returns escaped HTML.
echo Carsua\render_check( get_block_wrapper_attributes( array( 'class' => Carsua\theme_class() ) ) );
