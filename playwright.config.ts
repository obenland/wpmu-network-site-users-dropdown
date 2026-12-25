import { defineConfig, devices } from '@playwright/test';

export default defineConfig( {
	testDir: './tests/e2e/multisite',
	fullyParallel: false,
	forbidOnly: !! process.env.CI,
	timeout: 60_000,
	workers: 1,
	reporter: process.env.CI
		? [ [ 'github' ], [ 'html', { open: 'never' } ] ]
		: 'html',
	use: {
		baseURL: `http://localhost:${ process.env.WP_ENV_PORT ?? '8888' }`,
		trace: 'retain-on-failure',
		screenshot: 'only-on-failure',
		video: 'retain-on-failure',
	},
	projects: [
		{
			name: 'chromium',
			use: { ...devices[ 'Desktop Chrome' ] },
		},
	],
} );
