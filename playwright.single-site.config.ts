import config from './playwright.config';

// The helpers in tests/e2e/utils.ts set up data on this site.
process.env.E2E_WP_ENV_CONFIG = '.wp-env.tests.json';

export default {
	...config,
	testDir: './tests/e2e/single-site',
	use: {
		...config.use,
		baseURL: `http://localhost:${ process.env.WP_ENV_PORT ?? '8889' }`,
	},
};
