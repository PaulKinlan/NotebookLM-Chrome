/**
 * Chat E2E Tests
 *
 * Tests for the LLM chat functionality including sending messages,
 * receiving responses, and verifying the chat UI interactions.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import {
  launchWithExtension,
  getSidepanelPage,
  waitForElement,
  cleanupBrowser,
} from './setup';

describe('Chat', () => {
  let browser: Awaited<ReturnType<typeof launchWithExtension>>;

  beforeAll(async () => {
    browser = await launchWithExtension();
  });

  afterAll(async () => {
    await cleanupBrowser(browser);
  });

  describe('Chat UI', () => {
    it('should display chat input', async () => {
      const page = await getSidepanelPage(browser);

      // Navigate to chat tab
      await page.click('[data-tab="chat"]');
      await waitForElement(page, '#query-input');

      const queryInput = await page.$('#query-input');
      expect(queryInput).toBeTruthy();
    });

    it('should display send button', async () => {
      const page = await getSidepanelPage(browser);

      await page.click('[data-tab="chat"]');
      await waitForElement(page, '#query-btn');

      const queryBtn = await page.$('#query-btn');
      expect(queryBtn).toBeTruthy();
    });

    it('should display chat messages container', async () => {
      const page = await getSidepanelPage(browser);

      await page.click('[data-tab="chat"]');
      await waitForElement(page, '#chat-messages');

      const chatMessages = await page.$('#chat-messages');
      expect(chatMessages).toBeTruthy();
    });
  });

  describe('Chat Interaction', () => {
    it('should type a message in the chat input', async () => {
      const page = await getSidepanelPage(browser);

      await page.click('[data-tab="chat"]');
      await waitForElement(page, '#query-input');

      // Type a message
      await page.type('#query-input', 'Hello, this is a test message');

      // Verify the input has the message
      const inputValue = await page.$eval('#query-input',
        (el) => (el as HTMLInputElement).value
      );
      expect(inputValue).toBe('Hello, this is a test message');
    });

    it('should clear input and attempt to send message', async () => {
      const page = await getSidepanelPage(browser);

      await page.click('[data-tab="chat"]');
      await waitForElement(page, '#query-input');

      // Clear any existing messages
      const hasClearBtn = await page.$('#clear-chat-btn');
      if (hasClearBtn) {
        await page.click('#clear-chat-btn');
        await new Promise(resolve => setTimeout(resolve, 200));
      }

      // Type and send a message (this should work even without sources now)
      await page.type('#query-input', 'Hello!');
      await page.click('#query-btn');

      // Wait a moment for the input to be cleared
      await new Promise(resolve => setTimeout(resolve, 200));

      // Verify input was cleared (happens immediately when chat starts)
      const inputValue = await page.$eval('#query-input',
        (el) => (el as HTMLInputElement).value
      );
      // Input should be cleared either by successful send or by error handling
      expect(inputValue).toBe('');
    });
  });

  describe('Chat Response', () => {
    it('should attempt to send chat message', async () => {
      const page = await getSidepanelPage(browser);

      await page.click('[data-tab="chat"]');
      await waitForElement(page, '#query-input');

      // Clear any existing messages
      const hasClearBtn = await page.$('#clear-chat-btn');
      if (hasClearBtn) {
        await page.click('#clear-chat-btn');
        await new Promise(resolve => setTimeout(resolve, 500));
      }

      // Type and send a message
      await page.type('#query-input', 'Test message');
      await page.click('#query-btn');

      // Wait a moment for the input to be cleared
      await new Promise(resolve => setTimeout(resolve, 500));

      // Verify input was cleared
      const inputValueAfter = await page.$eval('#query-input',
        (el) => (el as HTMLInputElement).value
      );
      expect(inputValueAfter).toBe('');

      // Note: With fresh profile and no AI config, the chat will fail
      // but the UI should have responded by clearing the input
    });
  });

  describe('Chat Status', () => {
    it('shows the submitted question in chat history', async () => {
      const page = await getSidepanelPage(browser);
      await page.click('[data-tab="chat"]');
      await waitForElement(page, '#query-input');

      const question = 'Which sources are available?';
      await page.type('#query-input', question);
      await page.click('#query-btn');
      await page.waitForFunction((text) =>
        Array.from(document.querySelectorAll('#chat-messages .user')).at(-1)?.textContent?.includes(text),
      {}, question);
      const questions = await page.$$eval('#chat-messages .user .chat-message-content',
        nodes => nodes.map(node => node.textContent?.trim()));
      expect(questions.at(-1)).toBe(question);
    });

    it('reports a new error in chat when no AI provider is configured', async () => {
      const page = await getSidepanelPage(browser);
      await page.click('[data-tab="chat"]');
      await waitForElement(page, '#query-input');

      const selector = '#chat-messages .assistant .chat-message-content';
      const before = await page.$$eval(selector, nodes => nodes.length);
      await page.type('#query-input', 'Test query');
      await page.click('#query-btn');

      await page.waitForFunction((query, count) =>
        Array.from(document.querySelectorAll(query)).slice(count).some(node => node.textContent?.trim()),
      {}, selector, before);
      const response = await page.$$eval(selector, nodes => nodes.at(-1)?.textContent);
      expect(response).toContain('Sorry, I encountered an error:');
    });
  });
});
