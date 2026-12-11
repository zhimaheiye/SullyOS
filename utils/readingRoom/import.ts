import type { ReadingFormat, ReadingSection } from './types';
import type JSZip from 'jszip';

export const READING_FILE_ACCEPT = '.pdf,.md,.markdown,.txt,.docx,.doc,.epub';
type ImportedBook = { title: string; format: ReadingFormat; sections: ReadingSection[] };
const raster = /^data:image\/(?:png|jpe?g|webp|gif|bmp|avif);base64,/i;

function decodePlain(bytes: ArrayBuffer) {
    const signature = new Uint8Array(bytes, 0, Math.min(2, bytes.byteLength));
    if (signature[0] === 0xff && signature[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
    if (signature[0] === 0xfe && signature[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes);
    try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
    catch { return new TextDecoder('gb18030').decode(bytes); }
}

function plainSections(text: string, markdown: boolean): ReadingSection[] {
    const sections: ReadingSection[] = [];
    let title: string | undefined;
    let lines: string[] = [];
    const flush = () => {
        const block = lines.join('\n').trim();
        if (block) sections.push({ text: block, title });
        lines = [];
    };
    let fence = '';
    for (const line of text.replace(/\r\n?/g, '\n').split('\n')) {
        const marker = markdown && /^\s*(`{3,}|~{3,})/.exec(line)?.[1];
        if (marker && (!fence || marker.startsWith(fence))) {
            lines.push(line);
            fence = fence ? '' : marker;
        } else if (fence) lines.push(line);
        else if (!line.trim()) flush();
        else if (markdown && /^#{1,6}\s+/.test(line)) {
            flush();
            title = line.replace(/^#{1,6}\s+/, '').replace(/\s+#+\s*$/, '').trim();
            sections.push({ title, text: title });
        } else {
            if (!markdown) flush();
            lines.push(line);
        }
    }
    flush();
    return sections;
}

function parseXml(source: string, description: string) {
    const doc = new DOMParser().parseFromString(source, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length) throw new Error(`${description}格式损坏或已加密`);
    return doc;
}

/** Resolve only members of the opened EPUB, including percent-encoded chapter/asset names. */
function memberPath(base: string, reference: string): string | undefined {
    const relative = reference.split(/[?#]/)[0];
    if (!relative || /^(?:\/\/|[a-z][\w+.-]*:)/i.test(relative)) return;
    let path: string;
    try { path = decodeURIComponent(relative); } catch { path = relative; }
    const parts = path.startsWith('/') ? [] : base.split('/').slice(0, -1);
    for (const segment of path.split('/')) {
        if (segment === '..') {
            if (!parts.length) return;
            parts.pop();
        } else if (segment && segment !== '.') parts.push(segment);
    }
    return parts.join('/');
}

type ImageResolver = (path: string) => string | undefined | Promise<string | undefined>;
const blockElements = new Set(['section', 'article', 'aside', 'div', 'p', 'blockquote', 'figure', 'figcaption', 'pre', 'ul', 'ol', 'dl', 'dt', 'dd', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'li']);

async function contentSections(root: ParentNode, resolveImage: ImageResolver, chapter?: string) {
    const sections: ReadingSection[] = [];
    let title = chapter;
    let buffer = '';
    const flush = () => {
        const text = buffer.replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').trim();
        if (text) sections.push({ title, text });
        buffer = '';
    };
    const walk = async (node: Node): Promise<void> => {
        if (node.nodeType === Node.TEXT_NODE || node.nodeType === Node.CDATA_SECTION_NODE) {
            buffer += (node.textContent || '').replace(/[\t\r\n]+/g, ' ');
            return;
        }
        if (node.nodeType !== Node.ELEMENT_NODE) return;
        const el = node as Element;
        const tag = el.localName.toLowerCase();
        if (['style', 'script', 'head', 'object', 'iframe', 'noscript'].includes(tag) || el.hasAttribute('hidden')) return;
        if (tag === 'img' || tag === 'image') {
            const ref = el.getAttribute('src') || el.getAttribute('href') || el.getAttributeNS('http://www.w3.org/1999/xlink', 'href') || '';
            const image = await resolveImage(ref);
            const alt = el.getAttribute('alt')?.trim() || '';
            if (image) {
                flush();
                sections.push({ title, text: alt, image });
            } else if (alt) buffer += alt;
            return;
        }
        if (tag === 'br') { buffer += '\n'; return; }
        const heading = /^h[1-6]$/.test(tag);
        const block = heading || blockElements.has(tag);
        if (block) flush();
        if (heading) title = el.textContent?.trim() || title;
        if (tag === 'li') {
            const list = el.parentElement;
            buffer += list?.localName.toLowerCase() === 'ol'
                ? `${(Number(list.getAttribute('start')) || 1) + Array.from(list.children).indexOf(el)}. `
                : '• ';
        }
        if (tag === 'tr') {
            const cells = Array.from(el.children).filter(cell => /^(td|th)$/i.test(cell.localName));
            for (const [i, cell] of cells.entries()) {
                if (i) buffer += '　│　';
                // Cells commonly wrap their text in a paragraph; keep the row together.
                buffer += (cell.textContent || '').trim().replace(/\s+/g, ' ');
            }
            flush();
            for (const cell of cells) for (const img of cell.querySelectorAll('img, image')) await walk(img);
            return;
        }
        for (const child of node.childNodes) await walk(child);
        if (block) flush();
    };
    for (const node of root.childNodes) await walk(node);
    flush();
    return sections;
}

async function epubBook(bytes: ArrayBuffer, fileTitle: string): Promise<ImportedBook> {
    const { default: Zip } = await import('jszip');
    const zip: JSZip = await Zip.loadAsync(bytes);
    const container = zip.file('META-INF/container.xml');
    if (!container) throw new Error('找不到 EPUB 的 META-INF/container.xml');
    const info = parseXml(await container.async('string'), 'EPUB 目录');
    const packagePath = info.getElementsByTagNameNS('*', 'rootfile')[0]?.getAttribute('full-path') || '';
    const opf = zip.file(packagePath);
    if (!opf) throw new Error('找不到 EPUB 书籍清单');
    const doc = parseXml(await opf.async('string'), 'EPUB 清单');
    const title = doc.getElementsByTagNameNS('*', 'title')[0]?.textContent?.trim() || fileTitle;
    const entries = new Map<string, { path: string; mime: string }>();
    const imageTypes = new Map<string, string>();
    for (const item of doc.getElementsByTagNameNS('*', 'item')) {
        const path = memberPath(packagePath, item.getAttribute('href') || '');
        if (!path) continue;
        const mime = item.getAttribute('media-type') || '';
        entries.set(item.getAttribute('id') || '', { path, mime });
        if (/^image\/(?:png|jpe?g|webp|gif|bmp|avif)$/i.test(mime)) imageTypes.set(path, mime);
    }
    const sections: ReadingSection[] = [];
    for (const ref of doc.getElementsByTagNameNS('*', 'itemref')) {
        const item = entries.get(ref.getAttribute('idref') || '');
        if (!item || !/(?:xhtml|html|svg)/i.test(item.mime)) continue;
        const chapter = zip.file(item.path);
        if (!chapter) throw new Error('EPUB 缺少目录所列的章节文件');
        const xhtml = parseXml(await chapter.async('string'), 'EPUB 章节');
        const body = xhtml.getElementsByTagNameNS('*', 'body')[0] || xhtml.documentElement;
        const chapterTitle = xhtml.getElementsByTagNameNS('*', 'title')[0]?.textContent?.trim();
        const content = await contentSections(body, async ref => {
            if (raster.test(ref)) return ref;
            const path = memberPath(item.path, ref);
            const mime = path && imageTypes.get(path);
            const entry = path && zip.file(path);
            if (mime && entry) return `data:${mime};base64,${await entry.async('base64')}`;
        }, chapterTitle);
        for (const section of content) sections.push(section);
    }
    return { title, sections, format: 'epub' };
}

async function docxSections(bytes: ArrayBuffer) {
    const { default: mammoth } = await import('mammoth');
    const html = await mammoth.convertToHtml({ arrayBuffer: bytes }, { includeEmbeddedStyleMap: false });
    // A template is inert. Only extracted text and embedded raster images leave it.
    const template = document.createElement('template');
    template.innerHTML = html.value;
    return contentSections(template.content, src => raster.test(src) ? src : undefined);
}

async function pdfSections(bytes: ArrayBuffer) {
    const [{ openReadingPdf, loadReadingPdfLibrary }, { pdfItemsToText }] = await Promise.all([import('./pdf'), import('../pdfText')]);
    const task = openReadingPdf(await loadReadingPdfLibrary(), bytes);
    try {
        const pdf = await task.promise;
        const sections: ReadingSection[] = [];
        for (let page = 1; page <= pdf.numPages; page++) {
            const source = await pdf.getPage(page);
            try {
                const { items } = await source.getTextContent();
                const textItems = items.filter((item): item is Extract<typeof item, { str: string }> => 'str' in item);
                const text = pdfItemsToText(textItems);
                sections.push({ page, text, title: `第 ${page} 页` });
            } finally { source.cleanup(); }
        }
        return sections;
    } finally { await task.destroy(); }
}

export async function parseReadingFile(file: File): Promise<ImportedBook> {
    let extension = file.name.split('.').pop()?.toLowerCase();
    if (extension === 'markdown') extension = 'md';
    if (!['pdf', 'md', 'txt', 'docx', 'doc', 'epub'].includes(extension || '')) throw new Error('请选择 PDF、Markdown、TXT、Word 或 EPUB 文件');
    const format = extension as ReadingFormat;
    const title = file.name.replace(/\.[^.]+$/, '') || file.name;
    const bytes = await file.arrayBuffer();
    let book: ImportedBook;
    if (format === 'epub') book = await epubBook(bytes, title);
    else if (format === 'pdf') book = { format, title, sections: await pdfSections(bytes) };
    else if (format === 'docx') book = { format, title, sections: await docxSections(bytes) };
    else if (format === 'doc') {
        const { toMarkdown } = await import('@mdgate/doc');
        const text = await toMarkdown(new Uint8Array(bytes), { path: file.name });
        book = { format, title, sections: plainSections(text, true) };
    } else book = { format, title, sections: plainSections(decodePlain(bytes), format === 'md') };
    if (!book.sections.length) throw new Error('文件中没有可阅读的正文或插图');
    return book;
}
