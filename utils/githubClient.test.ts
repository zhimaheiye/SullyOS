import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';

import { setBuiltInPublicProxyUrl } from './proxyWorker';
import {
    describeGithubUploadTransportFailure,
    downloadBackup,
    listBackups,
    readResponseArrayBuffer,
    shouldUseGithubProxy,
    uploadBackup,
} from './githubClient';
import { consumeTaskTrace, STEP_TRACE_KINDS } from './taskTrace';

// 中断留痕：只有走不到收尾时才该留下。测试里在请求发出的那一刻读，等同于「这时页面没了」。
const UPLOAD_TRACE = STEP_TRACE_KINDS.find(kind => kind.key.includes('cloud_upload'))!;
const DOWNLOAD_TRACE = STEP_TRACE_KINDS.find(kind => kind.key.includes('cloud_download'))!;
const traceNow = (key: string) => JSON.parse(localStorage.getItem(key) || 'null');

afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe('GitHub 备份代理安全默认', () => {
    const base = {
        enabled: true,
        webdavUrl: '',
        username: '',
        password: '',
        remotePath: '/',
    };

    it('新用户与缺少代理字段的旧配置默认直连', () => {
        expect(shouldUseGithubProxy(base)).toBe(false);
    });

    it('旧版默认写入的 true 没有新版确认标记时仍然直连', () => {
        expect(shouldUseGithubProxy({ ...base, githubUseProxy: true })).toBe(false);
    });

    it('只有用户在新版说明下明确开启后才走中转', () => {
        expect(shouldUseGithubProxy({
            ...base,
            githubUseProxy: true,
            githubProxyConsentVersion: 1,
        })).toBe(true);
    });

    it('明确关闭始终直连', () => {
        expect(shouldUseGithubProxy({
            ...base,
            githubUseProxy: false,
            githubProxyConsentVersion: 1,
        })).toBe(false);
    });

    it('直连失败时明确区分 GitHub 网页、API 与附件域名', () => {
        const message = describeGithubUploadTransportFailure(base);
        expect(message).toContain('uploads.github.com');
        expect(message).toContain('api.github.com');
        expect(message).toContain('开着梯子');
        expect(message).toContain('应用内 Cloudflare 中转');
        // 网页端直连上传必然失败，提示要说明是 GitHub 不允许网页访问
        expect(message).toContain('不允许网页访问');
    });

    it('中转失败时说明当前走的是独立 Worker 线路', () => {
        setBuiltInPublicProxyUrl('');
        const message = describeGithubUploadTransportFailure({
            ...base,
            githubUseProxy: true,
            githubProxyConsentVersion: 1,
        });
        expect(message).toContain('应用内中转');
        expect(message).toContain('公共网络代理还没有就绪');
        expect(message).toContain('设置 → 网络代理');
        setBuiltInPublicProxyUrl('https://zhima-public-proxy.sullyos-sxy10.workers.dev');
    });
});

describe('GitHub 备份代理设置接线', () => {
    it('已连接后切换中转会立即保存，不要求重新测试连接', () => {
        const settings = readFileSync(new URL('../apps/Settings.tsx', import.meta.url), 'utf8');
        expect(settings).toContain('onChange={(e) => handleGithubProxyToggle(e.target.checked)}');
        const start = settings.indexOf('const handleGithubProxyToggle = (enabled: boolean) =>');
        const handler = settings.slice(start, settings.indexOf('\n  };', start));
        expect(handler).toContain('updateCloudBackupConfig({');
        expect(handler).toContain('githubProxyConsentVersion: enabled ? 1 : undefined');
    });
});

describe('readResponseArrayBuffer', () => {
    it('reports streamed byte progress while preserving the payload', async () => {
        const source = new Uint8Array([1, 2, 3, 4, 5, 6]);
        const progress: number[] = [];
        const result = await readResponseArrayBuffer(new Response(source), value => progress.push(value));

        expect(Array.from(new Uint8Array(result))).toEqual(Array.from(source));
        expect(progress.length).toBeGreaterThan(0);
        expect(progress.at(-1)).toBe(source.byteLength);
    });
});

describe('GitHub 备份下载错误', () => {
    const config = {
        enabled: true,
        provider: 'github' as const,
        webdavUrl: '',
        username: '',
        password: '',
        remotePath: '/',
        githubToken: 'github_pat_test',
        githubOwner: 'owner',
        githubRepo: 'sully-backup',
        githubUseProxy: false,
    };

    const file = {
        name: 'Sully_Backup_full_1.zip',
        href: '123:512999539',
        size: 3,
        lastModified: Date.now(),
    };

    it('正式环境能够直连时仍直接下载，不会自动切到 Worker', async () => {
        const directFetch = vi.fn().mockResolvedValue(new Response(new Uint8Array([1, 2, 3]), { status: 200 }));
        vi.stubGlobal('fetch', directFetch);

        const backup = await downloadBackup(config, file);

        expect(backup?.blob.size).toBe(3);
        expect(String(directFetch.mock.calls[0][0])).toBe(
            'https://api.github.com/repos/owner/sully-backup/releases/assets/512999539',
        );
    });

    it('网页直连被 CORS/网络拦截时给出手动开启中转的提示', async () => {
        vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));

        await expect(downloadBackup(config, file)).rejects.toThrow(
            '手动开启应用内 Cloudflare 中转后重试；应用不会自动开启',
        );
        // 提示要说清这不是用户网络的问题
        await expect(downloadBackup(config, file)).rejects.toThrow('开着梯子也一样');
    });

    it('开着中转仍然连不上时，说明还要看本机网络', async () => {
        vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Load failed')));
        const viaRelay = { ...config, githubUseProxy: true, githubProxyConsentVersion: 1 };
        await expect(downloadBackup(viaRelay, file)).rejects.toThrow('请先开梯子再试');
    });

    it('GitHub 返回权限错误时保留 HTTP 状态和处理建议', async () => {
        vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: 403 })));

        await expect(downloadBackup(config, file)).rejects.toThrow('HTTP 403');
    });
});

describe('GitHub 备份上传失败清理', () => {
    it('附件上传失败时删除刚创建的 release 和标签', async () => {
        const fetchMock = vi.fn()
            .mockResolvedValueOnce(new Response(JSON.stringify({ id: 321 }), {
                status: 201,
                headers: { 'Content-Type': 'application/json' },
            }))
            .mockResolvedValue(new Response(null, { status: 204 }));
        vi.stubGlobal('fetch', fetchMock);
        vi.stubGlobal('XMLHttpRequest', class {
            upload = {};
            status = 0;
            responseText = '';
            onerror?: () => void;
            open() {}
            setRequestHeader() {}
            send() { this.onerror?.(); }
        });

        const result = await uploadBackup({
            enabled: true,
            provider: 'github',
            webdavUrl: '', username: '', password: '', remotePath: '/',
            githubToken: 'github_pat_test', githubOwner: 'owner', githubRepo: 'sully-backup',
            githubUseProxy: false,
        }, new Blob(['backup']), 'Sully_Backup_full.zip');

        expect(result.ok).toBe(false);
        const cleanupCalls = fetchMock.mock.calls
            .map(call => [String(call[0]), call[1]?.method])
            .filter(([, method]) => method === 'DELETE');
        expect(cleanupCalls).toEqual([
            ['https://api.github.com/repos/owner/sully-backup/releases/321', 'DELETE'],
            [expect.stringMatching(/git\/refs\/tags\/sully-backup-/), 'DELETE'],
        ]);
    });
});

describe('GitHub 备份列表完整性', () => {
    const config = {
        enabled: true,
        provider: 'github' as const,
        webdavUrl: '',
        username: '',
        password: '',
        remotePath: '/',
        githubToken: 'github_pat_test',
        githubOwner: 'owner',
        githubRepo: 'sully-backup',
        githubUseProxy: false,
    };

    it('翻页读取超过 100 条 Release 后仍能找到备份', async () => {
        const unrelated = Array.from({ length: 100 }, (_, index) => ({
            id: index + 1,
            tag_name: `unrelated-${index}`,
            assets: [],
        }));
        const backup = {
            id: 500,
            tag_name: 'sully-backup-legacy-1',
            draft: false,
            created_at: '2026-08-20T00:00:00Z',
            assets: [{
                id: 900,
                name: 'Sully_Backup_full_1.zip',
                size: 3,
                state: 'uploaded',
                updated_at: '2026-08-20T00:00:01Z',
            }],
        };
        const fetchMock = vi.fn().mockImplementation((input: RequestInfo | URL) => {
            const url = String(input);
            const payload = new URL(url).searchParams.get('page') === '1' ? unrelated : [backup];
            return Promise.resolve(new Response(JSON.stringify(payload), {
                status: 200,
                headers: { 'Content-Type': 'application/json' },
            }));
        });
        vi.stubGlobal('fetch', fetchMock);

        const files = await listBackups(config);

        expect(fetchMock).toHaveBeenCalledTimes(2);
        expect(files).toHaveLength(1);
        expect(files[0]).toMatchObject({ name: 'Sully_Backup_full_1.zip', status: 'ready' });
    });

    it('草稿、starter 和缺少完成标记的新版 Release 会显示为上传未完成', async () => {
        const releases = [
            {
                id: 10,
                tag_name: 'sully-backup-v2-10',
                name: 'Sully Backup interrupted',
                draft: true,
                created_at: '2026-08-20T00:00:00Z',
                assets: [{ id: 11, name: 'Sully_Backup_full_10.zip', size: 0, state: 'starter' }],
            },
            {
                id: 20,
                tag_name: 'sully-backup-v2-20',
                name: 'Sully Backup missing manifest',
                draft: false,
                created_at: '2026-08-20T01:00:00Z',
                assets: [{ id: 21, name: 'Sully_Backup_full_20.zip', size: 12, state: 'uploaded' }],
            },
        ];
        vi.stubGlobal('fetch', vi.fn().mockImplementation((input: RequestInfo | URL) => {
            const url = String(input);
            const payload = url.includes('/releases/20/assets') ? releases[1].assets : releases;
            return Promise.resolve(new Response(JSON.stringify(payload), {
                status: 200,
                headers: { 'Content-Type': 'application/json' },
            }));
        }));

        const files = await listBackups(config);

        expect(files).toHaveLength(2);
        expect(files.every(file => file.status === 'incomplete')).toBe(true);
        expect(files.map(file => file.statusMessage).join(' ')).toContain('0 字节');
        expect(files.map(file => file.statusMessage).join(' ')).toContain('缺少完成标记');
    });

    it('内嵌附件达到截断边界时会读取分页附件，避免误报缺少分片', async () => {
        const embeddedAssets = [
            { id: 31, name: 'Sully_Backup_full_30.zip', size: 3, state: 'uploaded' },
            ...Array.from({ length: 29 }, (_, index) => ({
                id: 1000 + index,
                name: `diagnostic-${index}.txt`,
                size: 1,
                state: 'uploaded',
            })),
        ];
        const completeAssets = [
            embeddedAssets[0],
            { id: 32, name: 'Sully_Backup_full_30.zip.sully-backup.json', size: 20, state: 'uploaded' },
        ];
        const release = {
            id: 30,
            tag_name: 'sully-backup-v2-30',
            draft: false,
            created_at: '2026-08-20T02:00:00Z',
            assets: embeddedAssets,
        };
        const fetchMock = vi.fn().mockImplementation((input: RequestInfo | URL) => {
            const url = String(input);
            const payload = url.includes('/releases/30/assets') ? completeAssets : [release];
            return Promise.resolve(new Response(JSON.stringify(payload), {
                status: 200,
                headers: { 'Content-Type': 'application/json' },
            }));
        });
        vi.stubGlobal('fetch', fetchMock);

        const files = await listBackups(config);

        expect(files).toHaveLength(1);
        expect(files[0]).toMatchObject({ name: 'Sully_Backup_full_30.zip', status: 'ready' });
        expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/releases/30/assets'))).toBe(true);
    });

    it('列表鉴权或限流错误不会再伪装成空数组', async () => {
        vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(
            JSON.stringify({ message: 'API rate limit exceeded' }),
            {
                status: 403,
                headers: {
                    'Content-Type': 'application/json',
                    'X-RateLimit-Remaining': '0',
                },
            },
        )));

        await expect(listBackups(config)).rejects.toThrow('请求过于频繁');
    });
});

describe('GitHub 事务式上传', () => {
    const config = {
        enabled: true,
        provider: 'github' as const,
        webdavUrl: '',
        username: '',
        password: '',
        remotePath: '/',
        githubToken: 'github_pat_test',
        githubOwner: 'owner',
        githubRepo: 'sully-backup',
        githubUseProxy: false,
    };

    it('附件失败时删除草稿 Release 和 tag，不留下半截备份', async () => {
        class FailedUploadXhr {
            status = 422;
            responseText = '{"message":"unprocessable"}';
            timeout = 0;
            upload: { onprogress?: (event: ProgressEvent) => void } = {};
            onload?: () => void;
            onerror?: () => void;
            onabort?: () => void;
            ontimeout?: () => void;
            open() {}
            setRequestHeader() {}
            getAllResponseHeaders() { return ''; }
            send() { traceDuringSend = traceNow(UPLOAD_TRACE.key); this.onload?.(); }
        }
        let traceDuringSend: any = null;
        vi.stubGlobal('XMLHttpRequest', FailedUploadXhr as any);

        const fetchMock = vi.fn().mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
            const url = String(input);
            if (url.endsWith('/releases') && init?.method === 'POST') {
                return Promise.resolve(new Response(JSON.stringify({ id: 77 }), {
                    status: 201,
                    headers: { 'Content-Type': 'application/json' },
                }));
            }
            if (url.includes('/releases/77/assets?') && init?.method === 'GET') {
                return Promise.resolve(new Response('[]', { status: 200, headers: { 'Content-Type': 'application/json' } }));
            }
            if (init?.method === 'DELETE') return Promise.resolve(new Response(null, { status: 204 }));
            throw new Error(`unexpected request: ${init?.method} ${url}`);
        });
        vi.stubGlobal('fetch', fetchMock);

        const result = await uploadBackup(config, new Blob(['zip']), 'Sully_Backup_full_1.zip');

        expect(result.ok).toBe(false);
        expect(result.message).toContain('草稿已清理');
        expect(traceDuringSend).toMatchObject({ step: '上传第 1 / 1 片', facts: { 云端: 'GitHub', 分片数: 1 } });
        expect(localStorage.getItem(UPLOAD_TRACE.key)).toBeNull();
        expect(fetchMock.mock.calls.some(([url, init]) =>
            String(url).endsWith('/releases/77') && init?.method === 'DELETE')).toBe(true);
        expect(fetchMock.mock.calls.some(([url, init]) =>
            String(url).includes('/git/refs/tags/sully-backup-v2-') && init?.method === 'DELETE')).toBe(true);
    });

    it('全部附件校验成功后写完成标记并发布 Release', async () => {
        let assetId = 100;
        const uploadedNames: string[] = [];
        class SuccessfulUploadXhr {
            status = 0;
            responseText = '';
            timeout = 0;
            upload: { onprogress?: (event: ProgressEvent) => void } = {};
            onload?: () => void;
            onerror?: () => void;
            onabort?: () => void;
            ontimeout?: () => void;
            private url = '';
            open(_method: string, url: string) { this.url = url; }
            setRequestHeader() {}
            getAllResponseHeaders() { return 'Content-Type: application/json\r\n'; }
            send(body: Blob) {
                this.status = 201;
                const name = new URL(this.url).searchParams.get('name') || '';
                uploadedNames.push(name);
                this.responseText = JSON.stringify({
                    id: assetId++,
                    name,
                    size: body.size,
                    state: 'uploaded',
                });
                this.onload?.();
            }
        }
        vi.stubGlobal('XMLHttpRequest', SuccessfulUploadXhr as any);

        const fetchMock = vi.fn().mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
            const url = String(input);
            if (url.endsWith('/releases') && init?.method === 'POST') {
                const body = JSON.parse(String(init.body));
                expect(body.draft).toBe(true);
                expect(body.tag_name).toMatch(/^sully-backup-v2-/);
                return Promise.resolve(new Response(JSON.stringify({ id: 88 }), {
                    status: 201,
                    headers: { 'Content-Type': 'application/json' },
                }));
            }
            if (url.endsWith('/releases/88') && init?.method === 'PATCH') {
                const body = JSON.parse(String(init.body));
                expect(body.draft).toBe(false);
                return Promise.resolve(new Response(JSON.stringify({ id: 88, draft: false }), {
                    status: 200,
                    headers: { 'Content-Type': 'application/json' },
                }));
            }
            throw new Error(`unexpected request: ${init?.method} ${url}`);
        });
        vi.stubGlobal('fetch', fetchMock);

        const result = await uploadBackup(config, new Blob(['zip']), 'Sully_Backup_full_2.zip');

        expect(result).toMatchObject({ ok: true });
        expect(uploadedNames).toContain('Sully_Backup_full_2.zip');
        expect(localStorage.getItem(UPLOAD_TRACE.key)).toBeNull();
        expect(uploadedNames.some(name => name.endsWith('.sully-backup.json'))).toBe(true);
        expect(fetchMock.mock.calls.some(([url, init]) =>
            String(url).endsWith('/releases/88') && init?.method === 'PATCH')).toBe(true);
    });

    it('上传途中页面没了：留痕留下来，下次启动读得出停在哪一步', async () => {
        vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => {}))); // 创建草稿永远等不到回应
        void uploadBackup(config, new Blob(['zip']), 'Sully_Backup_full_3.zip');
        await vi.waitFor(() => expect(traceNow(UPLOAD_TRACE.key)?.step).toBe('创建备份草稿'));
        const report = consumeTaskTrace(UPLOAD_TRACE)!;
        expect(report.title).toBe('上次云端备份上传没有完成');
        expect(report.detail).toContain('停在：创建备份草稿\n云端：GitHub\n备份大小：3 B');
    });
});
