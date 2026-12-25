<?php
/**
 * Unit tests run without WordPress: Brain Monkey stubs the functions each test needs.
 *
 * @package Carsua
 */

require_once dirname( __DIR__ ) . '/vendor/autoload.php';
require_once dirname( __DIR__ ) . '/includes/options.php';
require_once dirname( __DIR__ ) . '/includes/url.php';
require_once dirname( __DIR__ ) . '/includes/render.php';
require_once dirname( __DIR__ ) . '/includes/regions.php';
require_once dirname( __DIR__ ) . '/includes/region-stats.php';
require_once dirname( __DIR__ ) . '/includes/render-region-stats.php';
require_once __DIR__ . '/TestCase.php';
