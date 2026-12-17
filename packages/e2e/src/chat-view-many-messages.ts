import type { Test } from '@lvce-editor/test-with-playwright'

export const name = 'chat-view-many-messages'

// This scenario needs a chat UI and response provider in the same editor fixture.
export const skip = 1

export const test: Test = async ({ Chat, Command, expect, FileSystem, Locator }) => {
  // arrange
  const tmpDir = await FileSystem.getTmpDir()
  // eslint-disable-next-line e2e/prefer-typed-api -- pinned @lvce-editor/test-with-playwright has no typed Workspace.setUri
  await Command.execute('Workspace.setUri', tmpDir)
  await Chat.show()
  await Chat.reset()

  // act
  const messages = Locator('.ChatMessages .Message')
  for (let i = 0; i < 20; i++) {
    await Chat.handleInput('hello from e2e')
    await Chat.handleSubmit()
  }

  // assert
  await expect(messages).toHaveCount(40)
}
