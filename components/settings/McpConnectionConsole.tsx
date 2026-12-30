import React, { useMemo, useState } from 'react';

import { ApiInput, ApiSecretInput } from './ApiInput';
import { useEffect } from 'react';

import {
    CaretDown,
    CheckCircle,
    GlobeHemisphereWest,
    LockKey,
    Plus,
    SpinnerGap,
    Trash,
    WarningCircle,
} from '@phosphor-icons/react';
import { useOS } from '../../context/OSContext';

import Switch from '../os/Switch';
import { FIELD_CLASS, FIELD_HELP_CLASS, FIELD_LABEL_CLASS } from '../os/fieldStyles';
import { useConfirmDialog } from '../../hooks/useConfirmDialog';

import { trackEvent } from '../../utils/analytics';
import {
    createMcpServer,
    getMcpAllowCloudDestructive,
    getMcpUseNativeTools,
    setMcpAllowCloudDestructive,
    loadMcpServers,
    resetMcpSession,
    saveMcpServers,
    setMcpUseNativeTools,
    stopLocalStdioMcpServer,
    testMcpConnection,
    type McpConnectionStage,
    type McpServerConfig,
} from '../../utils/mcpClient';
import { IS_PACKAGED_APP } from '../../utils/iosPackage';

type TestState = {
    tone: 'running' | 'ok' | 'error' | 'stale';
    message: string;
};

const FieldLabel: React.FC<{ children: React.ReactNode }> = ({ children }) => (
    <label className={FIELD_LABEL_CLASS}>
        {children}
    </label>
);

const PortToggle: React.FC<{
    checked: boolean;
    onChange: (checked: boolean) => void;
    label: string;
}> = ({ checked, onChange, label }) => (
    <Switch checked={checked} onChange={next => onChange(next)} aria-label={label} />
);

const stageCopy = (stage: McpConnectionStage): string => (
    stage === 'initialize' ? '正在协商协议与会话…' : '握手完成，正在读取工具清单…'
);

const endpointChanged = (patch: Partial<McpServerConfig>): boolean => (
    ['transport', 'url', 'token', 'customHeaders', 'proxyUrl', 'proxyKey', 'command', 'args', 'env'] as const
).some(key => Object.prototype.hasOwnProperty.call(patch, key));

const formatTestTime = (timestamp?: number): string => {
    if (!timestamp) return '';
    try {
        return new Intl.DateTimeFormat('zh-CN', {
            month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
        }).format(timestamp);
    } catch { return ''; }
};

/**
 * SullyOS 的通用 MCP 入口。
 *
 * 不做服务商模板或关系预设；先选择 HTTP / stdio，
 * 再填写对应连接参数、适用聊天并执行实际连接测试。
 */
const McpConnectionConsole: React.FC<{
    addToast: (message: string, type?: any) => void;
    onMcpConfigChanged?: () => void;
}> = ({ addToast, onMcpConfigChanged }) => {
    const { characters, groups } = useOS();
    const [servers, setServers] = useState<McpServerConfig[]>(() => loadMcpServers());
    const [expandedId, setExpandedId] = useState<string | null>(() => loadMcpServers()[0]?.id || null);
    const [testingId, setTestingId] = useState<string | null>(null);
    const [testStates, setTestStates] = useState<Record<string, TestState>>({});
    const [useNativeTools, setUseNativeToolsState] = useState(() => getMcpUseNativeTools());

    const [allowCloudDestructive, setAllowCloudDestructiveState] = useState(() => getMcpAllowCloudDestructive());
    // 每台服务器的「跨域代理」区默认收起，和「添加自定义请求头」并排成一行。
    const [proxyOpenIds, setProxyOpenIds] = useState<Record<string, boolean>>({});


    const summary = useMemo(() => {
        const live = servers.filter(server => server.enabled && (server.tools?.length || 0) > 0);
        return {
            live: live.length,
            tools: live.reduce((count, server) => count + (server.tools?.length || 0), 0),
        };
    }, [servers]);

    const persist = (next: McpServerConfig[]) => {
        setServers(next);
        saveMcpServers(next);
        onMcpConfigChanged?.();
    };

    const update = (id: string, patch: Partial<McpServerConfig>) => {
        const mustRetest = endpointChanged(patch);
        const currentServer = servers.find(server => server.id === id);
        const safePatch: Partial<McpServerConfig> = mustRetest
            ? { ...patch, enabled: false, tools: undefined, lastConnection: undefined }
            : patch;
        persist(servers.map(server => server.id === id
            ? { ...server, ...safePatch, updatedAt: Date.now() }
            : server));
        if (mustRetest) {
            // command/args/env 编辑时不逐键发送 DELETE，避免与紧接着的“测试连接”竞态。
            // 新配置提交时 bridge 会自行替换旧进程；只有切回 HTTP 才立即关闭 stdio。
            if (currentServer?.transport === 'stdio' && patch.transport === 'http') {
                void stopLocalStdioMcpServer(currentServer);
            }
            resetMcpSession(id);
            setTestStates(current => ({
                ...current,
                [id]: { tone: 'stale', message: '连接参数已变化，请重新测试后再启用。' },
            }));
        }
    };

    const addServer = () => {
        const next = createMcpServer(`MCP 服务器 ${servers.length + 1}`, '');
        persist([...servers, next]);
        setExpandedId(next.id);
        trackEvent('添加 MCP 服务器');
    };

    const removeServer = (server: McpServerConfig) => {
        if (!window.confirm(`删除「${server.name || '未命名服务器'}」？\n\n本机保存的连接配置、凭据和工具清单会一并删除。`)) return;
        resetMcpSession(server.id);
        void stopLocalStdioMcpServer(server);
        persist(servers.filter(item => item.id !== server.id));
        setExpandedId(current => current === server.id ? null : current);
        trackEvent('删除 MCP 服务器');
    };

    const discover = async (server: McpServerConfig) => {
        const stdio = server.transport === 'stdio';
        if (stdio ? !server.command?.trim() : !server.url.trim()) {
            addToast(stdio ? '先填写 stdio 启动命令' : '先填写 MCP 端点 URL', 'error');

            return;
        }
        setTestingId(server.id);
        setTestStates(current => ({
            ...current,
            [server.id]: { tone: 'running', message: '正在建立连接…' },
        }));
        try {
            const result = await testMcpConnection(server, stage => {
                setTestStates(current => ({
                    ...current,
                    [server.id]: { tone: 'running', message: stageCopy(stage) },
                }));
            });
            if (result.ok && result.tools && result.connection) {
                update(server.id, { tools: result.tools, lastConnection: result.connection });
                setTestStates(current => ({
                    ...current,
                    [server.id]: { tone: 'ok', message: result.message },
                }));
                addToast(`${server.name || 'MCP 服务器'}已连接`, 'success');
                trackEvent('测试 MCP 服务器连接', {
                    result: result.tools.length ? 'connected' : 'connected-no-tools',
                    protocol: result.connection.protocolVersion,
                });
            } else {
                setTestStates(current => ({
                    ...current,
                    [server.id]: { tone: 'error', message: result.message },
                }));
                const message = result.message || '';
                const failureKind = /超时/.test(message) ? 'timeout'
                    : /鉴权失败/.test(message) ? 'auth-failed'
                    : /请求失败/.test(message) ? 'fetch-failed'
                    : /协议版本不兼容/.test(message) ? 'protocol-version'
                    : /MCP HTTP/.test(message) ? 'http-error'
                    : 'other';
                trackEvent('测试 MCP 服务器连接', { result: 'failed', failureKind });
            }
        } finally {
            setTestingId(null);
        }
    };

    const inputClass = FIELD_CLASS;
    // 状态条只用语义色深一档的字；「进行中」不是状态结论，用中性灰。
    const stateToneClass = (tone: TestState['tone']) => (
        tone === 'ok' ? 'bg-emerald-50 text-emerald-700'
            : tone === 'running' ? 'bg-slate-100 text-slate-600'
                : tone === 'stale' ? 'bg-amber-50 text-amber-700'
                    : 'bg-red-50 text-red-600'
    );
    const chipClass = (selected: boolean) => `min-h-[32px] rounded-full px-3 text-xs font-bold transition-colors ${selected ? 'bg-primary-fill text-on-primary' : 'bg-white text-slate-600 ring-1 ring-inset ring-slate-200'}`;

    return (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-700">
            <header className="border-b border-violet-100 bg-violet-50/60 px-4 py-4">
                <div className="flex items-start justify-between gap-4">
                    <div>
                        <h3 className="text-[15px] font-bold text-slate-800">MCP 工具服务器</h3>
                        <p className="mt-1 max-w-[250px] text-[10px] leading-relaxed text-slate-500">
                            连接 MCP，让角色在聊天时使用你接入的工具。
                            <span className="mt-1 block text-slate-400">支持 Streamable HTTP 与本机 stdio</span>
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={addServer}
                        className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-violet-100 px-3 text-[10px] font-bold text-violet-700 transition-transform active:scale-95"
                    >
                        <Plus size={14} weight="bold" /> 添加服务器
                    </button>
                </div>
                <div className="mt-3 flex items-center gap-3 text-[10px] text-slate-500">
                    <span><b className="text-violet-700">{summary.live}</b> 个已启用</span>
                    <span><b className="text-slate-700">{summary.tools}</b> 个工具</span>
                    <span className="ml-auto">配置保存在本机</span>

                </div>
                <button
                    type="button"
                    onClick={addServer}
                    className="inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-full bg-white px-3 text-xs font-bold text-primary-text ring-1 ring-inset ring-primary/25 transition-transform active:scale-95"
                >
                    <Plus size={14} weight="bold" /> 添加服务器
                </button>
            </header>

            <section className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3">
                <div className="min-w-0">
                    <div className="flex items-center gap-2 text-sm font-semibold text-slate-700">
                        原生 tools 工具调用
                        <span className="rounded-full bg-primary/10 px-1.5 text-[11px] font-bold leading-4 text-primary-text">推荐</span>
                    </div>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-500">
                        默认使用 tools / function calling；仅在中转明确不支持时关闭。

                    </p>
                </div>
                <PortToggle
                    label="标准工具通道"
                    checked={useNativeTools}
                    onChange={next => {
                        setUseNativeToolsState(next);
                        setMcpUseNativeTools(next);
                        onMcpConfigChanged?.();
                        trackEvent('切换原生工具调用', { state: next ? 'on' : 'off' });
                    }}
                />
            </section>


            <section className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3">
                <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-700">允许云端执行破坏性工具</div>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-500">
                        服务器标为破坏性（如删除）的工具，本机调用前会弹窗请你确认。主动消息 2.0 在云端执行，无法弹窗确认，因此默认不在云端提供。打开后，角色可在即时对话和定时主动消息中直接调用，不再确认。
                    </p>
                </div>
                <PortToggle
                    label="允许云端执行破坏性工具"
                    checked={allowCloudDestructive}
                    onChange={next => {
                        setAllowCloudDestructiveState(next);
                        setMcpAllowCloudDestructive(next);
                        // 上云的工具清单随 tool_config 重传，开关改了要立刻同步。
                        onMcpConfigChanged?.();
                    }}
                />
            </section>


            <div>
                {!servers.length && (
                    <div className="px-6 py-10 text-center">
                        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary-text">
                            <Plus size={20} />
                        </div>
                        <p className="text-xs font-bold text-slate-700">还没有 MCP 服务器</p>
                        <p className="mt-1 text-[10px] leading-relaxed text-slate-400">添加 Streamable HTTP 地址或本机 stdio 命令即可开始配置。</p>

                    </div>
                )}

                {servers.map(server => {
                    const expanded = expandedId === server.id;
                    const stdio = server.transport === 'stdio';
                    const ready = (server.tools?.length || 0) > 0;
                    const live = server.enabled && ready;
                    const state = testStates[server.id];
                    const proxyOpen = !!proxyOpenIds[server.id];
                    return (
                        <article key={server.id} className="border-b border-slate-100 last:border-b-0">
                            <div className="flex items-center gap-3 px-4 py-3">
                                <button
                                    type="button"
                                    onClick={() => setExpandedId(expanded ? null : server.id)}
                                    className="flex min-w-0 flex-1 items-center gap-3 text-left"
                                >
                                    <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${live ? 'bg-emerald-500' : ready ? 'bg-slate-300' : 'border border-slate-300'}`}>
                                    </span>
                                    <span className="min-w-0 flex-1">
                                        <span className="block truncate text-sm font-semibold text-slate-700">{server.name || '未命名服务器'}</span>
                                        <span className="mt-0.5 block truncate text-xs text-slate-500">

                                            {live ? '已启用' : ready ? '已连接，未启用' : '尚未测试'}
                                            {` · ${stdio ? 'stdio' : 'HTTP'}`}
                                            {ready ? ` · ${server.tools?.length} 个工具` : ''}
                                            {server.lastConnection?.protocolVersion ? ` · ${server.lastConnection.protocolVersion}` : ''}
                                        </span>
                                    </span>
                                    <CaretDown size={14} className={`shrink-0 text-slate-400 transition-transform ${expanded ? 'rotate-180' : ''}`} />
                                </button>
                                <PortToggle
                                    label={`启用 ${server.name}`}
                                    checked={server.enabled}
                                    onChange={next => {
                                        if (next && !ready) {
                                            addToast('请先测试连接并读取工具，再启用此服务器', 'error');
                                            return;
                                        }
                                        update(server.id, { enabled: next });
                                    }}
                                />
                            </div>

                            {expanded && (
                                <div className="border-t border-slate-100 bg-slate-50/60 px-4 pb-5 pt-4">
                                    <div className="grid grid-cols-[28px_1fr] gap-x-2 gap-y-4">
                                        <span className="pt-6 text-[9px] font-bold text-violet-400">01</span>
                                        <div className="space-y-3">
                                            <div>
                                                <FieldLabel>服务器名称</FieldLabel>
                                                <input className={inputClass} value={server.name} onChange={event => update(server.id, { name: event.target.value })} placeholder="例如：我的资料库" />
                                            </div>
                                            <div>
                                                <FieldLabel>传输方式</FieldLabel>
                                                <div className="grid grid-cols-2 gap-2">
                                                    <button type="button" onClick={() => update(server.id, { transport: 'http' })} className={`rounded-xl border px-3 py-2 text-[10px] font-bold ${!stdio ? 'border-violet-500 bg-violet-500 text-white' : 'border-slate-200 bg-white text-slate-500'}`}>Streamable HTTP</button>
                                                    <button type="button" onClick={() => update(server.id, { transport: 'stdio' })} className={`rounded-xl border px-3 py-2 text-[10px] font-bold ${stdio ? 'border-violet-500 bg-violet-500 text-white' : 'border-slate-200 bg-white text-slate-500'}`}>本机 stdio</button>
                                                </div>
                                            </div>
                                            {stdio ? (
                                                <>
                                                    <div>
                                                        <FieldLabel>启动命令</FieldLabel>
                                                        <input className={`${inputClass} font-mono`} value={server.command || ''} onChange={event => update(server.id, { command: event.target.value })} placeholder="例如：npx 或 uvx" />
                                                    </div>
                                                    <div>
                                                        <FieldLabel>参数 · 每行一个</FieldLabel>
                                                        <textarea className={`${inputClass} min-h-24 resize-y font-mono`} value={(server.args || []).join('\n')} onChange={event => update(server.id, { args: event.target.value.split(/\r?\n/) })} placeholder={'-y\n@modelcontextprotocol/server-filesystem\nD:/workspace'} />
                                                    </div>
                                                    <p className="rounded-lg bg-amber-50 px-3 py-2 text-[9px] leading-relaxed text-amber-700">只在当前电脑通过 run.bat / pnpm dev 打开的页面可用；手机和静态部署不能启动本机进程。</p>
                                                </>
                                            ) : (
                                                <div>
                                                    <FieldLabel>Streamable HTTP 端点</FieldLabel>
                                                    <input className={`${inputClass} font-mono`} value={server.url} onChange={event => update(server.id, { url: event.target.value.trim() })} placeholder="https://example.com/mcp" />
                                                </div>
                                            )}
                                        </div>

                                        <span className="pt-6 text-[9px] font-bold text-violet-400">02</span>
                                        <div className="space-y-3 border-t border-slate-200 pt-4">
                                            <div className="flex items-center gap-2 text-[11px] font-bold"><LockKey size={14} /> {stdio ? '环境变量' : '鉴权'}</div>
                                            {stdio ? (server.env || []).map((item, index) => (
                                                <div key={index} className="grid grid-cols-[0.8fr_1fr_34px] gap-1.5">
                                                    <input className={`${inputClass} min-w-0 px-2 font-mono text-[10px]`} value={item.name} onChange={event => update(server.id, { env: (server.env || []).map((value, itemIndex) => itemIndex === index ? { ...value, name: event.target.value } : value) })} placeholder="API_KEY" aria-label={`环境变量 ${index + 1} 名称`} />
                                                    <input type="password" className={`${inputClass} min-w-0 px-2 font-mono text-[10px]`} value={item.value} onChange={event => update(server.id, { env: (server.env || []).map((value, itemIndex) => itemIndex === index ? { ...value, value: event.target.value } : value) })} placeholder="只保存在本机" aria-label={`环境变量 ${index + 1} 值`} />
                                                    <button type="button" onClick={() => update(server.id, { env: (server.env || []).filter((_, itemIndex) => itemIndex !== index) })} className="rounded-xl border border-slate-200 text-slate-400" aria-label={`删除环境变量 ${index + 1}`}>×</button>
                                                </div>
                                            )) : <>
                                                <div>
                                                    <FieldLabel>Bearer Token · 可选</FieldLabel>
                                                    <input type="password" className={`${inputClass} font-mono`} value={server.token || ''} onChange={event => update(server.id, { token: event.target.value.trim() })} placeholder="只保存在本机" />
                                                </div>
                                                {(server.customHeaders || []).map((header, index) => (
                                                <div key={index} className="grid grid-cols-[0.8fr_1fr_34px] gap-1.5">
                                                    <input
                                                        className={`${inputClass} min-w-0 px-2 font-mono text-[10px]`}
                                                        value={header.name}
                                                        onChange={event => update(server.id, { customHeaders: (server.customHeaders || []).map((item, itemIndex) => itemIndex === index ? { ...item, name: event.target.value } : item) })}
                                                        placeholder="X-API-Key"
                                                        aria-label={`自定义请求头 ${index + 1} 名称`}
                                                    />
                                                    <input
                                                        type="password"
                                                        className={`${inputClass} min-w-0 px-2 font-mono text-[10px]`}
                                                        value={header.value}
                                                        onChange={event => update(server.id, { customHeaders: (server.customHeaders || []).map((item, itemIndex) => itemIndex === index ? { ...item, value: event.target.value } : item) })}
                                                        placeholder="value"
                                                        aria-label={`自定义请求头 ${index + 1} 值`}
                                                    />
                                                    <button type="button" onClick={() => update(server.id, { customHeaders: (server.customHeaders || []).filter((_, itemIndex) => itemIndex !== index) })} className="rounded-xl border border-slate-200 text-slate-400" aria-label={`删除请求头 ${index + 1}`}>×</button>
                                                </div>
                                                ))}
                                            </>}
                                            <button type="button" onClick={() => stdio
                                                ? update(server.id, { env: [...(server.env || []), { name: '', value: '' }] })
                                                : update(server.id, { customHeaders: [...(server.customHeaders || []), { name: '', value: '' }] })
                                            } className="text-[10px] font-bold text-violet-600">+ 添加{stdio ? '环境变量' : '自定义请求头'}</button>
                                            {!stdio && <details className="group border-t border-dashed border-slate-200 pt-3">
                                                <summary className="flex cursor-pointer list-none items-center gap-2 text-[10px] font-bold text-slate-500">
                                                    <GlobeHemisphereWest size={14} /> 跨域代理（可选）
                                                    <CaretDown size={12} className="ml-auto transition-transform group-open:rotate-180" />
                                                </summary>
                                                <div className="mt-3 space-y-3">
                                                    <div>
                                                        <FieldLabel>代理 URL · 留空为直连</FieldLabel>
                                                        <input className={`${inputClass} font-mono`} value={server.proxyUrl || ''} onChange={event => update(server.id, { proxyUrl: event.target.value.trim() })} placeholder="http://localhost:18061 或你的 Worker" />
                                                    </div>
                                                    {!!server.proxyUrl?.trim() && (
                                                        <div>
                                                            <FieldLabel>代理密钥 · 可选</FieldLabel>
                                                            <input type="password" className={`${inputClass} font-mono`} value={server.proxyKey || ''} onChange={event => update(server.id, { proxyKey: event.target.value.trim() })} placeholder="PROXY_KEY" />
                                                        </div>
                                                    )}
                                                    <p className="text-[9px] leading-relaxed text-slate-400">用于解决浏览器 CORS 限制。代理由你自行部署，SullyOS·糯米机 不强制经过中央服务器。</p>
                                                </div>
                                            </details>}
                                        </div>

                                        <span className="pt-6 text-[9px] font-bold text-violet-400">03</span>
                                        <div className="border-t border-slate-200 pt-4">
                                            <div className="mb-2 text-[11px] font-bold">适用聊天</div>
                                            <div className="flex flex-wrap gap-1.5">
                                                <button type="button" onClick={() => update(server.id, { charIds: [] })} className={`rounded-lg border px-2.5 py-1 text-[9px] font-bold ${!server.charIds?.length ? 'border-violet-500 bg-violet-500 text-white' : 'border-slate-200 bg-white text-slate-500'}`}>全部聊天</button>
                                                {characters.map(character => {
                                                    const selected = !!server.charIds?.includes(character.id);
                                                    return <button key={character.id} type="button" onClick={() => {
                                                        const current = server.charIds || [];
                                                        update(server.id, { charIds: selected ? current.filter(id => id !== character.id) : [...current, character.id] });
                                                    }} className={`rounded-lg border px-2.5 py-1 text-[9px] font-bold ${selected ? 'border-violet-500 bg-violet-500 text-white' : 'border-slate-200 bg-white text-slate-500'}`}>{character.name}</button>;
                                                })}
                                                {groups.map(group => {
                                                    const selected = !!server.charIds?.includes(group.id);
                                                    return <button key={group.id} type="button" onClick={() => {
                                                        const current = server.charIds || [];
                                                        update(server.id, { charIds: selected ? current.filter(id => id !== group.id) : [...current, group.id] });
                                                    }} className={`rounded-lg border px-2.5 py-1 text-[9px] font-bold ${selected ? 'border-violet-500 bg-violet-500 text-white' : 'border-slate-200 bg-white text-slate-500'}`}>{group.name}</button>;
                                                })}
                                            </div>
                                        </div>


                                    </div>

                                    <div className="flex items-center gap-1.5 border-t border-slate-200 pt-3 text-xs font-bold text-slate-600"><LockKey size={14} /> 鉴权</div>
                                    <div>
                                        <FieldLabel>Bearer Token · 可选</FieldLabel>
                                        <ApiSecretInput className={`${inputClass} font-mono text-left`} value={server.token || ''} onApply={next => update(server.id, { token: next.trim() })} placeholder="仅保存在本机" />
                                    </div>
                                    {(server.customHeaders || []).map((header, index) => (
                                        <div key={index} className="grid grid-cols-[0.8fr_1fr_44px] gap-1.5">
                                            <ApiInput
                                                className={`${inputClass} min-w-0 font-mono`}
                                                value={header.name}
                                                onChange={event => update(server.id, { customHeaders: (server.customHeaders || []).map((item, itemIndex) => itemIndex === index ? { ...item, name: event.target.value } : item) })}
                                                placeholder="X-API-Key"
                                                aria-label={`自定义请求头 ${index + 1} 名称`}
                                            />
                                            <ApiSecretInput
                                                className={`${inputClass} min-w-0 font-mono text-left`}
                                                value={header.value}
                                                onApply={next => update(server.id, { customHeaders: (server.customHeaders || []).map((item, itemIndex) => itemIndex === index ? { ...item, value: next } : item) })}
                                                placeholder="value"
                                                aria-label={`自定义请求头 ${index + 1} 值`}
                                            />
                                            <button
                                                type="button"
                                                onClick={() => update(server.id, { customHeaders: (server.customHeaders || []).filter((_, itemIndex) => itemIndex !== index) })}
                                                className="min-h-[44px] rounded-2xl bg-white text-slate-500 shadow-sm ring-1 ring-slate-200"
                                                aria-label={`删除请求头 ${index + 1}`}
                                            >×</button>
                                        </div>
                                    ))}
                                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                                        <button type="button" onClick={() => update(server.id, { customHeaders: [...(server.customHeaders || []), { name: '', value: '' }] })} className="min-h-[32px] text-xs font-bold text-primary-text">+ 添加自定义请求头</button>
                                        <button
                                            type="button"
                                            aria-expanded={proxyOpen}
                                            onClick={() => setProxyOpenIds(current => ({ ...current, [server.id]: !proxyOpen }))}
                                            className="inline-flex min-h-[32px] items-center gap-1 text-xs font-bold text-slate-600"
                                        >
                                            <GlobeHemisphereWest size={14} /> 跨域代理（可选）
                                            <CaretDown size={12} className={`transition-transform ${proxyOpen ? 'rotate-180' : ''}`} />
                                        </button>
                                    </div>
                                    {proxyOpen && (
                                        <div className="space-y-3">
                                            <div>
                                                <FieldLabel>代理 URL · 留空为直连</FieldLabel>
                                                <ApiInput className={`${inputClass} font-mono`} value={server.proxyUrl || ''} onChange={event => update(server.id, { proxyUrl: event.target.value.trim() })} placeholder="http://localhost:18061 或你的 Worker" />
                                            </div>
                                            {!!server.proxyUrl?.trim() && (
                                                <div>
                                                    <FieldLabel>代理密钥 · 可选</FieldLabel>
                                                    <ApiSecretInput className={`${inputClass} font-mono text-left`} value={server.proxyKey || ''} onApply={next => update(server.id, { proxyKey: next.trim() })} placeholder="PROXY_KEY" />
                                                </div>
                                            )}
                                            <p className={FIELD_HELP_CLASS}>用于解决{IS_PACKAGED_APP ? '跨域（CORS）' : '浏览器 CORS '}限制。代理由你自行部署，SullyOS·糯米机 不强制经过中央服务器。</p>
                                        </div>
                                    )}

                                    <div className="border-t border-slate-200 pt-3">
                                        <div className="mb-2 text-xs font-bold text-slate-600">适用聊天</div>
                                        <div className="flex flex-wrap gap-1.5">
                                            <button type="button" onClick={() => update(server.id, { charIds: [] })} className={chipClass(!server.charIds?.length)}>全部聊天</button>
                                            {characters.map(character => {
                                                const selected = !!server.charIds?.includes(character.id);
                                                return <button key={character.id} type="button" onClick={() => {
                                                    const current = server.charIds || [];
                                                    update(server.id, { charIds: selected ? current.filter(id => id !== character.id) : [...current, character.id] });
                                                }} className={chipClass(selected)}>{character.name}</button>;
                                            })}
                                            {groups.map(group => {
                                                const selected = !!server.charIds?.includes(group.id);
                                                return <button key={group.id} type="button" onClick={() => {
                                                    const current = server.charIds || [];
                                                    update(server.id, { charIds: selected ? current.filter(id => id !== group.id) : [...current, group.id] });
                                                }} className={chipClass(selected)}>{group.name}</button>;
                                            })}
                                        </div>
                                    </div>

                                    <div className="flex gap-2 pt-1">
                                        <button
                                            type="button"
                                            disabled={testingId === server.id}
                                            onClick={() => discover(server)}
                                            className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-2xl bg-primary-fill text-sm font-bold text-on-primary transition-transform hover:bg-primary-fill-focus active:scale-[0.98] disabled:opacity-60"
                                        >
                                            {testingId === server.id ? <SpinnerGap size={14} className="animate-spin" /> : <CheckCircle size={14} weight="bold" />}
                                            {testingId === server.id ? '正在测试连接' : ready ? '重新测试连接' : '测试并读取工具'}
                                        </button>
                                        <button type="button" onClick={() => removeServer(server)} className="flex w-11 items-center justify-center rounded-2xl bg-red-50 text-red-700" aria-label="删除服务器"><Trash size={15} /></button>
                                    </div>

                                    {(state || ready) && (
                                        <div className="space-y-2 border-t border-slate-200 pt-3">
                                            {state && (
                                                <div className={`flex items-start gap-2 rounded-xl px-3 py-2 text-xs leading-relaxed ${stateToneClass(state.tone)}`}>
                                                    {state.tone === 'ok' ? <CheckCircle size={14} className="mt-0.5 shrink-0" /> : state.tone === 'running' ? <SpinnerGap size={14} className="mt-0.5 shrink-0 animate-spin" /> : <WarningCircle size={14} className="mt-0.5 shrink-0" />}
                                                    <span>{state.message}</span>
                                                </div>
                                            )}
                                            {ready && <>
                                                <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
                                                    <span>工具列表</span>
                                                    <span>{formatTestTime(server.lastConnection?.testedAt)}</span>
                                                </div>
                                                <div className="flex flex-wrap gap-1.5">
                                                    {(server.tools || []).slice(0, 12).map(tool => (
                                                        <span key={tool.name} className="max-w-full break-all rounded-lg bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-700">{tool.title || tool.name}</span>
                                                    ))}
                                                    {(server.tools?.length || 0) > 12 && <span className="self-center text-xs text-slate-500">另有 {(server.tools?.length || 0) - 12} 个工具</span>}
                                                </div>
                                            </>}

                                        </div>
                                    )}
                                </div>
                            )}
                        </article>
                    );
                })}
            </div>

            <footer className="border-t border-slate-100 bg-slate-50/60 px-4 py-3 text-[9px] leading-relaxed text-slate-400">
                HTTP 凭据与 stdio 命令、参数、环境变量都保存在本机；本机进程只允许当前电脑访问。

            </footer>
        </div>
    );
};

export default McpConnectionConsole;
