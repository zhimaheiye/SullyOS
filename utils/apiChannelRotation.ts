/** Explicitly confirmed preset groups; no proxy, credential store, or background probes. */
import type { ApiPreset } from '../types';
import { normalizeApiBaseUrl, normalizeApiCredential, normalizeApiModel } from './apiConfigNormalize';
import { llmApiType, normalizeLlmBaseUrl }  from './llmEndpoint';
import { apiSite } from './apiSitePacing';

export const API_ROTATION_KEY = 'sully_api_rotation_v1';
export const SECONDARY_API_ROTATION_KEY = 'sully_secondary_api_rotation_v1';
export type RotationScope = 'main' | 'secondary';
const storageKey = (scope: RotationScope) => scope === 'secondary' ? SECONDARY_API_ROTATION_KEY : API_ROTATION_KEY;
const cursorKey = (scope: RotationScope, groupId: string) => `${scope}:${groupId}`;
export const API_ROTATION_EVENT = 'sully-api-rotation-changed';
export const API_ROTATION_NOTICE = 'sully-api-rotation-failover';
export const DEFAULT_ROTATION_MAX_ATTEMPTS = 3;
export const MAX_ROTATION_ATTEMPTS = 10;
/** Total attempts including the first request; absent or malformed settings retain the old budget. */
export function normalizeRotationMaxAttempts(value: unknown): number {
    return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= MAX_ROTATION_ATTEMPTS
        ? value : DEFAULT_ROTATION_MAX_ATTEMPTS;
}
export interface RotationMember { presetId: string; confirmedActualModelId: string; modelScope?: 'group'; needsConfirmation?: true }
export interface RotationGroup { groupId: string; unifiedName: string; members: RotationMember[]; maxAttempts?: number }
export type RotationMode = 'failover' | 'round-robin';
export interface RotationSettings { enabled: boolean; mode?: RotationMode; groups: RotationGroup[]; activeGroupId?: string; disabledPresetIds?: string[] }
export interface RotationTrace { requestId: string; attempt: number; sourcePresetName: string; presetName: string }
interface Candidate { apiType: 'openai' | 'openai-official' | 'gemini-compatible' | 'gemini-native'; id: string; presetId: string; name: string; url: string; apiKey: string; model: string; identity: string; attemptSequence?: number }
export interface RotationPlan { scope?: RotationScope; groupId: string; poolVersion: string; requestId: string; mode: RotationMode; sourcePresetName: string; maxAttempts: number; candidates: Candidate[]; reserve: (candidate: Candidate) => void }
interface RotationCursor {
    poolVersion: string;
    lastPresetId?: string;
    latestRequest: number;
    models: Map<string, { identity: string; request: number }>;
}
const cursors = new Map<string, RotationCursor>();
const health = new Map<string, { cooldownUntil: number; status?: number; lastSuccessAt?: number; sequence: number }>();
const lastSuccess = new Map<string, {presetId:string;poolVersion:string;sequence:number}>();
// Exact connection tuples stay in memory only. Public identities are opaque and collision-free.
const identities = new Map<string,string>();let attemptSequence=0;
const text = (value: unknown): value is string => typeof value === 'string' && !!value.trim();
function emit() { if (typeof window !== 'undefined') window.dispatchEvent(new Event(API_ROTATION_EVENT)); }
const mainApis = new WeakSet<object>();
/** Only the OS-owned configuration and explicit inherited routes get this authority. */
export function markMainTextApi(api: object): void { mainApis.add(api); }
export const isMainTextApi = (api?: object | null): boolean => !!api && mainApis.has(api);
export const mainApiRotationEnabled = (): boolean => typeof window !== 'undefined' && loadRotationSettings().enabled;
const automatedTextFeatures = new Set(['emotion', 'characterLife', 'lifeEpisodes', 'companionStartup', 'homeConversation',
    'memoryLight', 'memorySummary', 'healingMemory', 'memoryImport', 'storyArchive',
    'characterSchedule', 'temporaryFollowup', 'timeCapsule']);
export const supportsMainTextRotation = (featureId?: string, priority?: 'user' | 'background') =>
    priority !== 'background' && (!featureId || !automatedTextFeatures.has(featureId) || priority === 'user');

export function rotationPresets(): ApiPreset[] {
    try {const raw=JSON.parse(localStorage.getItem('os_api_presets')||'[]');return Array.isArray(raw)?raw.filter(p=>text(p?.id)&&text(p.name)&&p.config):[];}catch{return [];}
}
export function normalizeRotationSettings(raw: any, presets?: ApiPreset[], scope: RotationScope = 'main'): RotationSettings {
    const groupIds = new Set<string>();
    const groups: RotationGroup[] = [];
    if (Array.isArray(raw?.groups)) for (const g of raw.groups) {
        if (!text(g?.groupId) || groupIds.has(g.groupId) || !text(g.unifiedName) || !Array.isArray(g.members)) continue;
        groupIds.add(g.groupId);
        const members: RotationMember[] = [], memberIds=new Set<string>();
        for (const m of g.members) {
            if (!text(m?.presetId) || !text(m.confirmedActualModelId)) continue;
            const actual=normalizeApiModel(m.confirmedActualModelId);
            const memberId = JSON.stringify([m.presetId, actual]);
            if (memberIds.has(memberId)) continue;
            memberIds.add(memberId);
            const legacyProblem=presets&&!presets.some(p=>p.id===m.presetId&&normalizeApiModel(p.config.model)===actual);
            members.push({ presetId: m.presetId, confirmedActualModelId: actual,
                ...(m.modelScope==='group'?{modelScope:'group' as const,...(m.needsConfirmation===true?{needsConfirmation:true as const}:{})}
                    :presets?{modelScope:'group' as const,...(legacyProblem?{needsConfirmation:true as const}:{})}:{}) });
        }
        groups.push({ groupId: g.groupId, unifiedName: g.unifiedName.trim(), members,
            ...(g.maxAttempts === undefined ? {} : { maxAttempts: normalizeRotationMaxAttempts(g.maxAttempts) }) });
    }
    const disabledPresetIds = scope === 'main' && Array.isArray(raw?.disabledPresetIds)
        ? [...new Set<string>(raw.disabledPresetIds.filter(text))] : [];
    // Old settings retain the original per-request round-robin behavior.
    return { enabled: raw?.enabled === true, mode: raw?.mode === 'failover' ? 'failover' : 'round-robin', groups,
        ...(text(raw?.activeGroupId) ? { activeGroupId: raw.activeGroupId } : {}),
        ...(disabledPresetIds.length ? { disabledPresetIds } : {}) };
}
export function loadRotationSettings(scope: RotationScope = 'main'): RotationSettings {
    const key = storageKey(scope);
    try {const stored=localStorage.getItem(key),raw=stored===null?null:JSON.parse(stored);
        if(stored!==null&&(!raw||typeof raw!=='object'||Array.isArray(raw)||typeof raw.enabled!=='boolean'))throw new Error('Invalid rotation settings');
        const settings=normalizeRotationSettings(raw,raw ? rotationPresets() : undefined, scope);
        // Freeze legacy model confirmations once. Ignore old group switches on read
        // and drop them on the next explicit save, without rewriting a selection on sight.
        const hasLegacyMappings = Array.isArray(raw?.groups) && raw.groups.some((group: any) =>
            Array.isArray(group?.members) && group.members.some((member: any) =>
                text(member?.presetId) && text(member.confirmedActualModelId) && member.modelScope !== 'group'));
        if (hasLegacyMappings) {
            const migrate = () => {
                try {
                    if (localStorage.getItem(key) === stored) {
                        localStorage.setItem(key, JSON.stringify(settings));
                    }
                } catch { /* read remains usable */ }
            };
            if (typeof navigator !== 'undefined' && navigator.locks?.request) {
                void navigator.locks.request(key, migrate).catch(() => {});
            } else migrate();
        }
        return settings;}
    catch { return { enabled: true, mode: 'round-robin', groups: [] }; }
}
export function saveRotationSettings(settings: RotationSettings, scope: RotationScope = 'main'): void {
    localStorage.setItem(storageKey(scope), JSON.stringify(normalizeRotationSettings(settings,rotationPresets(), scope)));
    emit();
}
/** Synchronous merge inside the existing local store; Web Locks serialize cooperating tabs. */
export async function mutateRotationSettings(change:(current:RotationSettings)=>RotationSettings, scope: RotationScope = 'main'):Promise<RotationSettings>{
    const commit=()=>{const next=change(loadRotationSettings(scope));saveRotationSettings(next, scope);return loadRotationSettings(scope);};
    if(typeof navigator!=='undefined'&&navigator.locks?.request)return navigator.locks.request(storageKey(scope),commit);
    return commit();
}
export async function saveRotationGroup(group:RotationGroup,expected:RotationGroup|null):Promise<RotationSettings>{
    return mutateRotationSettings(current=>{const existing=current.groups.find(g=>g.groupId===group.groupId);
        if(expected?JSON.stringify(existing)!==JSON.stringify(expected):!!existing)throw new Error('这个组已被修改或删除。草稿已保留，请取消后重新打开。');
        if(group.members.some(m=>!normalizeApiModel(m.confirmedActualModelId)))throw new Error('请填写每个渠道的本组实际模型');
        const saved={...group,unifiedName:group.unifiedName.trim()};
        if(!saved.unifiedName)throw new Error('请输入统一模型名');
        return {...current,groups:existing?current.groups.map(g=>g.groupId===saved.groupId?saved:g):[...current.groups,saved]};});
}
export function subscribeRotation(listener: () => void, scope: RotationScope = 'main'): () => void {
    const storage = (event: StorageEvent) => { if (!event.key || event.key === API_ROTATION_KEY || event.key === storageKey(scope) || event.key === 'os_api_presets') listener(); };
    window.addEventListener(API_ROTATION_EVENT, listener); window.addEventListener('storage', storage);
    return () => { window.removeEventListener(API_ROTATION_EVENT, listener); window.removeEventListener('storage', storage); };
}
function validUrl(base: string): boolean {
    try { const u = new URL(base); return ['https:', 'http:'].includes(u.protocol) && !u.username && !u.password && !u.search && !u.hash; }
    catch { return false; }
}
export function rotationConnectionProblem(preset?:ApiPreset):string{
    if (!preset) return '预设已删除';
    if (llmApiType(preset.config) === 'anthropic') return '原生接口暂不参与轮询';
    if (!normalizeApiCredential(preset.config?.apiKey)) return '未配置 Key';
    if (!validUrl(normalizeApiBaseUrl(preset.config?.baseUrl))) return 'URL 无效';
    return '';
}
export function rotationMemberProblem(member: RotationMember, preset?: ApiPreset): string {
    const connection=rotationConnectionProblem(preset);if(connection)return connection;
    if(member.needsConfirmation||member.modelScope!=='group'&&normalizeApiModel(preset!.config.model)!==member.confirmedActualModelId)return '旧映射需重新确认';
    return normalizeApiModel(member.confirmedActualModelId)?'':'未选择本组实际模型';
}
function connectionIdentity(url:string,key:string,model:string):string{
    const tuple=JSON.stringify([new URL(url).href,normalizeApiCredential(key),normalizeApiModel(model)]);
    if(!identities.has(tuple))identities.set(tuple,crypto.randomUUID());return identities.get(tuple)!;
}
// The main settings own the pause list, regardless of either pool's enabled state.
const pausedPresetIds = (scope: RotationScope, settings: RotationSettings) =>
    (scope === 'main' ? settings : loadRotationSettings()).disabledPresetIds ?? [];

function groupCandidates(group: RotationGroup, presets: ApiPreset[], scope: RotationScope, disabledPresetIds: readonly string[]): Candidate[] {
    const seen = new Set<string>(), result: Candidate[] = [];
    for (const member of group.members) {
        if (disabledPresetIds.includes(member.presetId)) continue;
        const preset = presets.find(p => p.id === member.presetId);
        if (rotationMemberProblem(member, preset) || !preset) continue;
        const base = normalizeApiBaseUrl(preset.config.baseUrl), apiKey = normalizeApiCredential(preset.config.apiKey), model = normalizeApiModel(member.confirmedActualModelId);
        const apiType = preset.config.apiType === 'gemini-native' ? 'gemini-native' : preset.config.apiType === 'gemini-compatible' ? 'gemini-compatible' : llmApiType(preset.config) === 'openai-official' ? 'openai-official' : 'openai';
        const url = `${normalizeLlmBaseUrl(base, apiType)}/chat/completions`;
        const signature = connectionIdentity(url, apiKey, model);
        if (seen.has(signature)) continue;
        seen.add(signature);
        // Credentials only exist in the frozen in-memory request snapshot, never settings or health state.
        result.push({ id: scope === 'secondary' ? JSON.stringify([preset.id, model]) : preset.id, presetId: preset.id,
            name: scope === 'secondary' ? `${preset.name} · ${model}` : preset.name,
            url, apiKey, apiType, model, identity:signature });
    }
    return result;
}
export function validRotationMemberCount(group: RotationGroup, presets: ApiPreset[], scope: RotationScope = 'main', disabledPresetIds: readonly string[] = []): number {
    return groupCandidates(group, presets, scope, disabledPresetIds).length;
}
const poolVersion=(candidates:Candidate[])=>JSON.stringify(candidates.map(c=>[c.id,c.identity]));
function candidateHealth(candidate: Candidate) {
    if(!health.has(candidate.identity))health.set(candidate.identity,{cooldownUntil:0,sequence:0});
    return health.get(candidate.identity)!;
}
export function rotationHealth(presetId: string, preset=rotationPresets().find(p=>p.id===presetId), actualModelId=preset?.config.model): { cooldownUntil: number; status?: number; lastSuccessAt?: number } {
    let h:ReturnType<typeof candidateHealth>|undefined;
    if(preset&&!rotationConnectionProblem(preset)&&actualModelId)h=health.get(connectionIdentity(`${normalizeApiBaseUrl(preset.config.baseUrl)}/chat/completions`,preset.config.apiKey,actualModelId));
    return { cooldownUntil: h?.cooldownUntil || 0, status: h?.status, lastSuccessAt: h?.lastSuccessAt };
}
export function rotationLastSuccess(groupId: string, scope: RotationScope = 'main'): string | undefined {
    const saved = lastSuccess.get(cursorKey(scope, groupId));
    if (!saved) return undefined;
    const settings = loadRotationSettings(scope);
    const group = settings.groups.find(g => g.groupId === groupId);
    return group && saved.poolVersion === poolVersion(groupCandidates(group, rotationPresets(), scope, pausedPresetIds(scope, settings)))
        ? saved.presetId : undefined;
}
function beginAttempt(candidate:Candidate){if(candidate.attemptSequence===undefined){const state=candidateHealth(candidate);candidate.attemptSequence=++attemptSequence;state.sequence=candidate.attemptSequence;}return candidateHealth(candidate);}

function activePool(settings: RotationSettings, presets: ApiPreset[], now: number, scope: RotationScope = 'main') {
    const group = settings.groups.find(g => g.groupId === settings.activeGroupId);
    const disabledPresetIds = pausedPresetIds(scope, settings);
    const candidates = group ? groupCandidates(group, presets, scope, disabledPresetIds) : [];
    const hasPausedPreset = group?.members.some(m => disabledPresetIds.includes(m.presetId));
    const emptyPoolProblem = scope === 'secondary'
        ? hasPausedPreset ? '副 API 池没有可用渠道，请在主 API 设置中恢复渠道或编辑副池' : '副 API 池没有可用渠道，请编辑副池'
        : hasPausedPreset ? '当前轮询组没有可用渠道，请恢复渠道或切换轮询组' : '当前轮询组没有可用渠道，请编辑该组';
    const earliest = candidates.length ? Math.min(...candidates.map(c => candidateHealth(c).cooldownUntil)) : 0;
    const retryAt = earliest > now ? earliest : undefined;
    const problem = !settings.activeGroupId
        ? settings.groups.length ? '请选择当前轮询组' : '暂无轮询组，请先新建'
        : !group ? '当前轮询组已删除，请重新选择'
        : scope === 'main' && !group.members.length ? '当前轮询组没有渠道，请编辑该组'
        : !candidates.length ? emptyPoolProblem
        : retryAt ? '当前轮询组的渠道均在冷却中' : '';
    return { group, candidates, problem, retryAt };
}

/** Read the earliest eligible channel without reserving it or making a probe. */
export function rotationRetryAt(scope: RotationScope): number | undefined {
    const settings = loadRotationSettings(scope);
    return settings.enabled ? activePool(settings, rotationPresets(), Date.now(), scope).retryAt : undefined;
}

export function currentApiRotation(settings = loadRotationSettings(), presets?: ApiPreset[], now = Date.now()) {
    if (!settings.enabled) return { enabled: false, unifiedName: '', problem: '' };
    const { group, problem } = activePool(settings, presets ?? rotationPresets(), now);
    return { enabled: settings.enabled, unifiedName: group?.unifiedName || '', problem };
}

/** Readiness only: never reserves a channel or starts a request. Secondary tasks may run in a hidden page. */
export function secondaryApiRotation(settings = loadRotationSettings('secondary'), presets = rotationPresets()) {
    const { group, candidates, problem } = activePool(settings, presets, Date.now(), 'secondary');
    const unavailable = !settings.enabled ? '尚未配置副 API 轮询池' : problem;
    const first = candidates[0];
    return {
        problem: unavailable,
        name: group?.unifiedName || '副 API 轮询池',
        version: JSON.stringify([group?.groupId, poolVersion(candidates), group?.maxAttempts, settings.mode, settings.enabled]),
        api: !unavailable && first ? { baseUrl: first.url.replace(/\/chat\/completions$/, ''), apiKey: first.apiKey, model: first.model, apiType: first.apiType } : null,
    };
}

export class ApiRotationUnavailable extends Error {
    constructor(reason: string, readonly outputObserved = false, readonly cooldownScope?: RotationScope) { super(`API 轮询不可用：${reason}`); }
}

function afterIndex<T>(items: T[], index: number): T[] {
    return [...items.slice(index + 1), ...items.slice(0, index + 1)];
}

function orderRotationCandidates(candidates: Candidate[], cursor: RotationCursor, mode: RotationMode, now: number, limit: number, scope: RotationScope): Candidate[] {
    const channels = new Map<string, Candidate[]>();
    for (const candidate of candidates) {
        const models = channels.get(candidate.presetId);
        if (models) models.push(candidate);
        else channels.set(candidate.presetId, [candidate]);
    }
    const presetIds = [...channels.keys()];
    const lastChannel = mode === 'round-robin' ? presetIds.indexOf(cursor.lastPresetId ?? '') : -1;
    const queues = afterIndex(presetIds, lastChannel).map(id => {
        const models = channels.get(id)!;
        const previous = cursor.models.get(id)?.identity;
        return afterIndex(models, models.findIndex(model => model.identity === previous))
            .filter(model => candidateHealth(model).cooldownUntil <= now);
    }).filter(queue => queue.length);

    const ordered: Candidate[] = [];
    while (queues.length && ordered.length < limit) {
        const queue = queues.shift()!;
        const candidate = queue.shift()!;
        // The secondary pool saves the last channel's remaining models for a new request.
        if (scope === 'secondary' && ordered[ordered.length - 1]?.presetId === candidate.presetId) break;
        ordered.push(candidate);
        if (queue.length) queues.push(queue);
    }
    return ordered;
}

/** After manual relay: proven foreground main text, or an explicitly selected auxiliary pool. */
export function planApiRotation(options: RequestInit, now = Date.now(), scope: RotationScope = 'main', expectedVersion?: string): RotationPlan | null {
    if (typeof window === 'undefined') return null;
    const settings = loadRotationSettings(scope);
    if (!settings.enabled) {
        if (scope === 'secondary') throw new ApiRotationUnavailable('尚未配置副 API 轮询池');
        return null;
    }
    if (scope === 'main' && typeof document !== 'undefined' && document.visibilityState === 'hidden') throw new ApiRotationUnavailable('请回到前台后重试');
    if (scope === 'secondary' && expectedVersion && secondaryApiRotation(settings).version !== expectedVersion)
        throw new ApiRotationUnavailable('副 API 轮询池已更改，请重新发起');
    const { group, candidates, problem, retryAt } = activePool(settings, rotationPresets(), now, scope);
    if (problem || !group) throw new ApiRotationUnavailable(problem || '缺少当前轮询组', false, retryAt ? scope : undefined);
    try {
        if (options.method?.toUpperCase() !== 'POST' || typeof options.body !== 'string') throw new Error();
        const body = JSON.parse(options.body), headers = new Headers(options.headers);
        if (!Array.isArray(body.messages) || !body.messages.length || body.audio != null
            || (body.modalities != null && (!Array.isArray(body.modalities) || body.modalities.some((kind: unknown) => kind !== 'text')))
            || !body.messages.some((m: any) => typeof m?.content === 'string' && m.content.trim()
                || Array.isArray(m?.content) && m.content.some((part: any) => typeof part?.text === 'string' && part.text.trim())
                || m?.tool_calls?.length || m?.tool_call_id)
            || body.messages.some((m: any) => !m || !['system', 'developer', 'user', 'assistant', 'tool', 'function'].includes(m.role) || m.audio != null || (m.content != null && typeof m.content !== 'string'
                && !(Array.isArray(m.content) && m.content.every((p: any) => p?.type === 'text' && typeof p.text === 'string'))))
            || ['x-api-key', 'api-key', 'cookie', 'proxy-authorization'].some(key => headers.has(key))) throw new Error();
    } catch { throw new ApiRotationUnavailable('当前请求超出兼容文字范围'); }
    const version = poolVersion(candidates), mode = settings.mode || 'round-robin';
    const key = `${mode}:${cursorKey(scope, group.groupId)}`;
    const previous = cursors.get(key);
    const cursor: RotationCursor = previous?.poolVersion === version ? previous
        : { poolVersion: version, latestRequest: 0, models: new Map() };
    cursors.set(key, cursor);
    const maxAttempts = normalizeRotationMaxAttempts(group.maxAttempts);
    const ordered = orderRotationCandidates(candidates, cursor, mode, now, maxAttempts, scope);
    const request = ++cursor.latestRequest;
    const reserve = (candidate: Candidate) => {
        // An older retry may advance its own channel, but never rewind a newer reservation.
        if (request === cursor.latestRequest) cursor.lastPresetId = candidate.presetId;
        if (request >= (cursor.models.get(candidate.presetId)?.request ?? 0)) {
            cursor.models.set(candidate.presetId, { identity: candidate.identity, request });
        }
    };
    reserve(ordered[0]);
    return { scope, groupId: group.groupId, poolVersion: version, requestId: `rotation-${crypto.randomUUID()}`, mode,
        sourcePresetName: group.unifiedName, maxAttempts, candidates: ordered, reserve };
}
export function rotationAttempt(plan: RotationPlan, index: number, options: RequestInit): { url: string; options: import('./llmEndpoint').LlmRequestInit; trace: RotationTrace } {
    const candidate = plan.candidates[index];
    plan.reserve(candidate);
    beginAttempt(candidate);
    const headers = new Headers(options.headers); headers.set('Authorization', `Bearer ${candidate.apiKey}`);
    return { url: candidate.url, options: { ...options, __sullyApiType: candidate.apiType, headers, body: JSON.stringify({ ...JSON.parse(String(options.body)), model: candidate.model }) },
        trace: { requestId: plan.requestId, attempt: index + 1, sourcePresetName: plan.sourcePresetName, presetName: candidate.name } };
}
export const canFailoverRotation = (status: number): boolean => Number.isFinite(status) && status >= 300;
export function failRotationCandidate(plan: RotationPlan, index: number, status: number, retryAfter: string | null, now = Date.now()): void {
    const candidate = plan.candidates[index], state = beginAttempt(candidate);
    if(state.sequence!==candidate.attemptSequence)return;
    const seconds = retryAfter?.trim() ? Number(retryAfter) : NaN;
    const until = Number.isFinite(seconds) && seconds >= 0 ? now + seconds * 1000 : Date.parse(retryAfter || '');
    const delay = Number.isFinite(until) && until >= now ? Math.min(until - now, 24 * 60 * 60_000) : status === 429 ? 60_000 : 30_000;
    health.set(candidate.identity, { ...state, status, cooldownUntil: now + delay }); emit();
}
export function succeedRotation(plan: RotationPlan, index: number, now = Date.now()): void {
    const candidate = plan.candidates[index], state = beginAttempt(candidate);
    const scope = plan.scope || 'main', key = cursorKey(scope, plan.groupId);
    const settings=loadRotationSettings(scope),currentGroup=settings.groups.find(g=>g.groupId===plan.groupId);
    const currentPool=!!currentGroup&&poolVersion(groupCandidates(currentGroup,rotationPresets(),scope,pausedPresetIds(scope, settings)))===plan.poolVersion;
    if (currentPool) plan.reserve(candidate);
    if(state.sequence===candidate.attemptSequence)health.set(candidate.identity, { ...state, status: 200, cooldownUntil: 0, lastSuccessAt: now });
    const prior = lastSuccess.get(key);
    if(currentPool && (!prior || prior.sequence <= candidate.attemptSequence!))
        lastSuccess.set(key, {presetId:candidate.id,poolVersion:plan.poolVersion,sequence:candidate.attemptSequence!});
    emit();
    if (scope === 'main' && index > 0 && typeof window !== 'undefined') {
        const first = plan.candidates[0];
        const sameName = first.name === candidate.name;
        window.dispatchEvent(new CustomEvent(API_ROTATION_NOTICE, { detail: {
            from: sameName ? `${first.name} · ${first.model}` : first.name,
            to: sameName ? `${candidate.name} · ${candidate.model}` : candidate.name,
        } }));
    }
}

export function deriveMainTextApi<T extends object>(derived: T, source?: object | null): T {
    if (isMainTextApi(source)) markMainTextApi(derived);
    return derived;
}
export function setApiSiteInterval(baseUrl: string, seconds: number) {
    const host = apiSite(baseUrl);
    if (!host || !Number.isFinite(seconds) || seconds < 0 || seconds > Number.MAX_SAFE_INTEGER / 1000)
        throw new Error('请输入有效的请求间隔');
    return mutateRotationSettings(settings => ({ ...settings, siteIntervals: { ...settings.siteIntervals, [host]: seconds } }));
}
