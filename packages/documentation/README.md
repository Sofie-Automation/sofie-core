# Website

This website is built using [Docusaurus 2](https://docusaurus.io/), a modern static website generator.

## Installation

```console
yarn install
```

## Local Development

```console
yarn start
```

This command starts a local development server and opens up a browser window. Most changes are reflected live without having to restart the server.

## Build

```console
yarn docs:build
```

This command generates static content into the `build` directory and can be served using any static contents hosting service.

## Releasing a version

```console
yarn docs:version <version>
```

This command generates the Live Status Gateway API pages, then copies the current docs into `versioned_docs`. The generated pages are ignored by git in `docs`, but should be committed in `versioned_docs`.

## Deployment

```console
GIT_USER=<Your GitHub username> USE_SSH=true yarn deploy
```

If you are using GitHub pages for hosting, this command is a convenient way to build the website and push to the `gh-pages` branch.
