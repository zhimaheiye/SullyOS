import { sanitizeGeometrySvg } from '../safeGeometrySvg';

export const MAX_SPACE_ASSET_BYTES = 3 * 1024 * 1024;
export const MAX_SPACE_PACKAGE_BYTES = 24 * 1024 * 1024;

const BASE64_DATA = /^data:([\w.+-]+\/[\w.+-]+);base64,([A-Za-z0-9+/]+={0,2})$/;
const IMAGE_TYPE = /^image\/(png|jpeg|webp|gif|avif)$/;
const FONT_TYPE = /^font\/(woff2?|ttf|otf)$/;
const FONT_SIGNATURES: Record<string, string> = { woff: 'wOFF', woff2: 'wOF2', otf: 'OTTO', ttf: '\x00\x01\x00\x00' };

export function validateSpaceMedia(kind: 'image' | 'svg' | 'font', source: string) {
    if (kind === 'svg') return sanitizeGeometrySvg(source);
    if (source.length > Math.ceil(MAX_SPACE_ASSET_BYTES * 4 / 3) + 128) throw new Error('单份素材限 3 MB');
    const match = BASE64_DATA.exec(source);
    if (!match || match[2].length % 4 !== 0) throw new Error('素材需要使用内嵌 Base64 文件');
    const [, type, encoded] = match;
    if (kind === 'image' && !IMAGE_TYPE.test(type)) throw new Error('支持 PNG、JPEG、WebP、GIF、AVIF 或单独导入 SVG');
    if (kind === 'font' && !FONT_TYPE.test(type)) throw new Error('支持 TTF、OTF、WOFF、WOFF2 字体');
    const head = atob(encoded.slice(0, 32));
    const matchesImage = {
        'image/png': head.startsWith('\x89PNG\r\n\x1a\n'),
        'image/jpeg': head.startsWith('\xff\xd8\xff'),
        'image/webp': head.startsWith('RIFF') && head.slice(8, 12) === 'WEBP',
        'image/gif': /^GIF8[79]a/.test(head),
        'image/avif': head.slice(4, 12) === 'ftypavif' || head.slice(4, 12) === 'ftypavis',
    } as Record<string, boolean>;
    if (kind === 'image' ? !matchesImage[type] : head.slice(0, 4) !== FONT_SIGNATURES[type.slice(5)]) {
        throw new Error('文件内容与所选素材格式不符');
    }
    return source;
}

export function spaceMediaUrl(kind: 'image' | 'svg' | 'font', source: string) {
    try {
        const safe = validateSpaceMedia(kind, source);
        return kind === 'svg' ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(safe)}` : safe;
    } catch { return undefined; }
}

export function readSpaceImageUrl(source?: string) {
    if (!source) return undefined;
    if (/^\s*<svg[\s>]/i.test(source)) return spaceMediaUrl('svg',source);
    const svgPrefix = 'data:image/svg+xml;charset=utf-8,';
    if (!source.startsWith(svgPrefix)) return spaceMediaUrl('image', source);
    try {
        return spaceMediaUrl('svg', decodeURIComponent(source.slice(svgPrefix.length)));
    } catch { return undefined; }
}

export async function readSpaceMedia(file: File, kind: 'image' | 'svg' | 'font'): Promise<string> {
    if (file.size > MAX_SPACE_ASSET_BYTES) throw new Error('单份素材限 3 MB');
    if (kind === 'svg') return validateSpaceMedia(kind, await file.text());
    const type = kind === 'font' ? 'font/' + file.name.toLowerCase().split('.').pop() : file.type;
    const data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('无法读取素材'));
        reader.onabort = () => reject(new Error('已取消读取素材'));
        reader.readAsDataURL(new Blob([file], { type }));
    });
    return validateSpaceMedia(kind, data);
}

const TEMPLATE_TAGS = new Set('article aside b blockquote br code dd details div dl dt em figcaption figure footer h1 h2 h3 h4 header hr i li main mark nav ol p pre section small span strong summary table tbody td th thead tr ul'.split(' '));

export function validateSpaceTemplate(html: string, css = '') {
    if (html.length > 12_000 || css.length > 12_000) throw new Error('HTML 与 CSS 各限 12,000 字符');
    const cssWithoutComments = css.replace(/\/\*[\s\S]*?(?:\*\/|$)/g, '');
    const unsafeCss = /<\/style|[\\@]|\b(?:url|image-set|image|src|paint|attr|expression)\s*\(|javascript:/i;
    if (unsafeCss.test(css) || unsafeCss.test(cssWithoutComments)) throw new Error('模板样式仅支持本地排版与颜色');
    const template = document.createElement('template');
    template.innerHTML = html;
    for (const element of Array.from(template.content.querySelectorAll('*'))) {
        if (!TEMPLATE_TAGS.has(element.localName) || element.namespaceURI !== 'http://www.w3.org/1999/xhtml') {
            throw new Error(`模板不支持 <${element.localName.slice(0, 48)}>，互动按钮由空间提供`);
        }
        for (const { name, value } of Array.from(element.attributes)) {
            if (!['class', 'id', 'lang', 'dir', 'title', 'open', 'colspan', 'rowspan'].includes(name) || value.length > 150) {
                throw new Error(`模板不支持 ${name.slice(0, 48)} 属性`);
            }
        }
    }
    return template.innerHTML;
}

export function spaceTemplateDocument(html: string, css = '', font?: string, variables: Record<string, string> = {}) {
    const safeHtml = validateSpaceTemplate(html, css);
    const template = document.createElement('template');
    template.innerHTML = safeHtml;
    const walker = document.createTreeWalker(template.content, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        node.textContent = (node.textContent ?? '').replace(/\{\{([a-z]+)\}\}/g, (_, field: string) => Object.hasOwn(variables, field) ? variables[field] : '');
    }
    const fontUrl = font ? spaceMediaUrl('font', font) : undefined;
    const fontCss = fontUrl ? `@font-face{font-family:SpaceFace;src:url('${fontUrl}')}body{font-family:SpaceFace,serif}` : '';
    return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; font-src data:; base-uri 'none'; form-action 'none'"><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0;padding:1.2rem;background:#f8f0e2;color:#422b1c;font:1rem/1.65 serif;overflow-wrap:anywhere}${fontCss}\n${css}</style></head><body>${template.innerHTML}</body></html>`;
}
