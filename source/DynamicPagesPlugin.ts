import FileSystem from 'node:fs';
import Path from 'node:path';

import EJS from 'ejs';
import Webpack from 'webpack';
import type { Compiler, Compilation } from 'webpack';

export type DynamicPagesPluginOptions = {
    title?: string | (() => string);
    [key: string]: unknown;
};

type PageOptionsResolver =
    | Record<string, Partial<DynamicPagesPluginOptions>>
    | ((pageName: string) => Partial<DynamicPagesPluginOptions>);

export type DynamicPagesPluginConfig = {
    defaults?: DynamicPagesPluginOptions;
    pages?: PageOptionsResolver;
};

export default class DynamicPagesPlugin {
    /**
     * Scans a directory recursively and returns a Webpack entry map for all
     * `.tsx` files found, keyed by their lowercased relative path (without
     * extension).
     *
     * @example
     * // Given: pages/home/index.tsx, pages/about.tsx
     * DynamicPagesPlugin.discoverPages('./pages');
     * // → { 'home/index': '/abs/path/pages/home/index.tsx', 'about': '/abs/path/pages/about.tsx' }
     */
    static discoverPages(pagesRoot: string): Record<string, string> {
        return Object.fromEntries(
            FileSystem.readdirSync(pagesRoot, { recursive: true })
                .filter(filePath => filePath.toString().endsWith('.tsx'))
                .map(filePath => [
                    filePath.toString().replace(/(\..*)$/, '').toLowerCase(),
                    Path.join(pagesRoot, filePath.toString())
                ])
        );
    }

    readonly #template: string;
    readonly #pagesDirectory: string;
    readonly #configuration: DynamicPagesPluginConfig;
    #emittedPaths = new Set<string>();

    /**
     * @param templatePath - Absolute or relative path to the EJS template file used to render each HTML page.
     * @param pagesDirectory - Root directory watched for page entries. Added as a Webpack context dependency so rebuilds are triggered when pages are added or removed.
     * @param configuration   - Optional per-page option overrides and defaults passed to the EJS template as `dpp.options`.
     */
    constructor(
        templatePath: string,
        pagesDirectory: string,
        configuration: DynamicPagesPluginConfig = {}
    ) {
        this.#template = FileSystem.readFileSync(templatePath, 'utf-8');
        this.#pagesDirectory = pagesDirectory;
        this.#configuration = configuration;
    }

    #resolveOptions(pageName: string): DynamicPagesPluginOptions {
        const { defaults = {}, pages } = this.#configuration;

        const overrides: Partial<DynamicPagesPluginOptions> = pages == null
                ? {}
                : typeof pages === 'function'
                    ? pages(pageName)
                    : (pages[pageName] ?? {});

        return { ...defaults, ...overrides };
    }

    apply(compiler: Compiler): void {
        // Clean up HTML files for entry points that were removed between builds.
        compiler.hooks.afterEmit.tap('DynamicPagesPlugin', (compilation: Compilation) => {
            const outputPath = compiler.options.output.path ?? '';
            const currentPaths = new Set([...compilation.entrypoints.keys()]
                .map(name => `html/${name}.html`)
            );

            for(const stalePath of this.#emittedPaths)
                if(!currentPaths.has(stalePath))
                    FileSystem.rmSync(Path.join(outputPath, stalePath), {
                        force: true
                    });

            this.#emittedPaths = currentPaths;
        });

        compiler.hooks.thisCompilation.tap('DynamicPagesPlugin', (compilation: Compilation) => {
            // Watch the pages directory so Webpack rebuilds when files are added or removed.
            compilation.contextDependencies.add(this.#pagesDirectory);
            compilation.hooks.processAssets.tap(
                {
                    name: 'DynamicPagesPlugin',
                    stage: Webpack.Compilation.PROCESS_ASSETS_STAGE_ADDITIONAL
                },
                () => {
                    const publicPath = compiler.options.output.publicPath as string;

                    for(const [name, entrypoint] of compilation.entrypoints) {
                        const files = entrypoint.getFiles();
                        const options = this.#resolveOptions(name);

                        const styles = files
                            .filter(filePath => filePath.endsWith('.css'))
                            .map(filePath => `    <link rel="stylesheet" href="${publicPath}${filePath}">`)
                            .join('\n');

                        const scripts = files
                            .filter(filePath => filePath.endsWith('.js'))
                            .map(filePath => `    <script defer src="${publicPath}${filePath}"></script>`)
                            .join('\n');

                        const html = EJS.render(
                            this.#template
                                .replace('</head>', `${styles}\n</head>`)
                                .replace('</body>', `${scripts}\n</body>`),
                            { dpp: { name, options } }
                        );

                        compilation.emitAsset(`html/${name}.html`, new Webpack.sources.RawSource(html));
                    }
                }
            );
        });
    }
}
