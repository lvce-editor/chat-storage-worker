import { getIndexedDbSupportOverride } from '../IndexedDbSupportOverride/IndexedDbSupportOverride.ts'

export const isIndexedDbSupported = (indexedDbSupportOverride?: boolean): boolean => {
  if (typeof indexedDbSupportOverride === 'boolean') {
    return indexedDbSupportOverride
  }
  const override = getIndexedDbSupportOverride()
  if (typeof override === 'boolean') {
    return override
  }
  // indexedDB is typed as always present but is missing in some runtimes (e.g. Node).
  const { indexedDB } = globalThis as { readonly indexedDB?: IDBFactory | null }
  return indexedDB != undefined
}
