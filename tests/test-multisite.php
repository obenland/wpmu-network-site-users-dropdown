<?php
/**
 * Tests for the plugin on a network.
 *
 * @package WPMU Network Site Users Dropdown
 */

declare( strict_types = 1 );

/**
 * Tests the form for adding an existing user to a site.
 */
class Test_Multisite extends WP_UnitTestCase {

	/**
	 * ID of the site that is being edited.
	 *
	 * @var int
	 */
	private $site_id;

	/**
	 * Opens the users screen of a site as a super admin, who is the site's only user.
	 */
	public function set_up(): void {
		parent::set_up();

		$super_admin = self::factory()->user->create( array( 'user_login' => 'boss' ) );
		grant_super_admin( $super_admin );
		wp_set_current_user( $super_admin );

		$this->site_id = self::factory()->blog->create( array( 'user_id' => $super_admin ) );

		set_current_screen( 'site-users-network' );
		$GLOBALS['id'] = $this->site_id; // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited -- Core's screen sets it as well.
	}

	/**
	 * Resets the edited site and the screen, which outlive a test.
	 */
	public function tear_down(): void {
		unset( $GLOBALS['id'], $GLOBALS['pagenow'] );

		parent::tear_down();
	}

	/**
	 * The plugin can be activated for the network.
	 */
	public function test_can_be_network_activated(): void {
		$plugin = 'wpmu-network-site-users-dropdown/wpmu-network-site-users-dropdown.php';

		$this->assertNull( activate_plugin( $plugin, '', true ) );
		$this->assertTrue( is_plugin_active_for_network( $plugin ) );
	}

	/**
	 * The dropdown lists everyone who isn't on the site by display name, and submits their username.
	 */
	public function test_offers_users_who_are_not_on_the_site(): void {
		$member = self::factory()->user->create( array( 'user_login' => 'member' ) );
		add_user_to_blog( $this->site_id, $member, 'author' );
		self::factory()->user->create(
			array(
				'user_login'   => 'zoe',
				'display_name' => 'Aunt "Zoe" & Co',
			)
		);
		self::factory()->user->create(
			array(
				'user_login'   => 'bob',
				'display_name' => 'Uncle Bob',
			)
		);

		$this->assertSame(
			array(
				'admin' => 'admin',
				'bob'   => 'Uncle Bob',
				'zoe'   => 'Aunt "Zoe" & Co',
			),
			$this->get_options( 'newuser' )
		);
	}

	/**
	 * The default role of the edited site is preselected, even if the main site doesn't have it.
	 */
	public function test_preselects_default_role_of_the_edited_site(): void {
		switch_to_blog( $this->site_id );
		add_role( 'reviewer', 'Reviewer' );
		update_option( 'default_role', 'reviewer' );
		restore_current_blog();

		$this->assertSame( array( 'reviewer' => 'Reviewer' ), $this->get_options( 'new_role', '[@selected]' ) );
	}

	/**
	 * Network admins who may not promote users can't add them either.
	 */
	public function test_hides_form_from_users_who_may_not_promote(): void {
		wp_set_current_user( self::factory()->user->create( array( 'user_login' => 'helper' ) ) );

		$this->assertSame( '', $this->get_form() );
	}

	/**
	 * Core's text field only makes way in the network admin, and only on small networks.
	 *
	 * @dataProvider data_screens
	 *
	 * @param string $screen     Screen ID.
	 * @param int    $user_count Number of users on the network.
	 * @param bool   $expected   Whether core shows its own field.
	 */
	public function test_replaces_core_field_on_small_networks( string $screen, int $user_count, bool $expected ): void {
		set_current_screen( $screen );
		update_network_option( null, 'user_count', $user_count );

		wpmunsud_instantiate();

		$this->assertSame( $expected, apply_filters( 'show_network_site_users_add_existing_form', true ) );
		$this->assertSame( ! $expected, has_action( 'network_site_users_after_list_table' ) );
	}

	/**
	 * Screens and network sizes.
	 *
	 * @return array[]
	 */
	public function data_screens(): array {
		return array(
			'100 users'  => array( 'site-users-network', 100, false ),
			'101 users'  => array( 'site-users-network', 101, true ),
			'site admin' => array( 'users', 1, true ),
		);
	}

	/**
	 * The Plugins screen links to the donation page in the plugin's row only, however large the network.
	 */
	public function test_adds_donate_link_to_own_row(): void {
		update_network_option( null, 'user_count', 101 );
		$GLOBALS['pagenow'] = 'plugins.php'; // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited -- Core sets it as well.
		set_current_screen( 'plugins' );

		do_action( 'plugins_loaded' );

		$this->assertSame(
			array( 'Version 5', '<a href="https://www.paypal.com/cgi-bin/webscr?cmd=_s-xclick&hosted_button_id=HEXL3UM8D7R6N" target="_blank" title="Donate">Donate</a>' ),
			apply_filters( 'plugin_row_meta', array( 'Version 5' ), 'wpmu-network-site-users-dropdown/wpmu-network-site-users-dropdown.php' )
		);
		$this->assertSame( array( 'Version 5' ), apply_filters( 'plugin_row_meta', array( 'Version 5' ), 'akismet/akismet.php' ) );
	}

	/**
	 * Prints the form, like core does below the list of users.
	 *
	 * @return string HTML.
	 */
	private function get_form(): string {
		wpmunsud_instantiate();

		return trim( get_echo( 'do_action', array( 'network_site_users_after_list_table' ) ) );
	}

	/**
	 * Reads the options of a dropdown in the form.
	 *
	 * @param string $name      Name of the dropdown.
	 * @param string $condition Optional. XPath condition that options have to meet.
	 * @return string[] Labels by value.
	 */
	private function get_options( string $name, string $condition = '' ): array {
		$document = new \DOMDocument();
		$document->loadHTML( $this->get_form() );

		$options = array();
		foreach ( ( new \DOMXPath( $document ) )->query( "//select[@name='{$name}']//option{$condition}" ) as $option ) {
			$options[ $option->getAttribute( 'value' ) ] = $option->nodeValue; // phpcs:ignore WordPress.NamingConventions.ValidVariableName.UsedPropertyNotSnakeCase -- DOM property.
		}

		return $options;
	}
}
