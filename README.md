# Chat Storage Worker

WebWorker for the Chat Storage functionality in Lvce Editor.

## Bundled dependencies

The published worker inlines third-party npm packages such as idb, so dependency scanners cannot see them in `package.json`. `npm run build` writes a CycloneDX SBOM of every bundled package to `dist/bundled-dependencies.cdx.json` in the published package, and the weekly `audit` workflow scans it with [osv-scanner](https://github.com/google/osv-scanner).
