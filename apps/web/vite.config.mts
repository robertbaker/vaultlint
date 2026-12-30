import { createRequire } from "node:module";
import { dirname, join } from "node:path";

import angular from "@analogjs/vite-plugin-angular";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, type Plugin } from "vite";

// Experimental: Angular's NGP preprocessor compiles, TypeScript 7 type-checks. `typescript`
// stays on 6 because @angular/compiler-cli still needs its JavaScript API.
const require = createRequire(import.meta.url);
const tsc7 = join(dirname(require.resolve("typescript7/package.json")), "bin/tsc");

/** `@angular/build` adds these tags itself; a plain Vite build needs them in the HTML. */
let base = "/";
const entryTags: Plugin = {
  name: "vaultlint:entry-tags",
  configResolved: (config) => {
    base = config.base;
  },
  transformIndexHtml: {
    order: "pre",
    handler: (html) => ({
      // Keep <base> in step with `--base`, as `ng build --base-href` did.
      html: html.replace('<base href="/" />', `<base href="${base}" />`),
      tags: [
        { tag: "link", attrs: { rel: "stylesheet", href: "/styles.css" }, injectTo: "head" },
        { tag: "script", attrs: { type: "module", src: "/main.ts" }, injectTo: "body" },
      ],
    }),
  },
};

export default defineConfig({
  root: "src",
  publicDir: "../public",
  resolve: { tsconfigPaths: true },
  plugins: [
    entryTags,
    tailwindcss(),
    angular({
      compilation: "ngp",
      jit: false,
      tsconfig: "tsconfig.app.json",
      typeChecker: { command: process.execPath, args: [tsc7, "--lsp", "--stdio"] },
    }),
  ],
  // Tailwind runs as a Vite plugin here; skip .postcssrc.json, which `@angular/build` still uses.
  css: { postcss: {} },
  build: {
    outDir: "../dist/web/browser",
    emptyOutDir: true,
    sourcemap: true,
    target: "esnext",
  },
});
