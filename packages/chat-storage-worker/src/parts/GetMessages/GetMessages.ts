import type { ChatMessageAddedEvent, ChatViewEvent } from '../ChatViewEvent/ChatViewEvent.ts'
import {
  chatSessionStorageDatabaseName,
  chatSessionStorageDatabaseVersion,
  chatSessionStorageEventStoreName,
  chatSessionStorageSessionIdIndexName,
} from '../ChatSessionStorageConfig/ChatSessionStorageConfig.ts'
import { getPartialMessage } from '../ChatSessionStorageState/ChatSessionStorageState.ts'
import { openDatabase } from '../OpenDatabase/OpenDatabase.ts'

interface MessageEvent {
  readonly message: ChatMessageAddedEvent['message']
  readonly timestamp: string
  readonly type: 'chat-message-added'
}

const isMessageEvent = (event: ChatViewEvent): boolean => {
  return event.type === 'chat-message-added' || event.type === 'chat-message-updated' || event.type === 'chat-session-messages-replaced'
}

const toMessages = (events: readonly ChatViewEvent[]): readonly MessageEvent[] => {
  const messages: MessageEvent[] = []
  for (const event of events) {
    if (event.type === 'chat-message-added') {
      messages.push({
        message: event.message,
        timestamp: event.timestamp,
        type: 'chat-message-added',
      })
      continue
    }
    if (event.type === 'chat-message-updated') {
      // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- events are read back from IndexedDB and may lack a message
      const existingIndex = messages.findIndex((messageEvent) => messageEvent.message?.id === event.messageId)
      if (existingIndex === -1) {
        continue
      }
      messages[existingIndex] = {
        message: {
          ...messages[existingIndex].message,
          ...(event.inProgress !== undefined && {
            inProgress: event.inProgress,
          }),
          text: event.text,
          time: event.time,
          ...(event.toolCalls !== undefined && {
            toolCalls: event.toolCalls,
          }),
        },
        timestamp: event.timestamp,
        type: 'chat-message-added',
      }
      continue
    }
    if (event.type !== 'chat-session-messages-replaced') {
      continue
    }

    messages.length = 0
    messages.push(
      ...event.messages.map(
        (message): MessageEvent => ({
          message,
          timestamp: event.timestamp,
          type: 'chat-message-added',
        }),
      ),
    )
  }
  return messages
}

const mergePartialMessage = (messages: readonly MessageEvent[], sessionId: string): readonly MessageEvent[] => {
  const partialMessage = getPartialMessage(sessionId)
  if (!partialMessage) {
    return messages
  }
  const partialEvent: MessageEvent = {
    message: partialMessage,
    timestamp: partialMessage.time,
    type: 'chat-message-added',
  }
  // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- events are read back from IndexedDB and may lack a message
  const existingIndex = messages.findIndex((event) => event.message?.id === partialMessage.id)
  if (existingIndex === -1) {
    return [...messages, partialEvent]
  }
  return messages.map((event, index) => {
    if (index !== existingIndex) {
      return event
    }
    return partialEvent
  })
}

const isMissingStoreError = (error: unknown): boolean => {
  return typeof error === 'object' && error !== null && 'name' in error && error.name === 'NotFoundError'
}

const getPersistedMessages = async (sessionId: string): Promise<readonly MessageEvent[]> => {
  const database = await openDatabase(chatSessionStorageDatabaseName, chatSessionStorageDatabaseVersion)
  try {
    const t = database.transaction(chatSessionStorageEventStoreName, 'readonly')
    const store = t.objectStore(chatSessionStorageEventStoreName)
    const index = store.index(chatSessionStorageSessionIdIndexName)
    const events: readonly ChatViewEvent[] = await index.getAll(sessionId)
    const messageEvents = events.filter(isMessageEvent)
    return toMessages(messageEvents)
  } catch (error) {
    if (isMissingStoreError(error)) {
      return []
    }
    throw error
  } finally {
    database.close()
  }
}

export const getMessages = async (sessionId: string): Promise<readonly MessageEvent[]> => {
  if (!sessionId) {
    throw new Error(`session id is required`)
  }
  const messages = await getPersistedMessages(sessionId)
  return mergePartialMessage(messages, sessionId)
}
