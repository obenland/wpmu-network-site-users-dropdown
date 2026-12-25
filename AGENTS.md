# AGENTS.md

This file provides guidance to coding agents (Claude Code, Codex, etc.) when working with code in this repository.

## What this is

WPMU Network Site Users Dropdown is a WordPress.org plugin for multisite networks. On the network admin’s Edit Site → Users screen, it replaces the text field for adding an existing user with a dropdown of all users who aren’t on that site yet. It is plain PHP with no build step, no settings and no stored data.

The default branch is `trunk`. `README.md` is also the WordPress.org readme, so keep its header lines and section headings in that format.

## Commands

Use the Node version in `.nvmrc`.

```bash
composer install               # PHPUnit
npm ci

# Local network (Docker) with the plugin network-activated
npm run start
npm run test:e2e:install
npm run test:e2e

# Second local site that isn’t a network, for PHPUnit and for activating the plugin without a network
npm run start:single-site      # add “-- --xdebug=coverage” for the coverage command
npm run test:e2e:single-site
npm run test:php
npm run test:php:multisite
npm run test:php:coverage      # both of the above, fails below 100% coverage
```

To look at the form, log in to the local site as `admin` / `password` and open `/wp-admin/network/site-users.php?id=1`. If port 8888 or 8889 is taken, set `WP_ENV_PORT` for both the start command and the e2e tests of that site.

- `npm run test:e2e` deletes all users but `admin` and all sites but the main one from the local network. PHPUnit resets the second site.
- The e2e tests of the network share one set of users and sites. A test that changes something restores it, or uses a site of its own. On GitHub, both e2e commands run at the same time, each against its own site.
- `tests/test-single-site.php` only runs without a network, `tests/test-multisite.php` only on one.
- Linting isn’t set up. `phpcs.xml.dist` doesn’t load with current versions of the WordPress standard, because it refers to rules that were removed. If you have PHPCS with the WordPress standard installed, run `phpcs --standard=WordPress` on the file you changed and compare with the errors it already had.
- `trunk` requires the “Playwright E2E (multisite)” check. Don’t add `paths:` filters under `pull_request` in `test-e2e.yml`: a required check that never reports blocks the PR.
- Actions in `.github/workflows/` are pinned to a full commit, with the version in a comment; Dependabot updates both. A tag can be moved to other code, and some of these steps see the WordPress.org password.

## How it works

- `wpmu-network-site-users-dropdown.php` holds the plugin. `wpmunsud_instantiate()` runs on `plugins_loaded`. On networks with more than 100 users, it only does something on the Plugins screen, for the Donate link, so core’s own field stays in place there.
- The class turns off core’s form through the `show_network_site_users_add_existing_form` filter and prints its own on `network_site_users_after_list_table`.
- Core handles the submission in `wp-admin/network/site-users.php`. The form has to keep the field names core reads there (`id`, `newuser`, `new_role`) and the `add-user` nonce in `_wpnonce_add-user`. The dropdown shows display names but submits login names, because core looks the user up by login.
- Activation stops with an error message on sites that aren’t multisite.
- Labels such as “Add Existing User” and “Role” have no text domain, so they use core’s translations. Only the activation error and the Donate link use the plugin’s own domain and the files in `lang/`.

## Release and WordPress.org sync

- **Releasing:** set the same whole number in the `Version` header and `Stable tag` in `README.md`, and add a changelog entry. Then push a tag with that number (`4`). `deploy.yml` publishes it to WordPress.org, unless that version already exists there. The version in `package.json` isn’t used.
- **Readme and assets:** a push to `trunk` that changes `Tested up to` or `.wordpress-org/` goes live right away, for the released version too. Other `README.md` changes go out with the next release. Nothing is synced while `Stable tag` names a version that isn’t on WordPress.org yet, so push the release tag right after merging a version bump.
- **Tested up to:** `update-tested-up-to.yml` checks for a new WordPress version every Friday, runs PHPUnit and the e2e tests against it, then opens and merges its own PR.
- **What ships:** everything not listed in `.distignore`. Add new development files there.
