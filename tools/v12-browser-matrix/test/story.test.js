/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from 'vitest';
import { collectErrors } from '../src/story.js';

/** A page that records its handlers, so a test can fire a console message. */
function fakePage() {
  const handlers = {};
  return {
    handlers,
    on(name, fn) {
      handlers[name] = fn;
    },
  };
}

const message = (type, text) => ({ type: () => type, text: () => text });

describe('collectErrors', () => {
  it('keeps a console error and an uncaught page error', () => {
    const page = fakePage();
    const errors = collectErrors(page);
    page.handlers.console(message('error', 'TypeError: x is not a function'));
    page.handlers.pageerror(new Error('boom'));
    expect(errors).toEqual([
      'console: TypeError: x is not a function',
      'page: boom',
    ]);
  });

  it('ignores a console message that is not an error', () => {
    const page = fakePage();
    const errors = collectErrors(page);
    page.handlers.console(message('warning', 'a warning'));
    page.handlers.console(message('log', 'a log'));
    expect(errors).toEqual([]);
  });

  it("does not count Firefox's note that navigation cut a stream off", () => {
    const page = fakePage();
    const errors = collectErrors(page);
    page.handlers.console(
      message(
        'error',
        '[JavaScript Error: "The connection to http://localhost:6018/events was interrupted while the page was loading." {file: "http://localhost:6018/sb-preview/runtime.js" line: 204869}]'
      )
    );
    expect(errors).toEqual([]);
  });

  it("does not count the dev server's refused live-reload socket", () => {
    const page = fakePage();
    const errors = collectErrors(page);
    const url =
      'ws://localhost:6018/storybook-server-channel?token=3099c6b6&page=preview';
    // Chromium and WebKit
    page.handlers.console(
      message(
        'error',
        `WebSocket connection to '${url}' failed: Error during WebSocket handshake: Unexpected response code: 403`
      )
    );
    // Firefox
    page.handlers.console(
      message(
        'error',
        `[JavaScript Error: "Firefox can\u2019t establish a connection to the server at ${url}." {file: "http://localhost:6018/sb-preview/runtime.js" line: 1}]`
      )
    );
    expect(errors).toEqual([]);
  });

  it('still counts a socket failure to any other address', () => {
    const page = fakePage();
    const errors = collectErrors(page);
    page.handlers.console(
      message(
        'error',
        "WebSocket connection to 'ws://localhost:6018/another-channel' failed: Error"
      )
    );
    page.handlers.console(
      message(
        'error',
        'TypeError: cannot read the storybook-server-channel of undefined'
      )
    );
    expect(errors).toHaveLength(2);
  });

  it('still counts a secure socket and a longer channel name', () => {
    const page = fakePage();
    const errors = collectErrors(page);
    page.handlers.console(
      message(
        'error',
        "WebSocket connection to 'wss://localhost:6018/storybook-server-channel' failed: Error"
      )
    );
    page.handlers.console(
      message(
        'error',
        "WebSocket connection to 'ws://localhost:6018/storybook-server-channel-two' failed: Error"
      )
    );
    expect(errors).toHaveLength(2);
  });

  it('still counts a page error that names the socket', () => {
    const page = fakePage();
    const errors = collectErrors(page);
    page.handlers.pageerror(
      new Error(
        "WebSocket connection to 'ws://localhost:6018/storybook-server-channel' failed"
      )
    );
    expect(errors).toHaveLength(1);
  });

  it('still counts a different connection error', () => {
    const page = fakePage();
    const errors = collectErrors(page);
    page.handlers.console(
      message('error', 'Failed to load resource: net::ERR_CONNECTION_REFUSED')
    );
    expect(errors).toHaveLength(1);
  });
});
