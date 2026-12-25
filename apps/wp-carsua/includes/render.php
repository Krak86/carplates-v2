<?php
/**
 * The one renderer behind the block and the shortcode.
 *
 * @package Carsua
 */

namespace Carsua;

/**
 * The classes of the outer element, without the block's own class.
 */
function theme_class(): string {
	return 'carsua-theme-' . plugin_settings()['theme'];
}

/**
 * The check form. Returns escaped HTML, or nothing when the block is switched off.
 *
 * The form starts hidden: the result page is carsua.app/<query>, which a plain
 * GET form cannot build, so the view script reveals it. Without JavaScript the
 * visitor gets a link instead.
 *
 * @param string $wrapper_attributes Escaped attributes from get_block_wrapper_attributes(); empty for the shortcode.
 */
function render_check( string $wrapper_attributes = '' ): string {
	if ( ! is_block_enabled( 'check' ) ) {
		return '';
	}

	if ( '' === $wrapper_attributes ) {
		$wrapper_attributes = 'class="' . esc_attr( 'wp-block-carsua-check ' . theme_class() ) . '"';
	}

	$params  = link_params();
	$id      = wp_unique_id( 'carsua-query-' );
	$hint_id = $id . '-hint';

	ob_start();
	?>
<div <?php echo $wrapper_attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped above or by core. ?>>
	<form class="carsua-check__form" data-carsua-check data-base="<?php echo esc_url( APP_URL ); ?>" data-lang="<?php echo esc_attr( $params['lang'] ); ?>" data-ref="<?php echo esc_attr( $params['ref'] ); ?>" hidden>
		<label class="carsua-check__label" for="<?php echo esc_attr( $id ); ?>"><?php esc_html_e( 'Check a vehicle by plate number or VIN', 'carsua' ); ?></label>
		<div class="carsua-check__row">
			<input class="carsua-check__input" id="<?php echo esc_attr( $id ); ?>" type="text" name="q" required maxlength="<?php echo esc_attr( (string) MAX_QUERY_LENGTH ); ?>" pattern=".*\S.*" title="<?php esc_attr_e( 'Enter a plate number or VIN', 'carsua' ); ?>" placeholder="AA1234BB" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="search">
			<button class="carsua-check__button wp-element-button" type="submit" aria-describedby="<?php echo esc_attr( $hint_id ); ?>"><?php esc_html_e( 'Check', 'carsua' ); ?></button>
		</div>
		<p class="carsua-check__hint" id="<?php echo esc_attr( $hint_id ); ?>"><?php esc_html_e( 'The result opens on carsua.app in a new tab.', 'carsua' ); ?></p>
	</form>
	<p class="carsua-check__fallback">
		<a href="<?php echo esc_url( app_link( $params ) ); ?>" target="_blank" rel="noopener"><?php esc_html_e( 'Check a vehicle on carsua.app (opens in a new tab)', 'carsua' ); ?></a>
	</p>
</div>
	<?php
	return trim( (string) ob_get_clean() );
}
