<?php
/**
 * Front-end markup of carsua/region-stats.
 *
 * @package Carsua
 */

namespace Carsua;

/**
 * The share of a region's passenger cars, such as `12.3%`.
 *
 * @param int $n     Cars of one brand.
 * @param int $fleet All passenger cars of the region.
 */
function share_label( int $n, int $fleet ): string {
	return $fleet > 0 ? number_format_i18n( 100 * $n / $fleet, 1 ) . '%' : '-';
}

/**
 * Caption, column names and rows of the table; null when there is nothing to show.
 *
 * @param list<array{region: string, fleet: int, brands: list<array{brand: string, n: int}>}> $stats  From region_stats().
 * @param string                                                                              $region API region name, or '' for all regions.
 * @return array{caption: string, columns: list<string>, rows: list<list<string>>}|null
 */
function region_table( array $stats, string $region ): ?array {
	$labels = region_labels();
	$rows   = array();

	if ( '' === $region ) {
		usort( $stats, fn ( array $a, array $b ) => $b['fleet'] <=> $a['fleet'] );
		foreach ( $stats as $row ) {
			$top = $row['brands'][0] ?? null;
			if ( null !== $top ) {
				$rows[] = array( $labels[ $row['region'] ] ?? $row['region'], $top['brand'], share_label( $top['n'], $row['fleet'] ) );
			}
		}

		return array() === $rows ? null : array(
			'caption' => __( 'The most common passenger car brand in each region', 'carsua' ),
			'columns' => array( __( 'Region', 'carsua' ), __( 'Brand', 'carsua' ), __( 'Share', 'carsua' ) ),
			'rows'    => $rows,
		);
	}

	foreach ( $stats as $row ) {
		if ( $row['region'] !== $region ) {
			continue;
		}
		foreach ( $row['brands'] as $brand ) {
			$rows[] = array( $brand['brand'], number_format_i18n( $brand['n'] ), share_label( $brand['n'], $row['fleet'] ) );
		}
	}

	return array() === $rows ? null : array(
		/* translators: %s: region name. */
		'caption' => sprintf( __( 'The most common passenger car brands: %s', 'carsua' ), $labels[ $region ] ?? $region ),
		'columns' => array( __( 'Brand', 'carsua' ), __( 'Cars', 'carsua' ), __( 'Share', 'carsua' ) ),
		'rows'    => $rows,
	);
}

/**
 * The region table. Returns escaped HTML, or nothing when the block is switched off.
 *
 * @param string $region             API region name, or '' for all regions.
 * @param string $wrapper_attributes Escaped attributes from get_block_wrapper_attributes().
 */
function render_region_stats( string $region, string $wrapper_attributes ): string {
	if ( ! is_block_enabled( 'region-stats' ) ) {
		return '';
	}

	$stats = region_stats();
	$table = null === $stats ? null : region_table( $stats, $region );

	ob_start();
	?>
<div <?php echo $wrapper_attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by core. ?>>
	<?php if ( null === $table ) : ?>
	<p class="carsua-region-stats__empty"><?php esc_html_e( 'Statistics are not available right now.', 'carsua' ); ?></p>
	<?php else : ?>
	<div class="carsua-region-stats__scroll">
		<table class="carsua-region-stats__table">
			<caption><?php echo esc_html( $table['caption'] ); ?></caption>
			<thead>
				<tr>
					<?php foreach ( $table['columns'] as $column ) : ?>
					<th scope="col"><?php echo esc_html( $column ); ?></th>
					<?php endforeach; ?>
				</tr>
			</thead>
			<tbody>
				<?php foreach ( $table['rows'] as $cells ) : ?>
				<tr>
					<th scope="row"><?php echo esc_html( $cells[0] ); ?></th>
					<td><?php echo esc_html( $cells[1] ); ?></td>
					<td><?php echo esc_html( $cells[2] ); ?></td>
				</tr>
				<?php endforeach; ?>
			</tbody>
		</table>
	</div>
	<p class="carsua-region-stats__source">
		<a href="<?php echo esc_url( APP_URL . '/stats?' . http_build_query( link_params(), '', '&' ) ); ?>" target="_blank" rel="noopener"><?php esc_html_e( 'Registry statistics on carsua.app (opens in a new tab)', 'carsua' ); ?></a>
	</p>
	<?php endif; ?>
</div>
	<?php
	return trim( (string) ob_get_clean() );
}
