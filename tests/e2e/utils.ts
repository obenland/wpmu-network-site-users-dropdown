import { execFileSync } from 'node:child_process';
import { expect, type Locator, type Page } from '@playwright/test';

export const PLUGIN_NAME = 'WPMU Network Site Users Dropdown';

const PASSWORD = 'Correct-Horse-Battery-Staple-1';

/**
 * Runs a wp-cli command inside the wp-env container, returning its stdout.
 *
 * Each argument is passed through individually (no shell interpolation),
 * so values with spaces or quotes don't need escaping and an unsanitised
 * value can't smuggle additional shell commands.
 *
 * @param args Arguments to append after `wp` in the container.
 */
export function wp( args: string[] ): string {
	return execFileSync(
		'npx',
		[
			'--no-install',
			'wp-env',
			'run',
			'cli',
			`--config=${ process.env.E2E_WP_ENV_CONFIG ?? '.wp-env.json' }`,
			'wp',
			...args,
		],
		{
			stdio: [ 'ignore', 'pipe', 'pipe' ],
			cwd: process.cwd(),
		}
	)
		.toString()
		.trim();
}

/**
 * Deletes all sites but the main one and all users but the admin, and activates the plugin.
 */
export function resetNetwork(): void {
	wp( [
		'eval',
		`
		require_once ABSPATH . 'wp-admin/includes/admin.php';
		foreach ( get_sites( array( 'site__not_in' => array( 1 ) ) ) as $site ) {
			wp_delete_site( $site->blog_id );
		}
		foreach ( get_users( array( 'blog_id' => 0, 'login__not_in' => array( 'admin' ) ) ) as $user ) {
			wpmu_delete_user( $user->ID );
		}
		wp_update_network_user_counts();
		activate_plugin( 'wpmu-network-site-users-dropdown/wpmu-network-site-users-dropdown.php', '', true );
		`,
	] );
}

/**
 * Creates users, and a site whose users are the admin and everyone with a role.
 *
 * The site's default role is Editor, and it has a role that the main site doesn't have.
 *
 * @param users Display names and roles by username.
 * @return ID of the site.
 */
export function createSite(
	users: Record< string, { name: string; role?: string } >
): string {
	return wp( [
		'eval',
		`
		$site_id = wp_insert_site( array(
			'domain'  => get_network()->domain,
			'path'    => '/edited/',
			'title'   => 'Edited Site',
			'user_id' => get_user_by( 'login', 'admin' )->ID,
		) );
		switch_to_blog( $site_id );
		update_option( 'default_role', 'editor' );
		add_role( 'reviewer', 'Reviewer' );
		restore_current_blog();
		foreach ( json_decode( '${ JSON.stringify( users ) }', true ) as $login => $user ) {
			$user_id = wpmu_create_user( $login, '${ PASSWORD }', $login . '@example.com' );
			wp_update_user( array( 'ID' => $user_id, 'display_name' => $user['name'] ) );
			if ( isset( $user['role'] ) ) {
				add_user_to_blog( $site_id, $user_id, $user['role'] );
			}
		}
		echo $site_id;
		`,
	] );
}

/**
 * Logs in, by default as the super admin that wp-env creates.
 *
 * @param page     Page.
 * @param username Username. Users created with `createSite` work, too.
 */
export async function logIn( page: Page, username = 'admin' ): Promise< void > {
	await page.goto( '/wp-login.php' );
	// WordPress moves the focus after a delay, which could redirect what gets filled in.
	await expect(
		page.getByLabel( 'Username or Email Address' )
	).toBeFocused();
	await page.getByLabel( 'Username or Email Address' ).fill( username );
	await page
		.getByLabel( 'Password', { exact: true } )
		.fill( username === 'admin' ? 'password' : PASSWORD );
	await page.getByRole( 'button', { name: 'Log In' } ).click();
	// The Dashboard waits for news from other servers, so don't wait until it has loaded.
	await page.waitForURL( /\/wp-admin\//, { waitUntil: 'commit' } );
}

/**
 * Finds the plugin's row on a Plugins screen.
 *
 * @param page Page.
 */
export function getPluginRow( page: Page ): Locator {
	return page
		.getByRole( 'row' )
		.filter( { has: page.getByText( PLUGIN_NAME, { exact: true } ) } );
}
