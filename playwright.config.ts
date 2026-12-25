import { defineConfig, devices } from '@playwright/test';

export default defineConfig( {
	fullyParallel: false,
	forbidOnly: !! process.env.CI,
	timeout: 60_000,
	// One for each site, whose tests take turns.
	workers: 2,
	reporter: process.env.CI
		? [ [ 'github' ], [ 'html', { open: 'never' } ] ]
		: 'html',
	use: {
		trace: 'retain-on-failure',
		screenshot: 'only-on-failure',
		launchOptions: {
			// Avatars must not make a test wait for another server.
			args: [
				'--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost',
			],
		},
	},
	projects: [
		{
			name: 'multisite',
			testDir: './tests/e2e/multisite',
			workers: 1,
			use: {
				...devices[ 'Desktop Chrome' ],
				baseURL: `http://localhost:${ process.env.WP_ENV_PORT ?? '8888' }`,
			},
			metadata: { wpEnvConfig: '.wp-env.json' },
		},
		{
			name: 'single-site',
			testDir: './tests/e2e/single-site',
			workers: 1,
			use: {
				...devices[ 'Desktop Chrome' ],
				baseURL: `http://localhost:${ process.env.WP_ENV_PORT ?? '8889' }`,
			},
			metadata: { wpEnvConfig: '.wp-env.tests.json' },
		},
	],
} );
