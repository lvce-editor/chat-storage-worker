import * as RpcRegistry from '@lvce-editor/rpc-registry'
import type { SessionListener } from '../ChatSessionStorageTypes/ChatSessionStorageTypes.ts'

export const notifySessionListener = async (listener: SessionListener): Promise<void> => {
  // RpcRegistry.get is typed non-null but returns undefined for unknown ids.
  const rpc = RpcRegistry.get(listener.rpcId) as ReturnType<typeof RpcRegistry.get> | undefined
  if (!rpc) {
    return
  }
  await rpc.invoke('handleChatStorageUpdate', listener.uid, listener.sessionId)
}
