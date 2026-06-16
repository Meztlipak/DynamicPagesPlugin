# @meztlipak/dynamic-pages-plugin

A Webpack 5 plugin that auto-discovers multi-page entry points and emits an EJS-rendered HTML file for each one, automatically injecting the compiled JS and CSS assets belonging to that entry.

## Features

- **Auto-discovery** — `DynamicPagesPlugin.discoverPages()` scans a directory recursively and builds a Webpack entry map from every `.tsx` file found.
- **EJS templating** — Each page is rendered from a shared EJS template, with the page name and resolved options exposed as `dpp.name` / `dpp.options`.
- **Per-page overrides** — Supply a static map or a resolver function to customise options (e.g. `title`) on a per-page basis.
- **Stale-file cleanup** — HTML files whose entry points are removed between builds are automatically deleted from the output directory.
- **Watch-mode aware** — The pages directory is registered as a Webpack context dependency, triggering a rebuild whenever files are added or removed.

## Requirements

| Dependency | Version  |
|------------|----------|
| Node.js    | ≥ 18     |
| Webpack    | ≥ 5      |

## Installation

```sh
# yarn
yarn add -D @meztlipak/dynamic-pages-plugin

# npm
npm install -D @meztlipak/dynamic-pages-plugin
```

`ejs` is a regular dependency and is installed automatically.  
`webpack` must already be present as a peer dependency in your project.

## Usage

### 1. EJS template (`src/template.html`)

The template receives a single `dpp` variable. Compiled `<link>` and `<script>` tags are injected automatically just before `</head>` and `</body>`.

```html
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title><%= dpp.options.title ?? dpp.name %></title>
</head>
<body>
    <div id="root"></div>
</body>
</html>
```

### 2. Webpack config (`webpack.config.ts`)

```ts
import path from 'node:path';
import DynamicPagesPlugin from '@meztlipak/dynamic-pages-plugin';

const pagesDir = path.resolve(import.meta.dirname, 'src/pages');

export default {
    entry: DynamicPagesPlugin.discoverPages(pagesDir),

    output: {
        path: path.resolve(import.meta.dirname, 'dist'),
        publicPath: '/',
        filename: 'js/[name].[contenthash].js',
    },

    plugins: [
        new DynamicPagesPlugin(
            path.resolve(import.meta.dirname, 'src/template.html'),
            pagesDir,
            {
                // Defaults applied to every page
                defaults: {
                    title: 'My App',
                },
                // Per-page overrides (static map or resolver function)
                pages: {
                    'home/index': { title: 'Home — My App' },
                    'about':      { title: 'About — My App' },
                },
            }
        ),
    ],
};
```

Alternatively, supply a **resolver function** instead of a static map:

```ts
pages: (pageName) => ({
    title: `${pageName.replace('/', ' › ')} — My App`,
}),
```

### Output structure

```
dist/
├── html/
│   ├── home/index.html
│   └── about.html
└── js/
    ├── home/index.abc123.js
    └── about.def456.js
```

## API

### `DynamicPagesPlugin.discoverPages(pagesRoot: string): Record<string, string>`

Static helper that scans `pagesRoot` recursively and returns a Webpack entry map. Keys are the lowercased relative paths without extension; values are absolute file paths.

### `new DynamicPagesPlugin(templatePath, pagesDirectory, configuration?)`

| Parameter        | Type                         | Description                                              |
|------------------|------------------------------|----------------------------------------------------------|
| `templatePath`   | `string`                     | Path to the EJS template file.                           |
| `pagesDirectory` | `string`                     | Root directory of page entries (watched for changes).    |
| `configuration`  | `DynamicPagesPluginConfig`   | Optional. See type definitions below.                    |

### Types

```ts
type DynamicPagesPluginOptions = {
    title?: string | (() => string);
    [key: string]: unknown; // Any extra options passed through to EJS
};

type DynamicPagesPluginConfig = {
    defaults?: DynamicPagesPluginOptions;
    pages?:
        | Record<string, Partial<DynamicPagesPluginOptions>>
        | ((pageName: string) => Partial<DynamicPagesPluginOptions>);
};
```

## Building from source

```sh
yarn install
yarn build # emits to build/
```

## License

MIT © [Alejandro Ramírez Morales](https://meztlikpak.dev/meztlicoatl)
