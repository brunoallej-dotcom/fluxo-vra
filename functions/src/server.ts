import { readFileSync } from 'node:fs';
import { createServer, type IncomingMessage } from 'node:http';
import { initializeApp } from 'firebase-admin/app';
import type { Firestore } from 'firebase-admin/firestore';
import { applyServerDefaults } from './config.js';
import { handleBrforms, maxBodyBytes, type BrformsDeps } from './handler.js';
import { brformsDependencies, responseHeaders } from './runtime.js';

export function parseEnvironment(text: string, env: NodeJS.ProcessEnv): void {
  for (const [index, line] of text.split(/\r?\n/).entries()) {
    if (!line.trim() || line.trimStart().startsWith('#')) continue;
    const separator = line.indexOf('=');
    const name = line.slice(0, separator);
    if (separator < 1 || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(name) || line.includes('\0')) {
      throw new Error(`Invalid ENV_FILE at line ${index + 1}`);
    }
    // Keep the rest literal, including quotes, spaces, '#' and additional '=' signs.
    if (env[name] === undefined) env[name] = line.slice(separator + 1);
  }
}

export function loadServerEnvironment(env: NodeJS.ProcessEnv): void {
  if (env.ENV_FILE === undefined) return;
  let text: string;
  try {
    text = readFileSync(env.ENV_FILE, 'utf8');
  } catch {
    throw new Error('Cannot read ENV_FILE');
  }
  parseEnvironment(text, env);
}

export function serverHost(host: string = '127.0.0.1'): string {
  if (!host.trim()) throw new Error('Invalid HOST');
  return host;
}

export function serverDependencies(firestore?: () => Firestore): BrformsDeps {
  applyServerDefaults();
  return brformsDependencies(entry => process.stdout.write(JSON.stringify(entry) + '\n'), firestore);
}

async function readBody(req: IncomingMessage): Promise<Buffer | null> {
  const chunks: Buffer[] = [];
  let bytes = 0;
  // Keep the socket writable for the 413 even when the upload is still in progress.
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    bytes += chunk.length;
    if (bytes > maxBodyBytes) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, bytes);
}

export function createBrformsServer(deps: BrformsDeps) {
  const pending = new Set<Promise<void>>();
  let closing: Promise<void> | undefined;
  const server = createServer({
    requestTimeout: 10_000, headersTimeout: 10_000, connectionsCheckingInterval: 1_000,
    keepAliveTimeout: 2_000,
  }, (req, res) => {
    const respond = (status: number) => {
      if (!req.complete || closing) res.shouldKeepAlive = false;
      res.writeHead(status, responseHeaders).end();
    };
    if (closing || pending.size >= 8) {
      respond(503);
      return;
    }

    // Match the literal request target, without normalizing dot segments or slashes.
    const target = req.url ?? '';
    const separator = target.indexOf('?');
    const path = separator < 0 ? target : target.slice(0, separator);
    const tokens = new URLSearchParams(separator < 0 ? '' : target.slice(separator + 1)).getAll('token');
    const task = handleBrforms({
      method: req.method ?? '',
      path: path === '/brforms' ? '/brformsWebhook' : '',
      query: { token: tokens.length === 1 ? tokens[0] : undefined },
      rawBody: () => readBody(req),
    }, deps).then(respond).finally(() => pending.delete(task));
    pending.add(task);
  });

  // A client can disconnect while Firestore is still committing its transaction.
  function close(): Promise<void> {
    closing ??= Promise.all([
      new Promise<void>(resolve => server.close(() => resolve())),
      ...pending,
    ]).then(() => {});
    return closing;
  }
  return { server, close };
}

if (import.meta.main) {
  loadServerEnvironment(process.env);
  const host = serverHost(process.env.HOST);
  initializeApp();
  const { server, close } = createBrformsServer(serverDependencies());
  const port = Number(process.env.PORT || 8787);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid PORT');
  server.listen(port, host);

  const shutdown = () => {
    setTimeout(() => process.exit(1), 10_000).unref();
    void close().then(() => process.exit(0));
  };
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
}
