import { test, expect, type Locator, type Page } from '@playwright/test';
import {
	createNetwork,
	getPluginRow,
	logIn,
	resetNetwork,
	runPhp,
} from '../utils';

/** Display names of everyone but the admin, by username. */
const USERS = {
	anna: 'Zoe Zimmer',
	helper: 'Hedy Helper',
	max: 'Max Member',
	zack: 'Anton Able',
};

let sites: Record< 'addition' | 'roles' | 'full' | 'unchanged', number >;

// Tests that add someone to a site have one of their own, and the others leave the network as it was.
test.beforeAll( () => {
	sites = createNetwork( USERS, {
		addition: [ 'max' ],
		roles: [ 'max' ],
		full: Object.keys( USERS ),
		unchanged: [ 'max' ],
	} );
} );
test.afterAll( resetNetwork );

/** Form for adding existing users, whether it comes from the plugin or from WordPress. */
const FORM = 'form[action$="action=adduser"]';

/**
 * Finds a dropdown in the plugin's form by its label.
 *
 * @param page Page.
 * @param name Label of the dropdown.
 */
function getDropdown( page: Page, name: string ): Locator {
	return page.locator( FORM ).getByRole( 'combobox', { name } );
}

/**
 * Finds someone in the list of the site's users.
 *
 * @param page     Page.
 * @param username Username.
 */
function getUserRow( page: Page, username: string ): Locator {
	return page
		.getByRole( 'row' )
		.filter( { has: page.getByText( username, { exact: true } ) } );
}

test.describe( 'Adding existing users to a site', () => {
	test( 'offers everyone who isn’t on the site by display name, and adds them with its default role', async ( {
		page,
	} ) => {
		await logIn( page );
		await page.goto( `/wp-admin/network/site-users.php?id=${ sites.addition }` );

		await expect(
			getDropdown( page, 'Username' ).getByRole( 'option' )
		).toHaveText( [ 'Zoe Zimmer', 'Hedy Helper', 'Anton Able' ] );
		await getDropdown( page, 'Username' ).selectOption( 'Anton Able' );
		await page
			.locator( FORM )
			.getByRole( 'button', { name: 'Add User' } )
			.click();

		await expect( page.getByText( 'User added.' ) ).toBeVisible();
		await expect( getUserRow( page, 'zack' ) ).toContainText( 'Editor' );
		await expect(
			getDropdown( page, 'Username' ).getByRole( 'option' )
		).toHaveText( [ 'Zoe Zimmer', 'Hedy Helper' ] );
	} );

	test( 'offers the roles of the site', async ( { page } ) => {
		await logIn( page );
		await page.goto( `/wp-admin/network/site-users.php?id=${ sites.roles }` );

		await getDropdown( page, 'Username' ).selectOption( 'Zoe Zimmer' );
		await getDropdown( page, 'Role' ).selectOption( 'Reviewer' );
		await page
			.locator( FORM )
			.getByRole( 'button', { name: 'Add User' } )
			.click();
		await expect( page.getByText( 'User added.' ) ).toBeVisible();

		// WordPress' list of the site's users can't name roles that the main site doesn't have.
		expect(
			runPhp(
				`switch_to_blog( ${ sites.roles } ); echo implode( ', ', get_user_by( 'login', 'anna' )->roles );`
			)
		).toBe( 'reviewer' );
	} );

	test( 'replaces the text field, but not on networks with more than 100 users', async ( {
		page,
	} ) => {
		await logIn( page );
		await page.goto( `/wp-admin/network/site-users.php?id=${ sites.unchanged }` );

		await expect( getDropdown( page, 'Username' ) ).toBeVisible();
		await expect( page.locator( FORM ) ).toHaveCount( 1 );
		await expect( page.locator( FORM ).getByRole( 'textbox' ) ).toHaveCount(
			0
		);

		// Creating them one by one with WordPress' functions takes seconds, because it hashes passwords.
		runPhp( `
			for ( $i = get_user_count(); $i < 101; $i++ ) {
				$GLOBALS['wpdb']->insert( $GLOBALS['wpdb']->users, array( 'user_login' => "extra$i" ) );
			}
			wp_update_network_user_counts();
		` );
		await page.reload();

		await expect( page.locator( FORM ) ).toHaveCount( 1 );
		await expect(
			page.locator( FORM ).getByRole( 'textbox', { name: 'Username' } )
		).toBeVisible();

		runPhp( `
			$GLOBALS['wpdb']->query( "DELETE FROM {$GLOBALS['wpdb']->users} WHERE user_login LIKE 'extra%'" );
			wp_update_network_user_counts();
		` );
	} );

	test( 'shows no form when everyone is on the site', async ( { page } ) => {
		await logIn( page );
		await page.goto( `/wp-admin/network/site-users.php?id=${ sites.full }` );

		await expect( getUserRow( page, 'max' ) ).toBeVisible();
		await expect( page.locator( FORM ) ).toHaveCount( 0 );
	} );

	test( 'shows no form to someone who may manage sites, but not add users', async ( {
		page,
	} ) => {
		runPhp( `
			add_user_to_blog( 1, get_user_by( 'login', 'helper' )->ID, 'subscriber' );
			get_user_by( 'login', 'helper' )->add_cap( 'manage_sites' );
		` );
		await logIn( page, 'helper' );
		await page.goto( `/wp-admin/network/site-users.php?id=${ sites.unchanged }` );

		await expect( getUserRow( page, 'max' ) ).toBeVisible();
		await expect( page.locator( FORM ) ).toHaveCount( 0 );

		// Also takes away the permission.
		runPhp(
			`remove_user_from_blog( get_user_by( 'login', 'helper' )->ID, 1 );`
		);
	} );
} );

test.describe( 'Plugins screen', () => {
	test( 'activating the plugin for the network brings up the dropdown', async ( {
		page,
	} ) => {
		runPhp( `
			require_once ABSPATH . 'wp-admin/includes/plugin.php';
			deactivate_plugins( 'wpmu-network-site-users-dropdown/wpmu-network-site-users-dropdown.php' );
		` );
		await logIn( page );
		await page.goto( '/wp-admin/network/plugins.php' );
		await getPluginRow( page )
			.getByRole( 'link', { name: /^Network Activate/ } )
			.click();
		await expect( page.getByText( 'Plugin activated.' ) ).toBeVisible();

		await page.goto( `/wp-admin/network/site-users.php?id=${ sites.unchanged }` );
		await expect( getDropdown( page, 'Username' ) ).toBeVisible();
	} );

	test( 'links to the donation page, also in the list of a single site and in search results', async ( {
		page,
	} ) => {
		await logIn( page );

		for ( const admin of [ '/wp-admin/network', '/wp-admin' ] ) {
			await page.goto( `${ admin }/plugins.php` );
			const link = getPluginRow( page ).getByRole( 'link', {
				name: 'Donate',
			} );
			await expect( link ).toHaveAttribute(
				'href',
				'https://www.paypal.com/cgi-bin/webscr?cmd=_s-xclick&hosted_button_id=HEXL3UM8D7R6N'
			);

			await page
				.getByRole( 'searchbox', { name: 'Search installed plugins' } )
				.fill( 'dropdown' );
			await expect(
				page.getByText( 'Search results for: dropdown' )
			).toBeVisible();
			await expect( link ).toBeVisible();
		}
	} );
} );

test.describe( 'Translations', () => {
	test.beforeEach( () => {
		runPhp( `
			require_once ABSPATH . WPINC . '/pomo/mo.php';
			$mo = new MO();
			foreach ( array( 'Username' => 'Benutzername', 'Role' => 'Rolle' ) as $english => $german ) {
				$mo->add_entry( new Translation_Entry( array(
					'singular'     => $english,
					'translations' => array( $german ),
				) ) );
			}
			wp_mkdir_p( WP_LANG_DIR );
			$mo->export_to_file( WP_LANG_DIR . '/de_DE.mo' );
			update_user_meta( get_user_by( 'login', 'admin' )->ID, 'locale', 'de_DE' );
		` );
	} );

	test.afterEach( () => {
		runPhp( `
			delete_user_meta( get_user_by( 'login', 'admin' )->ID, 'locale' );
			unlink( WP_LANG_DIR . '/de_DE.mo' );
		` );
	} );

	test( 'appear in the user’s language', async ( { page } ) => {
		await logIn( page );

		// The form uses WordPress' translations.
		await page.goto( `/wp-admin/network/site-users.php?id=${ sites.unchanged }` );
		await expect( getDropdown( page, 'Benutzername' ) ).toBeVisible();
		await expect( getDropdown( page, 'Rolle' ) ).toBeVisible();

		// The link uses the plugin's.
		await page.goto( '/wp-admin/network/plugins.php' );
		await expect(
			getPluginRow( page ).getByRole( 'link', { name: 'Spenden' } )
		).toBeVisible();
	} );
} );
