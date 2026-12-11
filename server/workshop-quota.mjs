import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { tmpdir } from 'node:os';
import { existsSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';

function codexExecutable() {
    if (process.env.SULLY_CODEX_CLI) return process.env.SULLY_CODEX_CLI;
    if (process.platform !== 'win32') return 'codex';
    const found = (process.env.PATH || '').split(path.delimiter).map(dir => path.join(dir, 'codex.exe')).find(existsSync);
    if (found) return found;
    const root = path.join(process.env.LOCALAPPDATA || '', 'OpenAI', 'Codex', 'bin');
    try {
        return readdirSync(root, { withFileTypes: true }).filter(e => e.isDirectory()).map(e => path.join(root, e.name, 'codex.exe'))
            .filter(existsSync).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0] || 'codex.exe';
    } catch { return 'codex.exe'; }
}

function codexRateLimitError(error) {
    const message = error?.message || '';
    if (error?.code === 'bridge_closed' || error?.code === 'bridge_unavailable') return 'bridge_unavailable';
    if (error?.code === 'missing') return 'cli_not_found';
    if (error?.code === 'cli_timeout') return 'timeout';
    if (error?.rpcCode === -32601 || /(?:unknown|unrecognized|unsupported|no such) (?:method|variant)|method (?:not found|not supported)/i.test(message)) return 'method_unsupported';
    if (/chatgpt authentication required|(?:api[ -]?key|auth(?:entication)? mode).*not supported/i.test(message)) return 'unsupported_auth_mode';
    if (error?.code === 'login_required' || /account authentication required|not logged in|unauthenticated|\b401\b/i.test(message)) return 'not_logged_in';
    return 'unknown';
}

function normalizeCodexRateLimits(result) {
    const bucket = result?.rateLimitsByLimitId?.codex ?? result?.rateLimits;
    if (!bucket || typeof bucket !== 'object') throw new Error('Missing Codex rate-limit snapshot');
    return [bucket.primary, bucket.secondary].flatMap(window => {
        if (!Number.isFinite(window?.usedPercent)) return [];
        const { windowDurationMins, resetsAt } = window;
        const resetTime = resetsAt > 1e12 ? resetsAt : resetsAt * 1000;
        return [{ remainingPercent: Math.max(0, Math.min(100, 100 - window.usedPercent)),
            windowDurationMins: Number.isFinite(windowDurationMins) && windowDurationMins > 0 ? windowDurationMins : null,
            resetsAtMs: Number.isFinite(resetsAt) && resetsAt > 0 && resetTime <= 8.64e15 ? resetTime : null }];
    });
}

function isLoopback(address = '') {
    return address === '127.0.0.1' || address === '::1' || address === '::ffff:127.0.0.1';
}
function isLocalRequest(req) {
    if (!isLoopback(req.socket.remoteAddress) || req.headers['x-sully-workshop'] !== '1') return false;
    try {
        if (typeof req.headers.host !== 'string' || !/^(?:127\.0\.0\.1|localhost|\[::1\])(?::\d{1,5})?$/i.test(req.headers.host)) return false;
        const host = new URL(`http://${req.headers.host}`);
        if (!['127.0.0.1', 'localhost', '[::1]'].includes(host.hostname)) return false;
        if (req.headers.origin && req.headers.origin !== `${req.socket.encrypted ? 'https' : 'http'}://${req.headers.host}`) return false;
        return !req.headers['sec-fetch-site'] || req.headers['sec-fetch-site'] === 'same-origin';
    } catch { return false; }
}

function readQuota() {
    return new Promise((resolve, reject) => {
        const env = { ...process.env };
        for (const key of ['OPENAI_API_KEY', 'ANTHROPIC_API_KEY', 'GEMINI_API_KEY', 'GOOGLE_API_KEY']) delete env[key];
        const child = spawn(codexExecutable(), ['app-server'], { cwd: tmpdir(), env, windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
        const lines = createInterface({ input: child.stdout });
        let finished = false;
        const finish = (error, windows) => {
            if (finished) return;
            finished = true;
            clearTimeout(timer);
            lines.close();
            child.stdin.end();
            child.kill();
            if (error) reject(error); else resolve(windows);
        };
        const timer = setTimeout(() => finish({ code: 'cli_timeout' }), 10000);
        const send = value => child.stdin.write(JSON.stringify(value) + '\n');
        child.once('error', error => finish({ code: error.code === 'ENOENT' ? 'missing' : 'unknown' }));
        child.once('exit', () => finish({ code: 'unknown' }));
        child.stdin.on('error', () => finish({ code: 'unknown' }));
        lines.on('line', line => {
            let packet;
            try { packet = JSON.parse(line); } catch { return; }
            if (packet.id !== 1 && packet.id !== 2) return;
            if (packet.error) { finish({ rpcCode: packet.error.code, message: packet.error.message }); return; }
            if (packet.id === 1) {
                send({ method: 'initialized' });
                send({ id: 2, method: 'account/rateLimits/read', params: {} });
            } else {
                try { finish(null, normalizeCodexRateLimits(packet.result)); } catch (error) { finish(error); }
            }
        });
        child.once('spawn', () => send({ id: 1, method: 'initialize', params: { clientInfo: { name: 'sully_workshop', version: '1' } } }));
    });
}

let pending;
async function workshopQuota(req, res) {
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store');
    if (req.method !== 'GET' || req.url !== '/' || !isLocalRequest(req)) {
        res.statusCode = 403;
        res.end(JSON.stringify({ error: 'bridge_unavailable' }));
        return;
    }
    try {
        pending ??= readQuota().finally(() => { pending = undefined; });
        res.end(JSON.stringify({ windows: await pending }));
    } catch (error) {
        res.statusCode = 503;
        res.end(JSON.stringify({ error: codexRateLimitError(error) }));
    }
}
export { workshopQuota };
