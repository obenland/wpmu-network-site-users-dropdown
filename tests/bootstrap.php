<?php
/**
 * PHPUnit bootstrap file for setting up WordPress testing.
 *
 * @package WPMU Network Site Users Dropdown
 */

declare( strict_types = 1 );

require_once dirname( __DIR__ ) . '/vendor/autoload.php';

$_tests_dir = getenv( 'WP_TESTS_DIR' );

if ( ! $_tests_dir ) {
	fwrite( STDERR, "Set WP_TESTS_DIR to the WordPress test suite, or run the tests with `npm run test:php`.\n" ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_fwrite -- CLI helper, WP_Filesystem isn't bootstrapped.
	exit( 1 );
}

// Give access to tests_add_filter() function.
require_once $_tests_dir . '/includes/functions.php';

tests_add_filter(
	'muplugins_loaded',
	static function (): void {
		require dirname( __DIR__ ) . '/wpmu-network-site-users-dropdown.php';
	}
);

$_coverage_file = getenv( 'BOOTSTRAP_COVERAGE' );

// PHPUnit only counts lines that run during a test, so count those that run while WordPress loads here.
if ( $_coverage_file ) {
	$_filter = new \SebastianBergmann\CodeCoverage\Filter();
	$_filter->includeFile( dirname( __DIR__ ) . '/wpmu-network-site-users-dropdown.php' );

	$_coverage = new \SebastianBergmann\CodeCoverage\CodeCoverage(
		( new \SebastianBergmann\CodeCoverage\Driver\Selector() )->forLineCoverage( $_filter ),
		$_filter
	);
	$_coverage->start( 'bootstrap' );
}

// Start up the WP testing environment.
require $_tests_dir . '/includes/bootstrap.php';

if ( $_coverage_file ) {
	$_coverage->stop();
	( new \SebastianBergmann\CodeCoverage\Report\PHP() )->process( $_coverage, $_coverage_file );
}
