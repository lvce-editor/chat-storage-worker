import type { ChatSession } from '../ChatSession/ChatSession.ts'
import type { ChatSessionStorage } from '../ChatSessionStorageTypes/ChatSessionStorageTypes.ts'
import type { ChatViewEvent } from '../ChatViewEvent/ChatViewEvent.ts'

const now = (): string => {
  return new Date().toISOString()
}

const isSameMessage = (a: Readonly<ChatSession['messages'][number]>, b: Readonly<ChatSession['messages'][number]>): boolean => {
  return (
    a.id === b.id &&
    a.inProgress === b.inProgress &&
    a.role === b.role &&
    a.text === b.text &&
    a.time === b.time &&
    JSON.stringify(a.toolCalls || []) === JSON.stringify(b.toolCalls || [])
  )
}

const canAppendMessages = (
  previousMessages: readonly ChatSession['messages'][number][],
  nextMessages: readonly ChatSession['messages'][number][],
): boolean => {
  if (nextMessages.length < previousMessages.length) {
    return false
  }
  return previousMessages.every((message, index) => isSameMessage(message, nextMessages[index]))
}

const canUpdateMessages = (
  previousMessages: readonly ChatSession['messages'][number][],
  nextMessages: readonly ChatSession['messages'][number][],
): boolean => {
  if (previousMessages.length !== nextMessages.length) {
    return false
  }
  for (let i = 0; i < previousMessages.length; i += 1) {
    const previous = previousMessages[i]
    const next = nextMessages[i]
    if (previous.id !== next.id || previous.role !== next.role) {
      return false
    }
  }
  return true
}

const getMutationEvents = (previous: ChatSession | undefined, next: ChatSession): readonly ChatViewEvent[] => {
  const timestamp = now()
  const events: ChatViewEvent[] = []
  if (!previous) {
    events.push({
      sessionId: next.id,
      timestamp,
      title: next.title,
      type: 'chat-session-created',
    })
    for (const message of next.messages) {
      events.push({
        message,
        sessionId: next.id,
        timestamp,
        type: 'chat-message-added',
      })
    }
    return events
  }
  if (previous.title !== next.title) {
    events.push({
      sessionId: next.id,
      timestamp,
      title: next.title,
      type: 'chat-session-title-updated',
    })
  }
  if (canAppendMessages(previous.messages, next.messages)) {
    for (let i = previous.messages.length; i < next.messages.length; i += 1) {
      events.push({
        message: next.messages[i],
        sessionId: next.id,
        timestamp,
        type: 'chat-message-added',
      })
    }
    return events
  }
  if (canUpdateMessages(previous.messages, next.messages)) {
    for (let i = 0; i < previous.messages.length; i += 1) {
      const previousMessage = previous.messages[i]
      const nextMessage = next.messages[i]
      if (!isSameMessage(previousMessage, nextMessage)) {
        events.push({
          inProgress: nextMessage.inProgress,
          messageId: nextMessage.id,
          sessionId: next.id,
          text: nextMessage.text,
          time: nextMessage.time,
          timestamp,
          toolCalls: nextMessage.toolCalls,
          type: 'chat-message-updated',
        })
      }
    }
    return events
  }
  events.push({
    messages: [...next.messages],
    sessionId: next.id,
    timestamp,
    type: 'chat-session-messages-replaced',
  })
  return events
}

interface ReplayState {
  readonly deleted: boolean
  readonly messages: readonly ChatSession['messages'][number][]
  readonly title: string
}

const getUpdatedMessage = (
  message: Readonly<ChatSession['messages'][number]>,
  event: Extract<ChatViewEvent, { type: 'chat-message-updated' }>,
): ChatSession['messages'][number] => {
  if (message.id !== event.messageId) {
    return message
  }
  return {
    ...message,
    ...(event.inProgress !== undefined && {
      inProgress: event.inProgress,
    }),
    text: event.text,
    time: event.time,
    ...(event.toolCalls !== undefined && {
      toolCalls: event.toolCalls,
    }),
  }
}

const applyReplayEvent = (state: ReplayState, event: ChatViewEvent): ReplayState => {
  switch (event.type) {
    case 'chat-attachment-added':
    case 'event-stream-finished':
    case 'handle-input':
    case 'handle-submit':
    case 'sse-response-completed':
    case 'sse-response-part':
      break
    case 'chat-message-added':
      return {
        ...state,
        messages: [...state.messages, event.message],
      }
    case 'chat-message-updated':
      return {
        ...state,
        messages: state.messages.map((message) => getUpdatedMessage(message, event)),
      }
    case 'chat-session-created':
      return {
        ...state,
        deleted: false,
        title: event.title,
      }
    case 'chat-session-deleted':
      return {
        ...state,
        deleted: true,
      }
    case 'chat-session-messages-replaced':
      return {
        ...state,
        messages: [...event.messages],
      }
    case 'chat-session-title-updated':
      return {
        ...state,
        title: event.title,
      }
  }
  return state
}

const replaySession = (id: string, title: string | undefined, events: readonly ChatViewEvent[]): ChatSession | undefined => {
  let state: ReplayState = {
    deleted: false,
    messages: [],
    title: title || '',
  }
  for (const event of events) {
    if (event.sessionId !== id) {
      continue
    }
    state = applyReplayEvent(state, event)
  }
  if (state.deleted || !state.title) {
    return undefined
  }
  return {
    id,
    messages: state.messages,
    title: state.title,
  }
}

export class InMemoryChatSessionStorage implements ChatSessionStorage {
  private readonly events: ChatViewEvent[] = []
  private readonly summaries = new Map<string, string>()

  async appendEvent(event: ChatViewEvent): Promise<void> {
    this.events.push(event)
    if (event.type === 'chat-session-created' || event.type === 'chat-session-title-updated') {
      this.summaries.set(event.sessionId, event.title)
      return
    }
    if (event.type === 'chat-session-deleted') {
      this.summaries.delete(event.sessionId)
    }
  }

  async clear(): Promise<void> {
    this.events.length = 0
    this.summaries.clear()
  }

  async deleteSession(id: string): Promise<void> {
    this.summaries.delete(id)
    for (let index = this.events.length - 1; index >= 0; index -= 1) {
      if (this.events[index].sessionId === id) {
        this.events.splice(index, 1)
      }
    }
  }

  async getEvents(sessionId?: string): Promise<readonly ChatViewEvent[]> {
    if (!sessionId) {
      return [...this.events]
    }
    return this.events.filter((event) => event.sessionId === sessionId)
  }

  async getSession(id: string): Promise<ChatSession | undefined> {
    return replaySession(id, this.summaries.get(id), this.events)
  }

  async listSessions(): Promise<readonly ChatSession[]> {
    const ids = new Set<string>(this.summaries.keys())
    for (const event of this.events) {
      ids.add(event.sessionId)
    }
    const sessions: ChatSession[] = []
    for (const id of ids) {
      const session = replaySession(id, this.summaries.get(id), this.events)
      if (!session) {
        continue
      }
      sessions.push(session)
    }
    return sessions
  }

  async setSession(session: ChatSession): Promise<void> {
    const previous = await this.getSession(session.id)
    const events = getMutationEvents(previous, session)
    for (const event of events) {
      await this.appendEvent(event)
    }
    this.summaries.set(session.id, session.title)
  }
}
