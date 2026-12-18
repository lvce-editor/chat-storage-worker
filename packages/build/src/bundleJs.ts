import pluginTypeScript from '@babel/preset-typescript'
import { babel } from '@rollup/plugin-babel'
import { nodeResolve } from '@rollup/plugin-node-resolve'
import { join } from 'path'
import { rollup } from 'rollup'
import type { RollupOptions } from 'rollup'
import { root } from './root.ts'

const getOptions = (input: string, outputFile: string, external: string[] = []): RollupOptions => {
  return {
    input,
    preserveEntrySignatures: 'strict',
    treeshake: {
      propertyReadSideEffects: false,
    },
    output: {
      file: outputFile,
      format: 'es',
      freeze: false,
      generatedCode: {
        constBindings: true,
        objectShorthand: true,
      },
    },
    external,
    plugins: [
      babel({
        babelHelpers: 'bundled',
        extensions: ['.js', '.jsx', '.ts', '.tsx'],
        presets: [pluginTypeScript],
      }),
      nodeResolve(),
    ],
  }
}

const bundle = async (options: RollupOptions): Promise<readonly string[]> => {
  const input = await rollup(options)
  // @ts-ignore
  const { output } = await input.write(options.output)
  await input.close()
  const moduleIds: string[] = []
  for (const item of output) {
    if (item.type === 'chunk') {
      for (const [moduleId, renderedModule] of Object.entries(item.modules)) {
        if (renderedModule.renderedLength > 0) {
          moduleIds.push(moduleId)
        }
      }
    }
  }
  return moduleIds
}

/**
 * Bundles the worker and returns the ids of all modules whose code ended up in the output.
 */
export const bundleDebugViewJs = async (): Promise<readonly string[]> => {
  const options = getOptions(
    join(root, 'packages/chat-storage-worker/src/chatStorageWorkerMain.ts'),
    join(root, '.tmp/dist-chat-storage-worker/dist/chatStorageWorkerMain.js'),
    ['ws', 'electron'],
  )
  return bundle(options)
}
