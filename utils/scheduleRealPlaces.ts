import { createLocalId } from './localId';
import type { CharacterLifePlace, CharacterProfile, CharacterRealPlaceSchedule, ScheduleRealPlace } from '../types';
import { wgs84ToAmap } from './amapCoordinates';
import { loadUserLocationConfig, locationDistanceMeters, type UserPrivacyRegion } from './userLocationPrivacy';

export type PlaceCategory = ScheduleRealPlace['category'];
export type PlaceRegion = NonNullable<CharacterRealPlaceSchedule['region']>;
export type PlaceCandidate = ScheduleRealPlace & { longitude: number; latitude: number };
export type PlaceProvider = ScheduleRealPlace['source'];

/** An explicitly saved empty list means the user removed every starter. */
export function editableLifePlaces(config?: CharacterRealPlaceSchedule): CharacterLifePlace[] {
    if (config?.lifePlaces) return config.lifePlaces;
    const starters = { residence: '住处', work: '工作', school: '学习' };
    const entries: CharacterLifePlace[] = [];
    const provider = config?.provider || 'amap';
    const other = config?.savedLocations?.[provider === 'amap' ? 'geoapify' : 'amap'];
    const sources = [config, other];
    for (const kind of ['residence', 'work', 'school'] as const) {
        const purpose = starters[kind];
        const before = entries.length;
        for (const source of sources) {
            const place = source?.anchors?.[kind];
            if (!place) continue;
            entries.push({ id: `${kind}:${place.source}:${place.id}`, purpose, name: place.name, binding: { place, region: source?.region } });
        }
        if (entries.length === before) entries.push({ id: kind, purpose, name: '' });
    }
    for (const source of sources) {
        for (const place of source?.anchors?.favorites || []) {
            entries.push({ id: `favorite:${place.source}:${place.id}`, purpose: '', name: place.name, binding: { place, region: source?.region } });
        }
    }
    return entries;
}

const AMAP_ORIGIN = 'https://restapi.amap.com';
const CALLBACK = '__sullySchedulePlace';
const CATEGORY: Record<PlaceCategory, { keyword: string; prefix: string }> = {
    school: { keyword: '学校', prefix: '1412' },
    work: { keyword: '公司', prefix: '17' },
    food: { keyword: '餐饮', prefix: '05' },
    shop: { keyword: '便利店|书店', prefix: '06' },
    park: { keyword: '公园', prefix: '11' },
    residence: { keyword: '住宅', prefix: '1203' },
    place: { keyword: '公园', prefix: '' },
};
const clean = (value: unknown, length = 80): string => typeof value === 'string'
    ? value.replace(/[\r\n<>\u0000-\u001f]/g, ' ').trim().slice(0, length) : '';
const validKey = (key: string) => /^[a-zA-Z0-9_-]{1,128}$/.test(key);
const validId = (id: string) => /^[A-Za-z0-9]{6,32}$/.test(id);
const validGeoId = (id: unknown): id is string => typeof id === 'string' && /^[a-zA-Z0-9_-]{6,512}$/.test(id);
const validRegion = (region: PlaceRegion | undefined): region is PlaceRegion => !!region
    && /^[\u4e00-\u9fa5·]{2,30}$/.test(region.name)
    && /^\d{6}$/.test(region.adcode);
export const validProviderRegion = (region: PlaceRegion | undefined, provider: PlaceProvider): region is PlaceRegion => provider === 'amap'
    ? validRegion(region) && region.source !== 'geoapify'
    : provider === 'geoapify' && !!region && region.source === 'geoapify' && !!clean(region.name) && validGeoId(region.placeId) && /^[a-z]{2}$/.test(region.countryCode || '');

const PROVINCES: Record<string, string> = Object.fromEntries('11:北京市 12:天津市 13:河北省 14:山西省 15:内蒙古自治区 21:辽宁省 22:吉林省 23:黑龙江省 31:上海市 32:江苏省 33:浙江省 34:安徽省 35:福建省 36:江西省 37:山东省 41:河南省 42:湖北省 43:湖南省 44:广东省 45:广西壮族自治区 46:海南省 50:重庆市 51:四川省 52:贵州省 53:云南省 54:西藏自治区 61:陕西省 62:甘肃省 63:青海省 64:宁夏回族自治区 65:新疆维吾尔自治区 71:台湾省 81:香港特别行政区 82:澳门特别行政区'.split(' ').map(entry => entry.split(':')));
export function scheduleRegionLabel(region: PlaceRegion): string {
    return region.label || [...new Set([PROVINCES[region.adcode.slice(0, 2)], region.name].filter(Boolean))].join(' · ') + (region.source === 'geoapify' ? '' : `（${region.adcode}）`);
}

export function schedulePlaceUrl(place: ScheduleRealPlace): string | undefined {
    if (place.source === 'geoapify' && validGeoId(place.id)) return `https://www.openstreetmap.org/search?query=${encodeURIComponent([place.name, place.city, place.district].filter(Boolean).join(' '))}`;
    return amapPlaceUrl(place);
}

export function amapPlaceUrl(place: ScheduleRealPlace): string | undefined {
    if (place.source !== 'amap' || !validId(place.id)) return;
    return `https://uri.amap.com/marker?poiid=${encodeURIComponent(place.id)}&src=SullyOS&callnative=0`;
}

/** Only fixed official paths; the opaque frame never receives privacy circles or character data. */
export function buildScheduleAmapUrl(path: '/v3/place/text' | '/v3/place/detail' | '/v3/config/district', key: string, params: Record<string, string>): string {
    if (!validKey(key)) throw new Error('请在真实定位设置中填写高德 Web服务 Key');
    const url = new URL(path, AMAP_ORIGIN);
    url.searchParams.set('key', key);
    url.searchParams.set('output', 'JSON');
    url.searchParams.set('callback', CALLBACK);
    for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value);
    // POI validation needs adcode, which v3 only guarantees in the extended response.
    if (path !== '/v3/config/district') url.searchParams.set('extensions', 'all');
    return url.href;
}

export function queryScheduleAmap(url: string, signal?: AbortSignal): Promise<any> {
    if (new URL(url).origin !== AMAP_ORIGIN || !['/v3/place/text', '/v3/place/detail', '/v3/config/district'].includes(new URL(url).pathname))
        return Promise.reject(new Error('地图接口不可用'));
    return new Promise((resolve, reject) => {
        if (signal?.aborted) { reject(new Error('地图查询已取消')); return; }
        const frame = document.createElement('iframe');
        frame.hidden = true;
        frame.setAttribute('sandbox', 'allow-scripts');
        frame.referrerPolicy = 'no-referrer';
        frame.title = '角色地点查询';
        const token = crypto.randomUUID();
        let settled = false;
        const timer = window.setTimeout(() => finish(new Error('地图查询超时')), 8000);
        const finish = (error?: Error, result?: any) => {
            if (settled) return;
            settled = true;
            window.clearTimeout(timer);
            window.removeEventListener('message', receive);
            signal?.removeEventListener('abort', abort);
            frame.remove();
            if (error) reject(error); else resolve(result);
        };
        const abort = () => finish(new Error('地图查询已取消'));
        const receive = (event: MessageEvent) => {
            if (event.source !== frame.contentWindow || event.data?.token !== token) return;
            if (event.data.error) finish(new Error('地图网络不可用'));
            else finish(undefined, event.data.result);
        };
        window.addEventListener('message', receive);
        signal?.addEventListener('abort', abort, { once: true });
        const encode = (value: string) => JSON.stringify(value).replace(/</g, '\\u003c');
        frame.srcdoc = `<!doctype html><html><head><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' https://restapi.amap.com; connect-src 'none'; img-src 'none'; form-action 'none'; base-uri 'none'"></head><body><script>
            const token=${encode(token)};
            window.${CALLBACK}=result=>parent.postMessage({token,result},'*');
            const script=document.createElement('script');
            script.referrerPolicy='no-referrer';
            script.src=${encode(url)};
            script.onerror=()=>parent.postMessage({token,error:true},'*');
            document.body.appendChild(script);
        <\/script></body></html>`;
        try { document.body.appendChild(frame); }
        catch { finish(new Error('地图查询不可用')); }
    });
}

function assertAmapResponse(data: any): void {
    if (String(data?.status) === '1') return;
    const code = String(data?.infocode);
    if (['10001', '10002', '10009', '10012', '10013'].includes(code)) throw new Error('高德 Key 可用于原定位，不代表已开通 POI 搜索；请检查 Web服务权限');
    if (['10003', '10004', '10010', '10014'].includes(code)) throw new Error('高德地点搜索已达额度或频率限制');
    throw new Error('高德地点搜索暂不可用');
}

export function parseScheduleRegions(data: any): PlaceRegion[] {
    assertAmapResponse(data);
    const output: PlaceRegion[] = [];
    const walk = (items: any[], depth: number) => {
        if (depth > 1) return;
        for (const item of items) {
            const region = { name: clean(item?.name, 30), adcode: clean(item?.adcode, 6) };
            if ((['city', 'district'].includes(item?.level) || item?.level === 'province' && /^(北京市|上海市|天津市|重庆市)$/.test(region.name)) && validRegion(region)) output.push(region);
            if (Array.isArray(item?.districts)) walk(item.districts, depth + 1);
        }
    };
    walk(Array.isArray(data?.districts) ? data.districts : [], 0);
    return [...new Map(output.map(region => [region.adcode, region])).values()];
}

export async function searchScheduleRegions(keyword: string, signal?: AbortSignal, provider: PlaceProvider = 'amap'): Promise<PlaceRegion[]> {
    if (provider === 'geoapify') {
        if (!keyword.trim() || keyword.trim().length > 100) throw new Error('请输入国家、城市或区县名称');
        const data = await requestGeo('/v1/geocode/search', { text: keyword.trim(), type: 'locality', limit: '10', lang: 'zh' }, signal);
        return (Array.isArray(data?.features) ? data.features : []).flatMap((feature: any): PlaceRegion[] => {
            const p = feature?.properties;
            if (!['city', 'district', 'suburb', 'county', 'state'].includes(p?.result_type) || !validGeoId(p?.place_id) || !/^[a-z]{2}$/.test(p?.country_code)) return [];
            const name = clean(p[p.result_type] || p.name);
            if (!name) return [];
            return [{ name, adcode: '', source: 'geoapify', placeId: p.place_id, countryCode: p.country_code, label: [...new Set([p.country, p.state, p.county, p.city, p.district, p.suburb, name].map(value => clean(value)).filter(Boolean))].join(' · ') }];
        });
    }
    if (!/^[\u4e00-\u9fa5·]{2,30}$/.test(keyword.trim())) throw new Error('请输入城市或区县名称');
    const key = loadUserLocationConfig().amapKey;
    if (!key) throw new Error('请先在真实定位设置填写高德 Web服务 Key');
    const data = await queryScheduleAmap(buildScheduleAmapUrl('/v3/config/district', key, {
        keywords: keyword.trim(), subdistrict: '1', extensions: 'base', page: '1', offset: '10',
    }), signal);
    const found = parseScheduleRegions(data);
    const cities = new Map<string, string>();
    for (const region of found) {
        const cityCode = region.adcode.slice(0, 4) + '00';
        if (!region.adcode.endsWith('00') && !['11', '12', '31', '50'].includes(region.adcode.slice(0, 2)) && !cities.has(cityCode)) {
            const parents = parseScheduleRegions(await queryScheduleAmap(buildScheduleAmapUrl('/v3/config/district', key, { keywords: cityCode, subdistrict: '0', extensions: 'base' }), signal));
            cities.set(cityCode, parents.find(parent => parent.adcode === cityCode)?.name || '');
        }
    }
    return found.map(region => ({ ...region, label: [...new Set([PROVINCES[region.adcode.slice(0, 2)], cities.get(region.adcode.slice(0, 4) + '00'), region.name].filter(Boolean))].join(' · ') + `（${region.adcode}）` }));
}

/** AMap reports GCJ02. Invert locally, with a conservative 300m boundary margin. */
export function amapToWgs84(longitude: number, latitude: number): [number, number] {
    let wgsLongitude = longitude, wgsLatitude = latitude;
    for (let i = 0; i < 6; i++) {
        const [gcjLongitude, gcjLatitude] = wgs84ToAmap(wgsLongitude, wgsLatitude);
        wgsLongitude += longitude - gcjLongitude;
        wgsLatitude += latitude - gcjLatitude;
    }
    return [wgsLongitude, wgsLatitude];
}
function outsideHiddenRegions(longitude: number, latitude: number, regions: UserPrivacyRegion[]): boolean {
    const [wgsLongitude, wgsLatitude] = amapToWgs84(longitude, latitude);
    return regions.every(region => locationDistanceMeters(
        { longitude: wgsLongitude, latitude: wgsLatitude }, region,
    ) > region.radiusKm * 1000 + 300);
}

const HIDDEN_PLACE_REASON = '位于本机隐藏范围内（含边界余量）';
const isMunicipalRegion = (area: PlaceRegion) => ['110000', '120000', '310000', '500000', '810000', '820000'].includes(area.adcode);
const placePrivacyKey = (place: ScheduleRealPlace) => `os_schedule_place_privacy_v1:${place.source}:${place.id}`;
let sessionCircles: { geometry: string; stamp: string } | undefined;
async function circleStamp(regions: UserPrivacyRegion[]): Promise<string | undefined> {
    if (!regions.length) return;
    const geometry = [...regions].sort((a, b) => a.id.localeCompare(b.id))
        .map(({ id, longitude, latitude, radiusKm }) => [id, longitude, latitude, radiusKm]);
    const serialized = JSON.stringify(geometry);
    if (globalThis.crypto?.subtle) {
        try {
            const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(serialized));
            return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
        } catch { /* Fall back to a stamp scoped to the current page. */ }
    }
    // Local HTTP can lack SubtleCrypto. Do not persist the underlying circle geometry.
    if (sessionCircles?.geometry !== serialized) sessionCircles = { geometry: serialized, stamp: createLocalId() };
    return sessionCircles.stamp;
}

const sameMapRegion = (a?: PlaceRegion, b?: PlaceRegion) => !!a && !!b && (a.source || 'amap') === (b.source || 'amap')
    && (a.source === 'geoapify' ? !!a.placeId && a.placeId === b.placeId : a.adcode === b.adcode);

/** Within an AMap city the narrower of the two explicit areas wins. */
function sharedActivityRegion(mapArea: PlaceRegion, lifeArea?: PlaceRegion): PlaceRegion | undefined {
    if (!lifeArea || sameMapRegion(mapArea, lifeArea)) return mapArea;
    if (mapArea.source === 'geoapify' || lifeArea.source === 'geoapify') return;
    const contains = (city: PlaceRegion, area: PlaceRegion) => city.adcode.endsWith('00') &&
        area.adcode.startsWith(city.adcode.slice(0, isMunicipalRegion(city) ? 2 : 4));
    if (contains(mapArea, lifeArea)) return lifeArea;
    if (contains(lifeArea, mapArea)) return mapArea;
}

function requestGeoPlaces(region: PlaceRegion, category: PlaceCategory, keyword?: string) {
    return requestGeo('/v2/places', { categories: GEO_CATEGORIES[category], filter: `place:${region.placeId}`, limit: '25', lang: 'zh',
        ...(keyword?.trim() ? { name: keyword.trim().slice(0, 100) } : {}) });
}

type PlaceRejection = '资料不完整' | '区域不符' | '类别不符' | '位于本机隐藏范围内（含边界余量）';

export function parseSchedulePlaces(data: any, region: PlaceRegion, category: PlaceCategory, regions: UserPrivacyRegion[], rejected?: Set<PlaceRejection>): PlaceCandidate[] {
    assertAmapResponse(data);
    if (!validRegion(region)) return [];
    const results = Array.isArray(data?.pois) ? data.pois : [];
    return results.slice(0, 25).flatMap((poi: any) => {
        const id = clean(poi?.id, 32), name = clean(poi?.name), city = clean(poi?.cityname) || clean(poi?.pname), district = clean(poi?.adname);
        const adcode = clean(poi?.adcode, 6), typecode = clean(poi?.typecode, 16);
        const sameCityCode = region.adcode.endsWith('0000')
            ? adcode.slice(0, 2) === region.adcode.slice(0, 2)
            : adcode.slice(0, 4) === region.adcode.slice(0, 4);
        const matchRegion = adcode === region.adcode || (city === region.name || clean(poi?.pname) === region.name) && sameCityCode;
        const coords = typeof poi?.location === 'string' ? poi.location.split(',').map(Number) : [];
        const [longitude, latitude] = coords;
        const kind = clean(poi?.type, 120);
        let reason: PlaceRejection | undefined;
        if (!validId(id) || !name || !city || !/^\d{6}$/.test(adcode) || !/^\d{6}(?:\||$)/.test(typecode) || coords.length !== 2
            || !Number.isFinite(longitude) || !Number.isFinite(latitude)
            || longitude < 73 || longitude > 136 || latitude < 3 || latitude > 54) reason = '资料不完整';
        else if (!matchRegion) reason = '区域不符';
        else if (!typecode.startsWith(CATEGORY[category].prefix) || category === 'park' && !!kind && !/公园|风景名胜/.test(kind)) reason = '类别不符';
        else if (!outsideHiddenRegions(longitude, latitude, regions)) reason = '位于本机隐藏范围内（含边界余量）';
        if (reason) {
            rejected?.add(reason);
            return [];
        }
        return [{ source: 'amap' as const, id, name, city, district, category, longitude, latitude }];
    });
}

export function getScheduleMapAccess(char: CharacterProfile, region = char.realPlaceSchedule?.region, deviceConfig?: ReturnType<typeof loadUserLocationConfig>): { key: string; region: PlaceRegion; hidden: UserPrivacyRegion[]; provider: PlaceProvider } | undefined {
    const provider = char.realPlaceSchedule?.provider || 'amap';
    if (char.scheduleStyle === 'mindful' || !char.realPlaceSchedule?.enabled || !validProviderRegion(region, provider)) return;
    // An invalid privacy config fails closed, including when device location itself is disabled.
    const config = deviceConfig ?? loadUserLocationConfig();
    const key = provider === 'geoapify' ? config.geoapifyKey : config.amapKey;
    if (!key || !validKey(key)) return;
    return { key, region, hidden: config.regions, provider };
}

export function isSchedulePlaceSafetyCurrent(snapshot: string): boolean {
    try { return JSON.stringify(loadUserLocationConfig()) === snapshot; }
    catch { return false; }
}

const cache = new Map<string, { at: number; data: any }>();
const inFlight = new Map<string, Promise<any>>();
const GEO_CATEGORIES: Record<PlaceCategory, string> = {
    residence: 'building.residential,building.dormitory,accommodation.apartment',
    place: 'commercial,catering,leisure,entertainment,sport,tourism,education,activity,building',
    school: 'education.school,education.university,education.college', work: 'office',
    food: 'catering', shop: 'commercial', park: 'leisure.park',
};
async function requestGeo(path: '/v1/geocode/search' | '/v2/places', params: Record<string, string>, signal?: AbortSignal): Promise<any> {
    const key = loadUserLocationConfig().geoapifyKey;
    if (!key || !validKey(key)) throw new Error('请先在真实定位设置保存 Geoapify Key');
    const url = new URL(path, 'https://api.geoapify.com');
    url.searchParams.set('apiKey', key);
    for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value);
    const address = url.href;
    const entry = cache.get(address);
    if (entry && Date.now() - entry.at < 5 * 60_000) return entry.data;
    const pending = !signal && inFlight.get(address);
    if (pending) return pending;
    const request = (async () => {
        const controller = new AbortController();
        const abort = () => controller.abort();
        if (signal?.aborted) abort();
        signal?.addEventListener('abort', abort, { once: true });
        const timer = window.setTimeout(abort, 8000);
        try {
            const request = { signal: controller.signal, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', __sullyPrivateTransient: true, __sullyHandlesFailure: true } as RequestInit;
            const response = await fetch(address, request);
            if ([401, 403].includes(response.status)) throw new Error('Geoapify Key 无效或未授权地点搜索');
            if (response.status === 429) throw new Error('Geoapify 地点搜索已达额度或频率限制');
            if (!response.ok) throw new Error('Geoapify 地点搜索暂不可用');
            const data = await response.json();
            if (!Array.isArray(data?.features)) throw new Error('Geoapify 未返回有效地点数据');
            if (cache.size > 20) cache.clear();
            cache.set(address, { at: Date.now(), data });
            return data;
        } catch (error) {
            // Do not forward fetch errors: they can contain the request URL/key.
            if (error instanceof Error && error.message.startsWith('Geoapify ')) throw error;
            throw new Error('Geoapify 网络不可用或查询已取消／超时');
        } finally {
            window.clearTimeout(timer);
            signal?.removeEventListener('abort', abort);
        }
    })().finally(() => { if (!signal) inFlight.delete(address); });
    if (!signal) inFlight.set(address, request);
    return request;
}

function parseGeoPlaces(data: any, region: PlaceRegion, category: PlaceCategory, hidden: UserPrivacyRegion[], rejected?: Set<PlaceRejection>): PlaceCandidate[] {
    const categories = GEO_CATEGORIES[category].split(',');
    return (Array.isArray(data?.features) ? data.features : []).slice(0, 25).flatMap((feature: any): PlaceCandidate[] => {
        const p = feature?.properties;
        const name = clean(p?.name), city = clean(p?.city || p?.town || p?.village || p?.county || p?.state);
        const longitude = p?.lon, latitude = p?.lat;
        if (!validGeoId(p?.place_id) || !name || !city || p?.country_code !== region.countryCode
            || !Array.isArray(p?.categories) || !p.categories.some((value: unknown) => typeof value === 'string' && categories.some(category => value === category || value.startsWith(category + '.')))
            || !Number.isFinite(longitude) || !Number.isFinite(latitude) || Math.abs(longitude) > 180 || Math.abs(latitude) > 90) return [];
        if (hidden.some(circle => locationDistanceMeters({ longitude, latitude }, circle) <= circle.radiusKm * 1000 + 300)) {
            rejected?.add(HIDDEN_PLACE_REASON);
            return [];
        }
        // Area membership is constrained by the selected public administrative place ID at the API.
        return [{ source: 'geoapify', id: p.place_id, name, city, district: clean(p.district || p.suburb), category, longitude, latitude }];
    });
}

async function requestPlace(url: string): Promise<any> {
    const entry = cache.get(url);
    if (entry && Date.now() - entry.at < 5 * 60_000) return entry.data;
    const pending = inFlight.get(url);
    if (pending) return pending;
    const request = queryScheduleAmap(url).then(data => {
        assertAmapResponse(data);
        if (cache.size > 20) cache.clear();
        cache.set(url, { at: Date.now(), data });
        return data;
    }).finally(() => inFlight.delete(url));
    inFlight.set(url, request);
    return request;
}

export async function searchSchedulePlaces(region: PlaceRegion, category: PlaceCategory, keyword?: string, provider: PlaceProvider = 'amap'): Promise<PlaceCandidate[]> {
    const config = loadUserLocationConfig();
    if (!validProviderRegion(region, provider)) throw new Error('请先选择当前地图服务的角色生活区域');
    if (provider === 'geoapify') {
        const data = await requestGeo('/v2/places', { categories: GEO_CATEGORIES[category], filter: `place:${region.placeId}`, limit: '25', lang: 'zh', ...(keyword?.trim() ? { name: keyword.trim().slice(0, 100) } : {}) });
        if (!isSchedulePlaceSafetyCurrent(JSON.stringify(config))) throw new Error('隐藏地点设置已变化，请重新查询');
        const found = parseGeoPlaces(data, region, category, config.regions);
        if (!found.length && data.features.length) throw new Error('地图返回的地点未通过区域、类别或本机安全校验，暂不提供固定建议；普通日程仍可使用');
        return found;
    }
    if (!config.amapKey) throw new Error('请先在真实定位设置保存高德 Web服务 Key');
    const url = buildScheduleAmapUrl('/v3/place/text', config.amapKey, {
        keywords: keyword?.trim().slice(0, 40) || CATEGORY[category].keyword,
        ...(CATEGORY[category].prefix ? { types: CATEGORY[category].prefix.padEnd(6, '0') } : {}), city: region.adcode, citylimit: 'true', offset: '25', page: '1',
    });
    const data = await requestPlace(url);
    if (JSON.stringify(loadUserLocationConfig()) !== JSON.stringify(config)) throw new Error('隐藏地点设置已变化，请重新查询');
    const rejected = new Set<PlaceRejection>();
    let found = parseSchedulePlaces(data, region, category, config.regions, rejected);
    // City-limited POI searches can still return other districts ahead of local matches.
    if ((category === 'school' || category === 'place' && keyword?.trim()) && !found.length && Number(data?.count) > 25) {
        const next = new URL(url); next.searchParams.set('page', '2');
        const second = await requestPlace(next.href);
        if (!isSchedulePlaceSafetyCurrent(JSON.stringify(config))) throw new Error('隐藏地点设置已变化，请重新查询');
        found = parseSchedulePlaces(second, region, category, config.regions, rejected);
    }
    if (!found.length && rejected.size) throw new Error(`高德返回了地点，但没有可选结果。筛除原因：${[...rejected].join('、')}。`);
    return found;
}

type SavedBinding = NonNullable<CharacterLifePlace['binding']>;

function savedPlaceInArea({ place, region }: SavedBinding, provider: PlaceProvider, area?: PlaceRegion): boolean {
    if (place.source !== provider || typeof place.id !== 'string' || !clean(place.name) || !clean(place.city) || !Object.prototype.hasOwnProperty.call(CATEGORY, place.category)
        || !(provider === 'amap' ? validId(place.id) : validGeoId(place.id))) return false;
    if (!area) return validProviderRegion(region, provider);
    if (!validProviderRegion(area, provider)) return false;
    if (region && (!validProviderRegion(region, provider) || !sharedActivityRegion(area, region))) return false;
    if (sameMapRegion(area, region)) return true;
    if (provider === 'geoapify') return false;
    if (!area.adcode.endsWith('00')) return place.district === area.name;
    return place.city === area.name || !!region && sameMapRegion(sharedActivityRegion(area, region), region);
}

export async function prepareSchedulePlaces(char: CharacterProfile, mapBindings: SavedBinding[] = [], area = char.realPlaceSchedule?.region): Promise<{ candidates: ScheduleRealPlace[]; warning?: string; safetySnapshot?: string }> {
    const settings = char.realPlaceSchedule;
    if (!settings?.enabled || char.scheduleStyle === 'mindful') return { candidates: [] };
    const provider = settings.provider || 'amap';
    const entries = editableLifePlaces(settings).filter(item => item.name.trim());
    const bindings = [...entries.flatMap(item => item.binding ? [item.binding] : []), ...mapBindings];
    const candidates = new Map<string, ScheduleRealPlace>();
    let config: ReturnType<typeof loadUserLocationConfig>, safetySnapshot: string, stamp: string | undefined;
    let access: ReturnType<typeof getScheduleMapAccess>;
    const hiddenSaved = new Set<string>();
    const pending = new Map<SavedBinding, PlaceRegion>();
    const recordCheck = (place: ScheduleRealPlace, hidden: boolean) => {
        if (!stamp) return;
        try { localStorage.setItem(placePrivacyKey(place), hidden ? `hidden:${stamp}` : stamp); }
        catch { /* The current result is still valid if this device cannot cache it. */ }
    };
    try {
        config = loadUserLocationConfig();
        safetySnapshot = JSON.stringify(config);
        access = getScheduleMapAccess(char, area, config);
        stamp = bindings.length ? await circleStamp(config.regions) : undefined;
        for (const binding of bindings) {
            if (!savedPlaceInArea(binding, provider, area)) continue;
            if (config.regions.length) {
                const recorded = localStorage.getItem(placePrivacyKey(binding.place));
                if (stamp && recorded === `hidden:${stamp}`) { hiddenSaved.add(binding.place.id); continue; }
                if (!stamp || recorded !== stamp) {
                    const checkRegion = area && binding.region ? sharedActivityRegion(area, binding.region) : area || binding.region;
                    if (checkRegion) pending.set(binding, checkRegion);
                    continue;
                }
            }
            candidates.set(binding.place.id, schedulePlaceMetadata(binding.place));
        }
    } catch { return { candidates: [], warning: '隐藏地点设置需要检查，本次按普通日程生成' }; }

    const warnings: string[] = [];
    if (access) {
        const categories: PlaceCategory[] = ['food', 'shop', 'park'];
        const persona = `${char.systemPrompt} ${char.description}`;
        if (!entries.some(item => item.binding?.place.source === provider && item.binding.place.category === 'school') && /学生|就读|上学|大学|中学|小学/.test(persona)) categories.unshift('school');
        if (!entries.some(item => item.binding?.place.source === provider && item.binding.place.category === 'work') && /上班|公司|工作|职业|职员|雇员/.test(persona)) categories.unshift('work');
        for (const category of categories) {
            if (!isSchedulePlaceSafetyCurrent(safetySnapshot)) break;
            try {
                const found = provider === 'geoapify' ? await searchSchedulePlaces(access.region, category, undefined, provider)
                    : parseSchedulePlaces(await requestPlace(buildScheduleAmapUrl('/v3/place/text', access.key, {
                        keywords: CATEGORY[category].keyword, types: CATEGORY[category].prefix.padEnd(6, '0'),
                        city: access.region.adcode, citylimit: 'true', offset: '25', page: '1',
                    })), access.region, category, access.hidden);
                // An ordinary area search may already have checked a saved POI, even beyond the six new options.
                for (const [binding, region] of pending) {
                    if (!sameMapRegion(region, access.region)) continue;
                    const saved = binding.place;
                    if ((saved.category === category || saved.category === 'place') && found.some(p => p.id === saved.id && p.name === saved.name)) {
                        candidates.set(saved.id, schedulePlaceMetadata(saved));
                        recordCheck(saved, false);
                        pending.delete(binding);
                    }
                }
                for (const place of found.filter(place => !hiddenSaved.has(place.id) && !candidates.has(place.id)).slice(0, 6)) candidates.set(place.id, schedulePlaceMetadata(place));
            } catch (error) {
                warnings.push(`新地点搜索未完成：${error instanceof Error ? error.message : '地图服务暂不可用'}`);
                break;
            }
        }
    } else if (!candidates.size && !hiddenSaved.size && !pending.size) {
        warnings.push('搜索新地点需要设置角色生活区域和本机地图 Key');
    }
    for (const [binding, region] of pending) {
        if (!isSchedulePlaceSafetyCurrent(safetySnapshot)) break;
        const result = await checkSavedPlace(region, binding.place, config);
        if (result === 'service-error') break; // Do not repeat an unavailable service's timeout for every saved POI.
        if (!result) continue;
        pending.delete(binding);
        recordCheck(binding.place, result === 'hidden');
        if (result === 'hidden') {
            hiddenSaved.add(binding.place.id);
            candidates.delete(binding.place.id);
        } else candidates.set(binding.place.id, schedulePlaceMetadata(binding.place));
    }
    if (!isSchedulePlaceSafetyCurrent(safetySnapshot)) return { candidates: [], warning: '隐藏地点设置已变化，本次按普通日程生成' };
    if (hiddenSaved.size) warnings.push('部分已存地点在隐藏圈内或距圈边 300 米以内，本次已略过');
    if ([...pending.keys()].some(({ place }) => candidates.get(place.id)?.name !== place.name)) {
        warnings.push('部分已存地点暂时无法核实位置，本次先使用其他地点');
    }
    return { candidates: [...candidates.values()], warning: warnings.join('。') || undefined, safetySnapshot };
}

/** Recheck the exact saved POI. Only a matching result rejected by a circle counts as hidden. */
async function checkSavedPlace(region: PlaceRegion, anchor: ScheduleRealPlace, config: ReturnType<typeof loadUserLocationConfig>): Promise<PlaceCandidate | 'hidden' | 'service-error' | undefined> {
    try {
        if (!validProviderRegion(region, anchor.source)) return;
        const snapshot = JSON.stringify(config);
        const rejected = new Set<PlaceRejection>();
        let found: PlaceCandidate[];
        if (anchor.source === 'geoapify') {
            if (!validGeoId(anchor.id) || !config.geoapifyKey) return;
            const data = await requestGeoPlaces(region, anchor.category, anchor.name);
            const features = data.features.filter((f: any) => f?.properties?.place_id === anchor.id && clean(f.properties.name) === anchor.name);
            found = parseGeoPlaces({ features }, region, anchor.category, config.regions, rejected);
        } else {
            if (!validId(anchor.id) || !config.amapKey) return;
            const data = await requestPlace(buildScheduleAmapUrl('/v3/place/detail', config.amapKey, { id: anchor.id }));
            const pois = Array.isArray(data.pois) ? data.pois.filter((p: any) => p?.id === anchor.id && clean(p.name) === anchor.name) : [];
            found = parseSchedulePlaces({ ...data, pois }, region, anchor.category, config.regions, rejected);
        }
        if (!isSchedulePlaceSafetyCurrent(snapshot)) return;
        return found[0] ?? (rejected.has(HIDDEN_PLACE_REASON) ? 'hidden' : undefined);
    } catch { return 'service-error'; }
}



export function verifiedSchedulePlace(id: unknown, location: unknown, activity: unknown, description: unknown, home: unknown, candidates: ScheduleRealPlace[]): ScheduleRealPlace | undefined {
    if (typeof id !== 'string' || typeof location !== 'string' || typeof activity !== 'string' || home && typeof home === 'object' && (home as any).kind === 'home') return;
    const place = candidates.find(candidate => candidate.id === id && candidate.name === location.trim());
    if (!place) return;
    const text = `${activity} ${typeof description === 'string' ? description : ''}`;
    const relevant: Record<PlaceCategory, RegExp> = {
        residence: /家|住|做饭|起床|睡|休息|洗漱|公寓|宿舍/,
        place: /\S/,
        school: /课|学习|自习|读书|考试|校园|学校/,
        work: /工作|上班|开会|办公|值班|公司|项目/,
        food: /吃|饭|餐|咖啡|茶|饮|点心/,
        shop: /买|逛|书|购物|采购/,
        park: /散步|跑|公园|游|休闲|骑行/,
    };
    if (!relevant[place.category].test(text)) return;
    return schedulePlaceMetadata(place);
}

/** A user-confirmed institution wins over a generic model label, after fresh ID/privacy recheck. */
export function fixedSchedulePlaceForSlot(char: CharacterProfile, activity: unknown, location: unknown, home: unknown, candidates: ScheduleRealPlace[]): ScheduleRealPlace | undefined {
    if (home && typeof home === 'object' && (home as any).kind === 'home' || typeof activity !== 'string') return;
    const kind = /课|上学|校园|教室|学校|自习/.test(activity) ? 'school'
        : /上班|工作|开会|办公|值班|公司/.test(activity) ? 'work' : undefined;
    if (!kind) return;
    const anchor = char.realPlaceSchedule?.anchors?.[kind];
    if (!anchor || typeof location !== 'string' && location !== undefined) return;
    const label = typeof location === 'string' ? location.trim() : '';
    if (label && label !== anchor.name && !/^(学校|校园|教室|公司|单位|办公室|工作地点)$/.test(label)) return;
    const candidate = candidates.find(place => place.source === anchor.source && place.category === kind && place.id === anchor.id && place.name === anchor.name);
    if (!candidate) return;
    return schedulePlaceMetadata(candidate);
}

function schedulePlaceMetadata({ source, id, name, city, district, category }: ScheduleRealPlace): ScheduleRealPlace {
    return { source, id, name, city, district, category };
}
