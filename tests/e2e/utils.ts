import { execFileSync } from 'node:child_process';
import { expect, test, type Locator, type Page } from '@playwright/test';

export const PLUGIN_NAME = 'WPMU Network Site Users Dropdown';

const PASSWORD = 'Correct-Horse-Battery-Staple-1';

let container = '';

/**
 * Runs PHP code on the site, returning what it prints.
 *
 * Talks to the container directly. `wp-env run` takes longer, so it only looks up the container.
 *
 * @param code PHP code.
 */
export function runPhp( code: string ): string {
	container ||= execFileSync(
		'node_modules/.bin/wp-env',
		[
			'run',
			'cli',
			`--config=${ test.info().project.metadata.wpEnvConfig }`,
			'hostname',
		],
		{ stdio: [ 'ignore', 'pipe', 'pipe' ] }
	)
		.toString()
		.trim();

	return execFileSync( 'docker', [ 'exec', container, 'wp', 'eval', code ], {
		stdio: [ 'ignore', 'pipe', 'pipe' ],
	} )
		.toString()
		.trim();
}

/** Deletes all sites but the main one and all users but the admin, and activates the plugin. */
const RESET = `
	require_once ABSPATH . 'wp-admin/includes/admin.php';
	foreach ( get_sites( array( 'site__not_in' => array( 1 ) ) ) as $site ) {
		wp_delete_site( $site->blog_id );
	}
	foreach ( get_users( array( 'blog_id' => 0, 'login__not_in' => array( 'admin' ) ) ) as $user ) {
		wpmu_delete_user( $user->ID );
	}
	wp_update_network_user_counts();
	activate_plugin( 'wpmu-network-site-users-dropdown/wpmu-network-site-users-dropdown.php', '', true );
`;

/**
 * Leaves the network with nothing but the main site and the admin, and with the plugin activated.
 */
export function resetNetwork(): void {
	runPhp( RESET );
}

/**
 * Resets the network, then creates users, and sites with the admin and some of these users as authors.
 *
 * The default role of these sites is Editor, and they have a role that the main site doesn't have.
 *
 * @param users Display names by username.
 * @param sites Usernames of the authors by name of the site.
 * @return IDs of the sites by name.
 */
export function createNetwork< Name extends string >(
	users: Record< string, string >,
	sites: Record< Name, string[] >
): Record< Name, number > {
	return JSON.parse(
		runPhp( `
			${ RESET }
			foreach ( json_decode( '${ JSON.stringify( users ) }', true ) as $login => $name ) {
				$user_ids[ $login ] = wpmu_create_user( $login, '${ PASSWORD }', $login . '@example.com' );
				wp_update_user( array( 'ID' => $user_ids[ $login ], 'display_name' => $name ) );
			}
			foreach ( json_decode( '${ JSON.stringify( sites ) }', true ) as $name => $authors ) {
				$site_ids[ $name ] = wp_insert_site( array(
					'domain'  => get_network()->domain,
					'path'    => "/$name/",
					'title'   => $name,
					'user_id' => get_user_by( 'login', 'admin' )->ID,
				) );
				switch_to_blog( $site_ids[ $name ] );
				update_option( 'default_role', 'editor' );
				add_role( 'reviewer', 'Reviewer' );
				restore_current_blog();
				foreach ( $authors as $login ) {
					add_user_to_blog( $site_ids[ $name ], $user_ids[ $login ], 'author' );
				}
			}
			echo wp_json_encode( $site_ids );
		` )
	);
}

/**
 * Logs in with a request, by default as the super admin that wp-env creates.
 *
 * @param page     Page.
 * @param username Username. Users created with `createNetwork` work, too.
 */
export async function logIn( page: Page, username = 'admin' ): Promise< void > {
	const response = await page.request.post( '/wp-login.php', {
		form: {
			log: username,
			pwd: username === 'admin' ? 'password' : PASSWORD,
		},
		maxRedirects: 0,
	} );
	expect( response.status() ).toBe( 302 );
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
