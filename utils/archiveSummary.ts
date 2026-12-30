import { extractJson } from './safeApi';

export function readArchiveSummary(raw: unknown): string {
    const text = typeof raw === 'string' ? raw.trim() : '';
    const candidate = text.replace(/^```[\w-]*[ \t]*(?:\r?\n|(?=\{)|$)/i, '').replace(/\s*```$/, '').trim();
    if (!candidate || candidate === 'null') throw new Error('归档总结为空');

    const structured = /^\{\s*(?:["']?[\w-]+["']?\s*:|\}|$)|^\[\s*(?:[\]{"']|$)/.test(candidate)
        || (/^```json\b/i.test(text) && /^[\[{]/.test(candidate));
    if (!structured && !/^"(?:\\.|[^"\\])*"$/.test(candidate)) return text;

    const decoded = extractJson(candidate, { allowTruncated: false, silent: true });
    if (typeof decoded === 'string' && decoded.trim()) return decoded.trim();
    if (!structured && decoded === null) return text;

    const summary = [decoded?.summary, decoded?.text, decoded?.content,
        decoded?.result?.summary, decoded?.result?.text, decoded?.result?.content]
        .find(value => typeof value === 'string' && value.trim());
    if (typeof summary === 'string') return summary.trim();
    throw new Error('归档总结没有可用正文，请重试');
}
