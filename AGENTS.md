# AGENTS.md

This file provides guidance to coding agents (Claude Code, Codex, etc.) when working with code in this repository.

## What this is

WPMU Network Site Users Dropdown is a WordPress.org plugin for multisite networks. On the network admin’s Edit Site → Users screen, it replaces the text field for adding an existing user with a dropdown of all users who aren’t on that site yet. It is plain PHP with no build step, no settings and no stored data.

The default branch is `trunk`. `README.md` is also the WordPress.org readme, so keep its header lines and section headings in that format.

## Commands

Use the Node version in `.nvmrc`.

```bash
npm ci
npm run start             # local site (Docker), converted to multisite with the plugin network-activated
npm run test:e2e:install
npm run test:e2e
```

To look at the form, log in to the local site as `admin` / `password` and open `/wp-admin/network/site-users.php?id=1`. If port 8888 is taken, set `WP_ENV_PORT` for both `npm run start` and `npm run test:e2e`.

- There are no unit tests, and no Composer setup.
- Linting isn’t set up. `phpcs.xml.dist` doesn’t load with current versions of the WordPress standard, because it refers to rules that were removed. If you have PHPCS with the WordPress standard installed, run `phpcs --standard=WordPress` on the file you changed and compare with the errors it already had.
- `trunk` requires the “Playwright E2E (multisite)” check. Don’t add `paths:` filters under `pull_request` in `test-e2e.yml`: a required check that never reports blocks the PR.
- Actions in `.github/workflows/` are pinned to a full commit, with the version in a comment; Dependabot updates both. A tag can be moved to other code, and some of these steps see the WordPress.org password.

## How it works

- `wpmu-network-site-users-dropdown.php` holds the plugin. `wpmunsud_instantiate()` runs on `plugins_loaded` and does nothing on networks with more than 100 users, so core’s own field stays in place there.
- The class turns off core’s form through the `show_network_site_users_add_existing_form` filter and prints its own on `network_site_users_after_list_table`.
- Core handles the submission in `wp-admin/network/site-users.php`. The form has to keep the field names core reads there (`id`, `newuser`, `new_role`) and the `add-user` nonce in `_wpnonce_add-user`. The dropdown shows display names but submits login names, because core looks the user up by login.
- Activation stops with an error message on sites that aren’t multisite.
- `obenland-wp-plugins.php` is a base class shared between Konstantin’s plugins. Its `hook()` method attaches the class method with the same name as the hook, unless given another name. Another plugin may load its own copy first, hence the `class_exists()` check, so don’t add anything to it that this plugin depends on.
- Labels such as “Add Existing User” and “Role” have no text domain, so they use core’s translations. Only the activation error uses the plugin’s own domain and the files in `lang/`.

## Release and WordPress.org sync

- **Releasing:** set the same whole number in the `Version` header and `Stable tag` in `README.md`, and add a changelog entry. Then push a tag with that number (`4`). `deploy.yml` publishes it to WordPress.org, unless that version already exists there. The version in `package.json` isn’t used.
- **Readme and assets:** a push to `trunk` that changes `Tested up to` or `.wordpress-org/` goes live right away, for the released version too. Other `README.md` changes go out with the next release. Nothing is synced while `Stable tag` names a version that isn’t on WordPress.org yet, so push the release tag right after merging a version bump.
- **Tested up to:** `update-tested-up-to.yml` checks for a new WordPress version every Friday, runs the e2e tests against it, then opens and merges its own PR.
- **What ships:** everything not listed in `.distignore`. Add new development files there.
