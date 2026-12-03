import type { ChatViewEventSimple } from '../ChatViewEventSimple/ChatViewEventSimple.ts'

export type ListChatViewEventsSuccess<Event> = {
  readonly type: 'success'
  readonly events: readonly Event[]
}

export type ListChatViewEventsError = {
  readonly type: 'error'
  readonly error: unknown
}

export type ListChatViewEventsNotSupported = {
  readonly type: 'not-supported'
}

export type ListChatViewEventsResult<Event = ChatViewEventSimple> =
  | ListChatViewEventsSuccess<Event>
  | ListChatViewEventsError
  | ListChatViewEventsNotSupported
