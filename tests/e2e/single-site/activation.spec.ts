import { test, expect } from '@playwright/test';
import { getPluginRow, logIn, runPhp } from '../utils';

test.afterAll( () => {
	runPhp( `delete_user_meta( 1, 'locale' );` );
} );

for ( const [ locale, message ] of [
	[ 'en_US', 'This plugin requires multisite to be enabled!' ],
	[ 'de_DE', 'Für dieses Plugin muss Multisite aktiviert sein!' ],
] ) {
	test( `explains why it can’t be activated without a network (${ locale })`, async ( {
		page,
	} ) => {
		runPhp( `update_user_meta( 1, 'locale', '${ locale }' );` );
		await logIn( page );
		await page.goto( '/wp-admin/plugins.php' );
		await getPluginRow( page )
			.getByRole( 'link', { name: /^Activate/ } )
			.click();
		await expect( page.getByText( message ) ).toBeVisible();

		await page.getByRole( 'link', { name: 'Back' } ).click();
		await expect( page ).toHaveURL( /\/wp-admin\/plugins\.php$/ );

		// Loads the list again, because the browser may show it as it was before.
		await page.goto( '/wp-admin/plugins.php' );
		await expect(
			getPluginRow( page ).getByRole( 'link', { name: /^Activate/ } )
		).toBeVisible();
	} );
}
