import { test, expect, type Locator, type Page } from '@playwright/test';
import { createSite, getPluginRow, logIn, resetNetwork, wp } from '../utils';

test.beforeEach( resetNetwork );
test.afterAll( resetNetwork );

/**
 * Finds the form for adding existing users, whether it comes from the plugin or from WordPress.
 *
 * @param page Page.
 */
function getForm( page: Page ): Locator {
	return page.locator( 'form[action$="action=adduser"]' );
}

/**
 * Finds a dropdown in the plugin's form by its label.
 *
 * @param page Page.
 * @param name Label of the dropdown.
 */
function getDropdown( page: Page, name: string ): Locator {
	return getForm( page ).getByRole( 'combobox', { name } );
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
		const siteId = createSite( {
			anna: { name: 'Zoe Zimmer' },
			max: { name: 'Max Member', role: 'author' },
			zack: { name: 'Anton Able' },
		} );
		await logIn( page );
		await page.goto( `/wp-admin/network/site-users.php?id=${ siteId }` );

		await expect(
			getDropdown( page, 'Username' ).getByRole( 'option' )
		).toHaveText( [ 'Zoe Zimmer', 'Anton Able' ] );
		await getDropdown( page, 'Username' ).selectOption( 'Anton Able' );
		await getForm( page ).getByRole( 'button', { name: 'Add User' } ).click();

		await expect( page.getByText( 'User added.' ) ).toBeVisible();
		await expect( getUserRow( page, 'zack' ) ).toContainText( 'Editor' );
		await expect(
			getDropdown( page, 'Username' ).getByRole( 'option' )
		).toHaveText( [ 'Zoe Zimmer' ] );
	} );

	test( 'offers the roles of the site', async ( { page } ) => {
		const siteId = createSite( { jane: { name: 'Jane Doe' } } );
		await logIn( page );
		await page.goto( `/wp-admin/network/site-users.php?id=${ siteId }` );

		await getDropdown( page, 'Username' ).selectOption( 'Jane Doe' );
		await getDropdown( page, 'Role' ).selectOption( 'Reviewer' );
		await getForm( page ).getByRole( 'button', { name: 'Add User' } ).click();
		await expect( page.getByText( 'User added.' ) ).toBeVisible();

		// WordPress' list of the site's users can't name roles that the main site doesn't have.
		expect(
			wp( [
				'eval',
				`switch_to_blog( ${ siteId } ); echo implode( ', ', get_user_by( 'login', 'jane' )->roles );`,
			] )
		).toBe( 'reviewer' );
	} );

	test( 'replaces the text field, but not on networks with more than 100 users', async ( {
		page,
	} ) => {
		const siteId = createSite( { jane: { name: 'Jane Doe' } } );
		await logIn( page );
		await page.goto( `/wp-admin/network/site-users.php?id=${ siteId }` );

		await expect( getDropdown( page, 'Username' ) ).toBeVisible();
		await expect( getForm( page ) ).toHaveCount( 1 );
		await expect( getForm( page ).getByRole( 'textbox' ) ).toHaveCount( 0 );

		// Together with the admin and Jane, that's 101.
		wp( [ 'user', 'generate', '--count=99' ] );
		await page.reload();

		await expect( getForm( page ) ).toHaveCount( 1 );
		await expect(
			getForm( page ).getByRole( 'textbox', { name: 'Username' } )
		).toBeVisible();
	} );

	test( 'shows no form when everyone is on the site', async ( { page } ) => {
		const siteId = createSite( {
			max: { name: 'Max Member', role: 'author' },
		} );
		await logIn( page );
		await page.goto( `/wp-admin/network/site-users.php?id=${ siteId }` );

		await expect( getUserRow( page, 'max' ) ).toBeVisible();
		await expect( getForm( page ) ).toHaveCount( 0 );
	} );

	test( 'shows no form to someone who may manage sites, but not add users', async ( {
		page,
	} ) => {
		const siteId = createSite( {
			helper: { name: 'Hedy Helper' },
			max: { name: 'Max Member', role: 'author' },
		} );
		wp( [
			'eval',
			`
			add_user_to_blog( 1, get_user_by( 'login', 'helper' )->ID, 'subscriber' );
			get_user_by( 'login', 'helper' )->add_cap( 'manage_sites' );
			`,
		] );
		await logIn( page, 'helper' );
		await page.goto( `/wp-admin/network/site-users.php?id=${ siteId }` );

		await expect( getUserRow( page, 'max' ) ).toBeVisible();
		await expect( getForm( page ) ).toHaveCount( 0 );
	} );
} );

test.describe( 'Plugins screen', () => {
	test( 'activating the plugin for the network brings up the dropdown', async ( {
		page,
	} ) => {
		const siteId = createSite( { jane: { name: 'Jane Doe' } } );
		wp( [
			'plugin',
			'deactivate',
			'wpmu-network-site-users-dropdown',
			'--network',
		] );
		await logIn( page );
		await page.goto( '/wp-admin/network/plugins.php' );
		await getPluginRow( page )
			.getByRole( 'link', { name: /^Network Activate/ } )
			.click();
		await expect( page.getByText( 'Plugin activated.' ) ).toBeVisible();

		await page.goto( `/wp-admin/network/site-users.php?id=${ siteId }` );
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
		wp( [
			'eval',
			`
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
			`,
		] );
	} );

	test.afterEach( () => {
		wp( [
			'eval',
			`
			delete_user_meta( get_user_by( 'login', 'admin' )->ID, 'locale' );
			unlink( WP_LANG_DIR . '/de_DE.mo' );
			`,
		] );
	} );

	test( 'appear in the user’s language', async ( { page } ) => {
		const siteId = createSite( { jane: { name: 'Jane Doe' } } );
		await logIn( page );

		// The form uses WordPress' translations.
		await page.goto( `/wp-admin/network/site-users.php?id=${ siteId }` );
		await expect( getDropdown( page, 'Benutzername' ) ).toBeVisible();
		await expect( getDropdown( page, 'Rolle' ) ).toBeVisible();

		// The link uses the plugin's.
		await page.goto( '/wp-admin/network/plugins.php' );
		await expect(
			getPluginRow( page ).getByRole( 'link', { name: 'Spenden' } )
		).toBeVisible();
	} );
} );
