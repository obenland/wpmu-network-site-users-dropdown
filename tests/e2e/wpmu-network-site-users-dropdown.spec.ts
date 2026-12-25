import { test, expect } from '@playwright/test';
import { loginAsAdmin, wp } from './utils';

/**
 * End-to-end coverage for WPMU Network Site Users Dropdown.
 *
 * The plugin requires multisite (the activation hook calls `wp_die` if
 * `is_multisite()` is false). wp-env is configured for multisite with
 * the plugin auto-mounted.
 *
 * On the network admin "Edit Site → Users" screen
 * (`/wp-admin/network/site-users.php?id=N`), the plugin:
 *
 * - Disables the core "Add Existing User" form by hooking
 *   `show_network_site_users_add_existing_form` to `__return_false`.
 * - Renders its own form via the `network_site_users_after_list_table`
 *   action: a `<select id="newuser">` populated with users not already
 *   on the site, plus a role picker, an "Add User" submit button, and
 *   the same `add-user` nonce the core form uses.
 *
 * Five things to pin:
 *
 * 1. The dropdown form is rendered when there are eligible users to add.
 * 2. The select contains the eligible user, AND excludes a user already
 *    on the site (the negative half of the plugin's `exclude` filter on
 *    `get_users`).
 * 3. The core "Add Existing User" input field is suppressed (i.e. the
 *    `show_network_site_users_add_existing_form` short-circuit took
 *    effect).
 * 4. The form posts back to `site-users.php?action=adduser` with both
 *    nonces (`_wpnonce` from `edit-site` + `_wpnonce_add-user` from the
 *    plugin's `add-user` field) so submitting actually round-trips
 *    through core's add-user handler.
 * 5. The role picker offers the roles of the site being edited and
 *    preselects that site's default role, so adding a user without
 *    touching it doesn't make them an administrator.
 *
 * Each test creates a throwaway eligible user and tracks them in
 * `createdUsers` so an `afterEach` hook deletes them even when an
 * assertion fails partway through. Without this, leaked users would
 * accumulate in the wp-env DB across runs and skew later tests.
 */

const createdUsers: string[] = [];
const createdSites: string[] = [];

function createEligibleUser( prefix: string ): string {
	// Multisite restricts usernames to lowercase letters and digits — no
	// hyphens or dashes (`Error: Usernames can only contain lowercase
	// letters (a-z) and numbers.`). Strip any non-alphanumerics from the
	// prefix and use a digit-only timestamp.
	const safePrefix = prefix.toLowerCase().replace( /[^a-z0-9]/g, '' );
	const username = `${ safePrefix }${ Date.now() }`;
	const userId = wp( [
		'user',
		'create',
		username,
		`${ username }@example.com`,
		'--role=subscriber',
		'--user_pass=secret',
		'--porcelain',
	] );
	// Track for cleanup before any further wp-cli call: if the next call
	// throws, the user already exists in the network and would otherwise
	// leak.
	createdUsers.push( username );
	// Make sure they're NOT a member of site 1. `wp user remove-role`
	// just clears the role meta but leaves the user listed by
	// `get_users( [ "blog_id" => 1 ] )` (which is what the plugin's
	// `exclude` filter consults). `remove_user_from_blog()` actually
	// detaches them, so they show up as "eligible" in the dropdown.
	wp( [
		'eval',
		`remove_user_from_blog( ${ userId }, 1 );`,
	] );
	return username;
}

test.afterEach( () => {
	while ( createdUsers.length > 0 ) {
		const username = createdUsers.pop()!;
		try {
			wp( [ 'user', 'delete', username, '--yes', '--network' ] );
		} catch {
			// Ignore — user may already be gone, or the create itself
			// failed before the user existed in the network.
		}
	}
	while ( createdSites.length > 0 ) {
		wp( [ 'site', 'delete', createdSites.pop()!, '--yes' ] );
	}
} );

test.describe( 'WPMU Network Site Users Dropdown', () => {
	test( 'renders the dropdown form on network site-users with eligible users', async ( {
		page,
	} ) => {
		const username = createEligibleUser( 'eligible-user' );

		await loginAsAdmin( page );

		// Network admin "Edit Site → Users" for the main site (id=1).
		await page.goto( '/wp-admin/network/site-users.php?id=1' );

		const dropdownForm = page.locator( '#adduser' );
		await expect( dropdownForm ).toBeVisible();

		const select = page.locator( 'select#newuser' );
		await expect( select ).toBeVisible();

		// The select must offer the eligible user as an option AND must
		// not list `admin` (super-admin, already on every site as part
		// of the network admin's user). The latter is the negative
		// half of the plugin's `get_users(['exclude' => $current_site_users])`
		// filter — without it, regressions that include already-on-site
		// users would still pass.
		const optionValues = await select.locator( 'option' ).evaluateAll(
			( els ) => els.map( ( el ) => ( el as HTMLOptionElement ).value )
		);
		expect( optionValues ).toContain( username );
		expect( optionValues ).not.toContain( 'admin' );
	} );

	test( 'suppresses the core "Add Existing User" input field', async ( {
		page,
	} ) => {
		// Make sure there's at least one eligible user (so the plugin
		// branch that renders the dropdown actually runs; otherwise both
		// the core form and the plugin form would skip).
		createEligibleUser( 'suppress-test' );

		await loginAsAdmin( page );
		await page.goto( '/wp-admin/network/site-users.php?id=1' );

		// The plugin's form has a <select id="newuser">. Core's default
		// form has an <input id="newuser_<n>" type="text"> with the
		// `wp-suggest-user` class. Asserting the input is absent confirms
		// the `show_network_site_users_add_existing_form` filter
		// short-circuit took effect.
		const coreInput = page.locator( 'input.wp-suggest-user' );
		await expect( coreInput ).toHaveCount( 0 );
	} );

	test( 'dropdown form posts to the core add-user endpoint with the right nonce', async ( {
		page,
	} ) => {
		createEligibleUser( 'nonce-test' );

		await loginAsAdmin( page );
		await page.goto( '/wp-admin/network/site-users.php?id=1' );

		const form = page.locator( 'form#adduser' );
		await expect( form ).toHaveAttribute(
			'action',
			'site-users.php?action=adduser'
		);

		// Both core's edit-site nonce and the plugin's add-user nonce
		// must be present for the post to round-trip through core's
		// handler. wp_nonce_field( 'edit-site' ) emits a hidden input
		// with the default name `_wpnonce`; wp_nonce_field( 'add-user',
		// '_wpnonce_add-user' ) emits one with that explicit name.
		await expect(
			form.locator( 'input[name="_wpnonce"]' )
		).toBeAttached();
		await expect(
			form.locator( 'input[name="_wpnonce_add-user"]' )
		).toBeAttached();
	} );

	test( 'preselects the default role of the edited site', async ( {
		page,
	} ) => {
		const username = createEligibleUser( 'default-role' );
		const siteId = wp( [
			'site',
			'create',
			`--slug=defaultrole${ Date.now() }`,
			'--porcelain',
		] );
		createdSites.push( siteId );
		// Editor isn't the first role or the main site's default, and the main site has no Reviewer.
		wp( [
			'eval',
			`switch_to_blog( ${ siteId } ); update_option( 'default_role', 'editor' ); add_role( 'reviewer', 'Reviewer' );`,
		] );

		await loginAsAdmin( page );
		await page.goto( `/wp-admin/network/site-users.php?id=${ siteId }` );

		const form = page.locator( 'form#adduser' );
		const role = form.getByRole( 'combobox', { name: 'Role' } );
		await expect( role ).toHaveValue( 'editor' );
		await expect(
			role.locator( 'option[value="reviewer"]' )
		).toBeAttached();

		// Leaving the role alone has to add the user with that role.
		await form
			.getByRole( 'combobox', { name: 'Username' } )
			.selectOption( username );
		await form.getByRole( 'button', { name: 'Add User' } ).click();
		await expect(
			page.locator( '#the-list tr', { hasText: username } ).locator( 'td.role' )
		).toHaveText( 'Editor' );
	} );

	test( 'links to the donation page on the Plugins screens', async ( {
		page,
	} ) => {
		await loginAsAdmin( page );

		// Network admins see the plugin in each site's list, too.
		for ( const admin of [ '/wp-admin/network', '/wp-admin' ] ) {
			await page.goto( `${ admin }/plugins.php` );
			await expect(
				page
					.getByRole( 'row' )
					.filter( { hasText: 'WPMU Network Site Users Dropdown' } )
					.getByRole( 'link', { name: 'Donate' } )
			).toHaveAttribute(
				'href',
				'https://www.paypal.com/cgi-bin/webscr?cmd=_s-xclick&hosted_button_id=HEXL3UM8D7R6N'
			);
		}
	} );
} );
