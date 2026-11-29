import { spawn } from 'node:child_process';
import { EventEmitter, once } from 'node:events';
import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

export async function openChromium() {
  const paths = [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA]
    .filter(Boolean)
    .flatMap((root) => [join(root, 'Google', 'Chrome', 'Application', 'chrome.exe'), join(root, 'Microsoft', 'Edge', 'Application', 'msedge.exe')]);
  const executable = process.env.CHROME_PATH || paths.find(existsSync) || 'chromium';
  const profile = await mkdtemp(join(tmpdir(), 'response-lab-'));
  const processHandle = spawn(executable, [
    '--headless=new', '--remote-debugging-port=0', '--no-first-run', '--no-default-browser-check',
    '--disable-background-networking', '--disable-extensions', '--force-color-profile=srgb',
    `--user-data-dir=${profile}`, 'about:blank',
  ], { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
  const closed = new Promise((resolve) => processHandle.once('close', resolve));
  let socket;
  const events = new EventEmitter();
  const pending = new Map();
  let nextId = 0;

  function send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = ++nextId;
      const timeout = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`Browser command timed out: ${method}`));
      }, 8000).unref();
      pending.set(id, (message) => {
        clearTimeout(timeout);
        if (message.error) reject(new Error(`${method}: ${message.error.message}`));
        else resolve(message.result);
      });
      socket.send(JSON.stringify({ id, method, params }));
    });
  }

  async function close() {
    if (socket?.readyState === WebSocket.OPEN) {
      await Promise.race([send('Browser.close').catch(() => {}), closed, delay(1500, undefined, { ref: false })]);
    }
    if (processHandle.exitCode === null) processHandle.kill();
    await closed;
    socket?.close();
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 250 });
  }

  try {
    const endpoint = await new Promise((resolve, reject) => {
      let output = '';
      const timeout = setTimeout(() => reject(new Error(`Could not start ${executable}: ${output.trim()}`)), 10000).unref();
      processHandle.on('error', (error) => {
        clearTimeout(timeout);
        reject(new Error(`Cannot launch ${executable}. Set CHROME_PATH to a Chromium browser.`, { cause: error }));
      });
      processHandle.once('exit', (code) => {
        clearTimeout(timeout);
        reject(new Error(`Chromium exited with code ${code}: ${output.trim()}`));
      });
      processHandle.stderr.on('data', (chunk) => {
        output = (output + chunk).slice(-4000);
        const listening = output.match(/DevTools listening on (ws:\/\/\S+)/);
        if (!listening) return;
        clearTimeout(timeout);
        resolve(listening[1]);
      });
    });
    const tabs = await fetch(new URL('/json/list', endpoint.replace('ws:', 'http:')), { signal: AbortSignal.timeout(5000) }).then((response) => response.json());
    socket = new WebSocket(tabs.find((tab) => tab.type === 'page').webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      socket.addEventListener('open', resolve, { once: true });
      socket.addEventListener('error', () => reject(new Error('Could not connect to Chromium.')), { once: true });
    });
    socket.addEventListener('message', ({ data }) => {
      const message = JSON.parse(data);
      if (message.id) {
        pending.get(message.id)?.(message);
        pending.delete(message.id);
      } else if (message.method) {
        events.emit(message.method, message.params);
      }
    });
    socket.addEventListener('close', () => {
      for (const finish of pending.values()) finish({ error: { message: 'Chromium connection closed.' } });
      pending.clear();
    });
    await Promise.all([send('Page.enable'), send('Runtime.enable')]);
    return {
      send,
      close,
      events,
      async viewport(width, height, deviceScaleFactor = 1) {
        await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor, mobile: false });
      },
      async navigate(url) {
        const loaded = once(events, 'Page.loadEventFired', { signal: AbortSignal.timeout(8000) });
        const [{ errorText }] = await Promise.all([send('Page.navigate', { url }), loaded]);
        if (errorText) throw new Error(`Could not load ${url}: ${errorText}`);
      },
      async evaluate(expression) {
        const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
        if (exceptionDetails) throw new Error(exceptionDetails.exception?.description || exceptionDetails.text);
        return result.value;
      },
    };
  } catch (error) {
    await close();
    throw error;
  }
}
