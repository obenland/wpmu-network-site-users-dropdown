<?php
/**
 * Tests for WordPress installs that aren't a network.
 *
 * @package WPMU Network Site Users Dropdown
 */

declare( strict_types = 1 );

/**
 * Tests that the plugin refuses to run without a network.
 */
class Test_Single_Site extends WP_UnitTestCase {

	/**
	 * Activation stops with an explanation, before WordPress marks the plugin as active.
	 */
	public function test_activation_stops_with_explanation(): void {
		$this->expectException( \WPDieException::class );
		$this->expectExceptionMessage( 'This plugin requires multisite to be enabled!' );

		$plugin = 'wpmu-network-site-users-dropdown/wpmu-network-site-users-dropdown.php';
		do_action( "activate_{$plugin}" );
	}
}
