import * as RpcRegistry from '@lvce-editor/rpc-registry'

export const assertRpcAvailable = (rpcId: number): void => {
  // RpcRegistry.get is typed non-null but returns undefined for unknown ids.
  const rpc = RpcRegistry.get(rpcId) as ReturnType<typeof RpcRegistry.get> | undefined
  if (!rpc) {
    throw new Error(`No rpc with id ${rpcId} was found`)
  }
}
