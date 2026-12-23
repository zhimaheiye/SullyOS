import { readEmojiGlyphs } from './unicodeEmoji';

const namespace = 'http://www.w3.org/2000/svg';
const emojiFont = "'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji', sans-serif";
const numeric = /^-?(?:\d{1,5}(?:\.\d{1,6})?|\.\d{1,6})$/;
const paint = /^(?:none|#[0-9a-f]{3,4}|#[0-9a-f]{6}|#[0-9a-f]{8})$/i;
const geometry: Record<string, readonly string[]> = {
  svg: ['viewBox', 'width', 'height'], g: [], path: ['d'], rect: ['x', 'y', 'width', 'height', 'rx', 'ry'],
  circle: ['cx', 'cy', 'r'], ellipse: ['cx', 'cy', 'rx', 'ry'], line: ['x1', 'y1', 'x2', 'y2'],
  polygon: ['points'], polyline: ['points'], text: ['x', 'y', 'font-size', 'text-anchor', 'dominant-baseline'],
};
const presentation = ['fill', 'stroke', 'stroke-width', 'opacity', 'fill-opacity', 'stroke-opacity', 'stroke-linecap', 'stroke-linejoin', 'fill-rule'];
function validAttribute(tag: string, name: string, value: string) {
  if (value.length > 8000) return false;
  if (name === 'fill' || name === 'stroke') return paint.test(value);
  if (name === 'viewBox' || name === 'points') {
    const parts = value.split(/\s*,\s*|\s+/);
    if (!parts.every(part => numeric.test(part))) return false;
    if (name === 'points') return parts.length >= 2 && parts.length % 2 === 0;
    return parts.length === 4 && Number(parts[2]) > 0 && Number(parts[3]) > 0;
  }
  if (name === 'd') return /^[Mm][MmZzLlHhVvCcSsQqTtAa0-9.,+\s-]*$/.test(value) && /\d/.test(value);
  if (name === 'stroke-linecap') return /^(butt|round|square)$/.test(value);
  if (name === 'stroke-linejoin') return /^(miter|round|bevel)$/.test(value);
  if (name === 'fill-rule') return /^(nonzero|evenodd)$/.test(value);
  if (name === 'text-anchor') return /^(start|middle|end)$/.test(value);
  if (name === 'dominant-baseline') return /^(auto|alphabetic|middle|central|hanging|text-before-edge|text-after-edge)$/.test(value);
  if (name === 'font-size') return numeric.test(value) && Number(value) > 0;
  if (tag === 'text' && (name === 'x' || name === 'y') && value.endsWith('%')) return numeric.test(value.slice(0, -1));
  if (!numeric.test(value)) return false;
  if (name.endsWith('opacity')) return Number(value) >= 0 && Number(value) <= 1;
  return !['width', 'height', 'rx', 'ry', 'r', 'stroke-width'].includes(name) || Number(value) >= 0;
}

/** Rebuild SVG from literal geometry, paint and emoji. */
export function sanitizeGeometrySvg(source: string) {
  const invalid = (reason: string) => new Error('摆件 SVG 校验失败：' + reason);
  let text = source.trim().replace(/^```(?:svg|xml|text|emoji)?\s*([\s\S]*?)\s*```$/i, '$1');
  if (text.length > 32_000) throw invalid('图形超过 32,000 字符');
  const glyphs = readEmojiGlyphs(text, 3);
  if (glyphs) {
    const size = Math.min(80, Math.floor(96 / glyphs.length));
    text = `<svg xmlns="${namespace}" viewBox="0 0 120 120"><text x="60" y="60" text-anchor="middle" dominant-baseline="central" font-size="${size}">${glyphs.join('')}</text></svg>`;
  }
  if (/<!(?!--)|<\?(?!xml\s)|&(?!#(?:x[\da-fA-F]{1,6}|\d{1,7});)/.test(text)) throw invalid('图形含有不支持的 XML 声明、处理指令或实体引用');
  const input = new DOMParser().parseFromString(text, 'image/svg+xml');
  if (input.querySelector('parsererror') || input.documentElement.localName !== 'svg') throw invalid('需要完整的 SVG 或 1–3 个 emoji');
  const doc = document.implementation.createDocument(namespace, 'svg');
  let count = 0;
  let shapes = 0;
  function copy(node: Element, into: Element, depth: number) {
    const tag = node.localName;
    if (++count > 180 || depth > 10) throw invalid('图形超过 180 个元素或 10 层嵌套');
    if (!Object.hasOwn(geometry, tag) || node.prefix ||
        (node.namespaceURI !== namespace && node.namespaceURI !== null) || (depth > 0 && tag === 'svg')) {
      throw invalid('不支持元素 <' + node.tagName.slice(0, 60) + '> 或其命名空间');
    }
    if (tag !== 'svg' && tag !== 'g') shapes++;
    for (const attr of Array.from(node.attributes)) {
      if (depth === 0 && attr.name === 'xmlns' && attr.value === namespace) continue;
      const name = attr.name;
      if (tag === 'text' && name === 'font-family' && !attr.namespaceURI) continue;
      let value = attr.value.trim();
      if (tag === 'text' && name === 'font-size') value = value.replace(/px$/i, '');
      if (attr.namespaceURI || !(geometry[tag].includes(name) || presentation.includes(name))) {
        throw invalid('<' + tag + '> 不支持属性 ' + name.slice(0, 60));
      }
      if (!validAttribute(tag, name, value)) throw invalid('<' + tag + '> 的 ' + name + ' 取值无效');
      into.setAttribute(name, value);
    }
    if (tag === 'text') {
      const emoji = readEmojiGlyphs(node.textContent?.trim(), 3);
      if (node.children.length || !emoji) throw invalid('<text> 中只能放 1–3 个 emoji');
      into.setAttribute('font-family', emojiFont);
      into.textContent = emoji.join('');
      return;
    }
    for (const child of Array.from(node.childNodes)) {
      if (child.nodeType === Node.COMMENT_NODE || (child.nodeType === Node.TEXT_NODE && !child.textContent?.trim())) continue;
      if (child.nodeType !== Node.ELEMENT_NODE || (tag !== 'g' && tag !== 'svg')) throw invalid('<' + tag + '> 含有不支持的内容');
      const element = child as Element;
      const clean = doc.createElementNS(namespace, element.localName);
      copy(element, clean, depth + 1);
      into.append(clean);
    }
  }
  copy(input.documentElement, doc.documentElement, 0);
  if (!shapes) throw invalid('没有可预览的图形元素');
  if (!doc.documentElement.hasAttribute('viewBox')) throw invalid('缺少画布范围 viewBox');
  doc.documentElement.removeAttribute('width');
  doc.documentElement.removeAttribute('height');
  const svg = new XMLSerializer().serializeToString(doc.documentElement);
  if (svg.length > 32_000) throw invalid('图形超过 32,000 字符');
  return svg;
}
