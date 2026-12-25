<?php
/**
 * Region display names.
 *
 * Keys are the names the carsua API returns; they copy `REGIONS` / `localizeRegion`
 * in carsua's packages/shared. A name missing here is printed as it came.
 *
 * @package Carsua
 */

namespace Carsua;

/**
 * API region name to its name in the site language.
 *
 * @return array<string, string>
 */
function region_labels(): array {
	return array(
		'Київ'                      => __( 'Kyiv', 'carsua' ),
		'Севастополь'               => __( 'Sevastopol', 'carsua' ),
		'АР Крим'                   => __( 'Crimea', 'carsua' ),
		'Вінницька область'         => __( 'Vinnytsia Oblast', 'carsua' ),
		'Волинська область'         => __( 'Volyn Oblast', 'carsua' ),
		'Дніпропетровська область'  => __( 'Dnipropetrovsk Oblast', 'carsua' ),
		'Донецька область'          => __( 'Donetsk Oblast', 'carsua' ),
		'Житомирська область'       => __( 'Zhytomyr Oblast', 'carsua' ),
		'Закарпатська область'      => __( 'Zakarpattia Oblast', 'carsua' ),
		'Запорізька область'        => __( 'Zaporizhzhia Oblast', 'carsua' ),
		'Івано-Франківська область' => __( 'Ivano-Frankivsk Oblast', 'carsua' ),
		'Київська область'          => __( 'Kyiv Oblast', 'carsua' ),
		'Кіровоградська область'    => __( 'Kirovohrad Oblast', 'carsua' ),
		'Луганська область'         => __( 'Luhansk Oblast', 'carsua' ),
		'Львівська область'         => __( 'Lviv Oblast', 'carsua' ),
		'Миколаївська область'      => __( 'Mykolaiv Oblast', 'carsua' ),
		'Одеська область'           => __( 'Odesa Oblast', 'carsua' ),
		'Полтавська область'        => __( 'Poltava Oblast', 'carsua' ),
		'Рівненська область'        => __( 'Rivne Oblast', 'carsua' ),
		'Сумська область'           => __( 'Sumy Oblast', 'carsua' ),
		'Тернопільська область'     => __( 'Ternopil Oblast', 'carsua' ),
		'Харківська область'        => __( 'Kharkiv Oblast', 'carsua' ),
		'Херсонська область'        => __( 'Kherson Oblast', 'carsua' ),
		'Хмельницька область'       => __( 'Khmelnytskyi Oblast', 'carsua' ),
		'Черкаська область'         => __( 'Cherkasy Oblast', 'carsua' ),
		'Чернівецька область'       => __( 'Chernivtsi Oblast', 'carsua' ),
		'Чернігівська область'      => __( 'Chernihiv Oblast', 'carsua' ),
	);
}
