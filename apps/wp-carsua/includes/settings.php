<?php
/**
 * Settings → Carsua (Settings API; options.php checks the nonce and manage_options).
 *
 * @package Carsua
 */

namespace Carsua;

const SETTINGS_PAGE = 'carsua';

/**
 * Adds the page under Settings.
 */
function add_settings_page(): void {
	add_options_page(
		__( 'Carsua vehicle check', 'carsua' ),
		'Carsua',
		'manage_options',
		SETTINGS_PAGE,
		__NAMESPACE__ . '\\render_settings_page'
	);
}

/**
 * Registers the option, its sanitizer and the fields.
 */
function register_settings(): void {
	register_setting(
		SETTINGS_PAGE,
		OPTION,
		array(
			'type'              => 'array',
			'sanitize_callback' => __NAMESPACE__ . '\\sanitize_settings',
			'default'           => default_settings(),
		)
	);

	add_settings_section( 'carsua_main', '', '__return_null', SETTINGS_PAGE );

	add_settings_field(
		'carsua_language',
		__( 'Result language', 'carsua' ),
		__NAMESPACE__ . '\\render_language_field',
		SETTINGS_PAGE,
		'carsua_main',
		array( 'label_for' => 'carsua-language' )
	);
	add_settings_field(
		'carsua_theme',
		__( 'Colors', 'carsua' ),
		__NAMESPACE__ . '\\render_theme_field',
		SETTINGS_PAGE,
		'carsua_main',
		array( 'label_for' => 'carsua-theme' )
	);
	add_settings_field(
		'carsua_blocks',
		__( 'Enabled blocks', 'carsua' ),
		__NAMESPACE__ . '\\render_blocks_field',
		SETTINGS_PAGE,
		'carsua_main'
	);
}

/**
 * Prints one select of the settings form.
 *
 * @param string                $key     Setting key.
 * @param array<string, string> $choices Value to label.
 */
function render_select( string $key, array $choices ): void {
	$current = plugin_settings()[ $key ] ?? '';

	printf( '<select id="%s" name="%s">', esc_attr( 'carsua-' . $key ), esc_attr( OPTION . '[' . $key . ']' ) );
	foreach ( $choices as $value => $label ) {
		printf(
			'<option value="%s"%s>%s</option>',
			esc_attr( $value ),
			selected( $current, $value, false ),
			esc_html( $label )
		);
	}
	echo '</select>';
}

/**
 * The language of the carsua.app page the form opens.
 */
function render_language_field(): void {
	render_select(
		'language',
		array(
			'auto' => __( 'Same as the site language', 'carsua' ),
			'ua'   => 'Українська',
			'ru'   => 'Русский',
			'en'   => 'English',
		)
	);
	printf(
		'<p class="description">%s</p>',
		esc_html__( 'The language of the result page on carsua.app. The block itself follows the site language.', 'carsua' )
	);
}

/**
 * The colours of the block.
 */
function render_theme_field(): void {
	render_select(
		'theme',
		array(
			'auto'  => __( 'Match the site', 'carsua' ),
			'light' => __( 'Light', 'carsua' ),
			'dark'  => __( 'Dark', 'carsua' ),
		)
	);
}

/**
 * One checkbox per block.
 */
function render_blocks_field(): void {
	$labels = array(
		'check'        => __( 'Vehicle check (block and shortcode [carsua_check])', 'carsua' ),
		'region-stats' => __( 'Brands by region (block)', 'carsua' ),
	);

	echo '<fieldset>';
	printf( '<legend class="screen-reader-text">%s</legend>', esc_html__( 'Enabled blocks', 'carsua' ) );
	foreach ( BLOCKS as $block ) {
		printf(
			'<label><input type="checkbox" name="%s" value="%s"%s> %s</label><br>',
			esc_attr( OPTION . '[blocks][]' ),
			esc_attr( $block ),
			checked( is_block_enabled( $block ), true, false ),
			esc_html( $labels[ $block ] )
		);
	}
	echo '</fieldset>';
}

/**
 * The settings page.
 */
function render_settings_page(): void {
	if ( ! current_user_can( 'manage_options' ) ) {
		return;
	}
	?>
	<div class="wrap">
		<h1><?php echo esc_html( get_admin_page_title() ); ?></h1>
		<form action="options.php" method="post">
			<?php
			settings_fields( SETTINGS_PAGE );
			do_settings_sections( SETTINGS_PAGE );
			submit_button();
			?>
		</form>
	</div>
	<?php
}
