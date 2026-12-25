<?php
/**
 * Plugin Name: WPMU Network Site Users Dropdown
 * Plugin URI:  http://www.obenlands.de/en/portfolio/wpmu-network-site-users-dropdown/?utm_source=wordpress&utm_medium=plugin&utm_campaign=wpmu-network-site-users-dropdown
 * Description: Replaces the input field for adding existing users to a site with a more comfortable dropdown menu.
 * Version:     4
 * Author:      Konstantin Obenland
 * Author URI:  http://www.obenlands.de/en/?utm_source=wordpress&utm_medium=plugin&utm_campaign=wpmu-network-site-users-dropdown
 * Text Domain: wpmu-network-site-users-dropdown
 * Domain Path: /lang
 * License:     GPLv2
 *
 * @package WPMU Network Site Users Dropdown
 */

register_activation_hook( __FILE__, array(
	'Obenland_WPMU_Network_Site_Users_Dropdown',
	'activation',
) );

/**
 * Class Obenland_WPMU_Network_Site_Users_Dropdown
 */
class Obenland_WPMU_Network_Site_Users_Dropdown {

	/**
	 * Constructor.
	 *
	 * Adds all necessary filters.
	 *
	 * @author Konstantin Obenland
	 * @since  1.0
	 * @access public
	 */
	public function __construct() {
		add_action( 'network_site_users_after_list_table', array( $this, 'network_site_users_after_list_table' ) );
		add_action( 'show_network_site_users_add_existing_form', '__return_false' );
		add_filter( 'plugin_row_meta', array( $this, 'plugin_row_meta' ), 10, 2 );
	}


	/**
	 * Checks whether we are on a multisite install and bails if not. The
	 * plugin will stay deactivated.
	 *
	 * @author Konstantin Obenland
	 * @since  1.1 - 03.04.2011
	 * @access public
	 * @static
	 */
	public static function activation() {
		load_plugin_textdomain( 'wpmu-network-site-users-dropdown', false, 'wpmu-network-site-users-dropdown/lang' );

		if ( ! is_multisite() ) {
			wp_die( esc_html__( 'This plugin requires multisite to be enabled!', 'wpmu-network-site-users-dropdown' ), '', array(
				'back_link' => true,
			) );
		}
	}


	/**
	 * Displays the dropdown form
	 *
	 * @author Konstantin Obenland
	 * @since  1.0
	 * @access public
	 *
	 * @global $id
	 */
	public function network_site_users_after_list_table() {
		global $id;

		// Exclude users, who are already associated with the current site.
		$exclude = get_users( array(
			'blog_id' => $id,
			'fields'  => '',
		) );

		// Get all other users.
		$users = get_users( array(
			'blog_id' => '',
			'orderby' => 'user_nicename',
			'exclude' => $exclude,
			'fields'  => array(
				'user_login',
				'display_name',
			),
		) );

		if ( current_user_can( 'promote_users' ) && ! empty( $users ) ) :
		?>
		<h3 id="add-existing-user"><?php esc_html_e( 'Add Existing User' ); ?></h3>
		<form action="site-users.php?action=adduser" id="adduser" method="post">
			<?php wp_nonce_field( 'edit-site' ); ?>
			<input type="hidden" name="id" value="<?php echo esc_attr( $id ); ?>" />
			<table class="form-table">
				<tr>
					<th scope="row"><label for="newuser"><?php esc_html_e( 'Username' ); ?></label></th>
					<td>
						<select name="newuser" id="newuser">
							<?php
							foreach ( $users as $user ) :
								echo '<option value="' . esc_attr( $user->user_login ) . '">' . esc_html( $user->display_name ) . '</option>';
							endforeach;
							?>
						</select>
					</td>
				</tr>
				<tr>
					<th scope="row"><label for="new_role_0"><?php esc_html_e( 'Role' ); ?></label></th>
					<td>
						<select name="new_role" id="new_role_0">
							<?php
							switch_to_blog( $id );
							wp_dropdown_roles( get_option( 'default_role' ) );
							restore_current_blog();
							?>
						</select>
					</td>
				</tr>
			</table>
			<?php wp_nonce_field( 'add-user', '_wpnonce_add-user' ); ?>
			<?php submit_button( esc_attr__( 'Add User' ), 'primary', 'add-user' ); ?>
		</form>
		<?php
		endif;
	}


	/**
	 * Adds a Donate link to the plugin's row on the Plugins screen.
	 *
	 * @author Konstantin Obenland
	 * @since  1.0
	 * @access public
	 *
	 * @param  string[] $plugin_meta Links and other details in the row.
	 * @param  string   $plugin_file Path of the row's plugin, relative to the plugins directory.
	 *
	 * @return string[]
	 */
	public function plugin_row_meta( $plugin_meta, $plugin_file ) {
		if ( plugin_basename( __FILE__ ) === $plugin_file ) {
			$plugin_meta[] = sprintf(
				'<a href="https://www.paypal.com/cgi-bin/webscr?cmd=_s-xclick&hosted_button_id=HEXL3UM8D7R6N" target="_blank" title="%1$s">%1$s</a>',
				esc_attr__( 'Donate', 'wpmu-network-site-users-dropdown' )
			);
		}

		return $plugin_meta;
	}

} // End Class Obenland_WPMU_Network_Site_Users_Dropdown.


/**
 * Instantiates the class based on certain conditions.
 *
 * @author Konstantin Obenland
 * @since  1.3 - 03.05.2011
 * @global $pagenow
 */
function wpmunsud_instantiate() {
	global $pagenow;

	// The Plugins screen, which searches via Ajax, shows the donate link, no matter how many users there are.
	if ( in_array( $pagenow, array( 'plugins.php', 'admin-ajax.php' ), true ) || ( is_network_admin() && get_user_count() <= 100 ) ) {
		new Obenland_WPMU_Network_Site_Users_Dropdown();
	}
}
add_action( 'plugins_loaded', 'wpmunsud_instantiate' );
