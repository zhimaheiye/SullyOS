const namespace = 'http://www.w3.org/2000/svg';
const number = '-?(?:\d{1,5}(?:\.\d{1,6})?|\.\d{1,6})';
const numeric = new RegExp(`^${number}$`);
const viewBox = new RegExp(`^${number}(?:[ ,]+${number}){3}$`);
const numberList = new RegExp(`^${number}(?:[ ,]+${number})+$`);
const paint = /^(?:none|#[0-9a-f]{3,4}|#[0-9a-f]{6}|#[0-9a-f]{8})$/i;
const geometry: Record<string, readonly string[]> = {
  svg: ['viewBox', 'width', 'height'], g: [], path: ['d'], rect: ['x', 'y', 'width', 'height', 'rx', 'ry'],
  circle: ['cx', 'cy', 'r'], ellipse: ['cx', 'cy', 'rx', 'ry'], line: ['x1', 'y1', 'x2', 'y2'],
  polygon: ['points'], polyline: ['points'],
};
const presentation = ['fill', 'stroke', 'stroke-width', 'opacity', 'fill-opacity', 'stroke-opacity', 'stroke-linecap', 'stroke-linejoin', 'fill-rule'];
function validAttribute(name: string, value: string) {
  if (value.length > 8000) return false;
  if (name === 'fill' || name === 'stroke') return paint.test(value);
  if (name === 'viewBox') {
    const parts = value.split(/[ ,]+/).map(Number);
    return viewBox.test(value) && parts[2] > 0 && parts[3] > 0;
  }
  if (name === 'points') return numberList.test(value) && value.split(/[ ,]+/).length % 2 === 0;
  if (name === 'd') return /^[Mm][MmZzLlHhVvCcSsQqTtAa0-9.,+\s-]*$/.test(value) && /\d/.test(value);
  if (name === 'stroke-linecap') return /^(butt|round|square)$/.test(value);
  if (name === 'stroke-linejoin') return /^(miter|round|bevel)$/.test(value);
  if (name === 'fill-rule') return /^(nonzero|evenodd)$/.test(value);
  if (!numeric.test(value)) return false;
  if (name.endsWith('opacity')) return Number(value) >= 0 && Number(value) <= 1;
  return !['width', 'height', 'rx', 'ry', 'r', 'stroke-width'].includes(name) || Number(value) >= 0;
}

/** Only a bounded set of literal geometry and paint survives. Never insert source markup into the app. */
export function sanitizeWishVaultSvg(source: string) {
  const invalid = () => new Error('摆件需为透明底静态 SVG，仅支持简单图形、路径与纯色填充');
  const text = source.trim().replace(/^```(?:svg|xml)?\s*([\s\S]*?)\s*```$/i, '$1');
  if (!text || text.length > 32_000 || /<!|<\?|&/.test(text)) throw invalid();
  const input = new DOMParser().parseFromString(text, 'image/svg+xml');
  if (input.querySelector('parsererror') || input.documentElement.localName !== 'svg') throw invalid();
  const doc = document.implementation.createDocument(namespace, 'svg');
  let count = 0;
  let shapes = 0;
  function copy(node: Element, into: Element, depth: number) {
    const tag = node.localName;
    if (++count > 180 || depth > 10 || !Object.hasOwn(geometry, tag) || node.prefix ||
        (node.namespaceURI !== namespace && node.namespaceURI !== null) || (depth > 0 && tag === 'svg')) throw invalid();
    if (tag !== 'svg' && tag !== 'g') shapes++;
    for (const attr of Array.from(node.attributes)) {
      if (depth === 0 && attr.name === 'xmlns' && attr.value === namespace) continue;
      const name = attr.name;
      const value = attr.value.trim();
      if (attr.namespaceURI || !(geometry[tag].includes(name) || presentation.includes(name)) || !validAttribute(name, value)) throw invalid();
      into.setAttribute(name, value);
    }
    for (const child of Array.from(node.childNodes)) {
      if (child.nodeType === Node.TEXT_NODE && !child.textContent?.trim()) continue;
      if (child.nodeType !== Node.ELEMENT_NODE || (tag !== 'g' && tag !== 'svg')) throw invalid();
      const element = child as Element;
      const clean = doc.createElementNS(namespace, element.localName);
      copy(element, clean, depth + 1);
      into.append(clean);
    }
  }
  copy(input.documentElement, doc.documentElement, 0);
  if (!shapes || !doc.documentElement.hasAttribute('viewBox')) throw invalid();
  doc.documentElement.removeAttribute('width');
  doc.documentElement.removeAttribute('height');
  return new XMLSerializer().serializeToString(doc.documentElement);
}
