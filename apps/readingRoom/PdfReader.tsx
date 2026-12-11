import React, { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy, RenderTask, TextLayer } from 'reading-pdfjs';
import { loadReadingPdfLibrary, openReadingPdf } from '../../utils/readingRoom/pdf';
import type { ReadingAnchor } from '../../utils/readingRoom/types';
import './pdfReader.css';

type Rect = NonNullable<ReadingAnchor['rect']>;
type Point = { x: number; y: number };
type Props = {
    file: Blob;
    page: number;
    anchors?: ReadingAnchor[];
    focus?: ReadingAnchor | null;
    readOnly?: boolean;
    onSelect: (anchor: ReadingAnchor) => void;
};

const clamp = (n: number) => Math.max(0, Math.min(1, n));
const rectangle = (a: Point, b: Point): Rect => ({
    x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(a.x - b.x), height: Math.abs(a.y - b.y),
});
const localPoint = (x: number, y: number, bounds: DOMRect): Point => ({
    x: clamp((x - bounds.left) / bounds.width), y: clamp((y - bounds.top) / bounds.height),
});
const rectStyle = (r: Rect): React.CSSProperties => ({
    left: `${100 * r.x}%`, top: `${100 * r.y}%`, width: `${100 * r.width}%`, height: `${100 * r.height}%`,
});

function selectedText(layer: HTMLDivElement, bounds: DOMRect, section: number): ReadingAnchor | null {
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed || !selection.rangeCount) return null;
    const range = selection.getRangeAt(0);
    if (!layer.contains(range.startContainer) || !layer.contains(range.endContainer)) return null;
    const quote = range.toString().trim();
    if (!quote) return null;
    const rects = Array.from(range.getClientRects()).filter(r => r.width > 0 && r.height > 0).map(r =>
        rectangle(localPoint(r.left, r.top, bounds), localPoint(r.right, r.bottom, bounds)));
    return rects.length ? { section, quote, rects } : null;
}

export default function PdfReader({ file, page, anchors = [], focus, readOnly = false, onSelect }: Props) {
    const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
    const [error, setError] = useState('');
    const [ready, setReady] = useState(false);
    const [width, setWidth] = useState(0);
    const [zoom, setZoom] = useState(1);
    const [areaMode, setAreaMode] = useState(false);
    const [drag, setDrag] = useState<Rect | null>(null);
    const [selection, setSelection] = useState<ReadingAnchor | null>(null);
    const start = useRef<{ point: Point; pointer: number } | null>(null);
    const scrollBox = useRef<HTMLDivElement>(null);
    const sheet = useRef<HTMLDivElement>(null);
    const surface = useRef<HTMLDivElement>(null);
    const textLayer = useRef<HTMLDivElement>(null);
    const focusMark = useRef<HTMLSpanElement>(null);

    useEffect(() => {
        let active = true;
        let task: ReturnType<typeof openReadingPdf> | undefined;
        setPdf(null);
        setError('');
        setReady(false);
        void Promise.all([file.arrayBuffer(), loadReadingPdfLibrary()]).then(([bytes, library]) => {
            if (!active) return;
            task = openReadingPdf(library, bytes);
            return task.promise.then(doc => { if (active) setPdf(doc); });
        }).catch(e => { if (active) setError(e instanceof Error ? e.message : '无法打开 PDF'); });
        return () => { active = false; void task?.destroy().catch(() => {}); };
    }, [file]);

    useEffect(() => {
        const box = scrollBox.current;
        if (!box) return;
        const sync = () => setWidth(box.clientWidth);
        sync();
        const observer = new ResizeObserver(sync);
        observer.observe(box);
        return () => observer.disconnect();
    }, []);

    useEffect(() => {
        let active = true;
        let rendering: RenderTask | undefined;
        let renderingText: TextLayer | undefined;
        const canvasHost = surface.current;
        const layer = textLayer.current;
        const paper = sheet.current;
        setReady(false);
        setSelection(null);
        setDrag(null);
        start.current = null;
        canvasHost?.replaceChildren();
        layer?.replaceChildren();
        if (!pdf || !paper || !canvasHost || !layer || !width) return;
        setError('');
        void (async () => {
            const [source, library] = await Promise.all([pdf.getPage(page), loadReadingPdfLibrary()]);
            if (!active) return;
            const original = source.getViewport({ scale: 1 });
            const viewport = source.getViewport({ scale: width * zoom / original.width });
            // Limit physical pixels on very large pages while retaining CSS-space anchors.
            const density = Math.min(window.devicePixelRatio || 1, 2, 4096 / Math.max(viewport.width, viewport.height));
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(viewport.width * density));
            canvas.height = Math.max(1, Math.round(viewport.height * density));
            const ctx = canvas.getContext('2d');
            if (!ctx) throw new Error('无法显示 PDF 页面');
            paper.style.width = `${viewport.width}px`;
            paper.style.height = `${viewport.height}px`;
            layer.style.setProperty('--total-scale-factor', String(viewport.scale * viewport.userUnit));
            canvasHost.replaceChildren(canvas);
            rendering = source.render({ canvas, viewport, transform: [density, 0, 0, density, 0, 0] });
            renderingText = new library.TextLayer({ container: layer, viewport, textContentSource: source.streamTextContent() });
            await Promise.all([rendering.promise, renderingText.render()]);
            if (active) setReady(true);
        })().catch(e => { if (active) setError(e instanceof Error ? e.message : '无法读取这一页'); });
        return () => {
            active = false;
            rendering?.cancel();
            renderingText?.cancel();
        };
    }, [pdf, page, width, zoom]);

    useEffect(() => {
        if (!ready || areaMode || readOnly) return;
        const read = () => {
            const layer = textLayer.current;
            const bounds = sheet.current?.getBoundingClientRect();
            setSelection(layer && bounds ? selectedText(layer, bounds, page - 1) : null);
        };
        document.addEventListener('selectionchange', read);
        return () => document.removeEventListener('selectionchange', read);
    }, [page, ready, areaMode, readOnly]);

    useEffect(() => {
        if (readOnly) { setAreaMode(false); setSelection(null); setDrag(null); start.current = null; }
    }, [readOnly]);

    useEffect(() => {
        if (ready && focus?.section === page - 1) focusMark.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }, [ready, focus, page]);

    const getPoint = (event: React.PointerEvent<HTMLDivElement>) =>
        localPoint(event.clientX, event.clientY, event.currentTarget.getBoundingClientRect());

    const finishArea = (event: React.PointerEvent<HTMLDivElement>) => {
        const origin = start.current;
        const canvas = surface.current?.querySelector('canvas');
        if (!origin || origin.pointer !== event.pointerId || !canvas) return;
        const bounds = event.currentTarget.getBoundingClientRect();
        const rect = rectangle(origin.point, getPoint(event));
        start.current = null;
        setDrag(null);
        if (rect.width * bounds.width < 4 || rect.height * bounds.height < 4) return;
        const sourceWidth = canvas.width * rect.width;
        const sourceHeight = canvas.height * rect.height;
        const shrink = Math.min(1, 1440 / Math.max(sourceWidth, sourceHeight));
        const crop = document.createElement('canvas');
        crop.width = Math.max(1, Math.round(sourceWidth * shrink));
        crop.height = Math.max(1, Math.round(sourceHeight * shrink));
        const ctx = crop.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(canvas, rect.x * canvas.width, rect.y * canvas.height, sourceWidth, sourceHeight, 0, 0, crop.width, crop.height);
        const coveredText = Array.from(textLayer.current?.querySelectorAll('span[role="presentation"]') || [])
            .filter(span => {
                const r = span.getBoundingClientRect();
                const mid = localPoint(r.left + r.width / 2, r.top + r.height / 2, bounds);
                return mid.x >= rect.x && mid.x <= rect.x + rect.width && mid.y >= rect.y && mid.y <= rect.y + rect.height;
            }).map(span => span.textContent).join(' ').trim();
        const image = crop.toDataURL('image/jpeg', 0.88);
        onSelect({ section: page - 1, quote: coveredText, rect, image });
        setAreaMode(false);
    };
    const activeRects = focus?.section === page - 1 ? focus.rects || (focus.rect ? [focus.rect] : []) : [];

    return <div className="rr-pdf">
        <div className="rr-pdf-tools">
            {!readOnly && <button type="button" disabled={!ready} aria-pressed={areaMode} onClick={() => {
                setAreaMode(!areaMode); setSelection(null); window.getSelection()?.removeAllRanges();
            }}>{areaMode ? '退出框选' : '框选图文'}</button>}
            {!readOnly && selection && !areaMode && <button type="button" onPointerDown={e => e.preventDefault()} onClick={() => {
                onSelect(selection); setSelection(null); window.getSelection()?.removeAllRanges();
            }}>引用选中文字</button>}
            <span className="rr-pdf-zoom">
                <button type="button" aria-label="缩小 PDF" disabled={zoom <= 1} onClick={() => setZoom(z => Math.max(1, z - 0.25))}>−</button>
                <span>{Math.round(zoom * 100)}%</span>
                <button type="button" aria-label="放大 PDF" disabled={zoom >= 3} onClick={() => setZoom(z => Math.min(3, z + 0.25))}>＋</button>
            </span>
        </div>
        {error ? <p role="alert" className="rr-pdf-status">{error}</p> :
            !ready && <p role="status" className="rr-pdf-status">正在读取第 {page} 页…</p>}
        <div ref={scrollBox} className="rr-pdf-scroll">
            <div ref={sheet} className="rr-pdf-sheet" aria-label={`PDF 第 ${page} 页`}>
                <div ref={surface} className="rr-pdf-surface" />
                <div ref={textLayer} className="rr-pdf-text" />
                {ready && anchors.filter(a => a.section === page - 1).flatMap((a, i) =>
                    (a.rects || (a.rect ? [a.rect] : [])).map((r, j) =>
                        <span key={`${i}-${j}`} className="rr-pdf-mark" style={rectStyle(r)} />))}
                {ready && activeRects.map((r, i) => <span key={i} ref={i === 0 ? focusMark : undefined}
                    className="rr-pdf-mark rr-pdf-focus" style={rectStyle(r)} />)}
                {ready && areaMode && !readOnly && <div className="rr-pdf-pick" onPointerDown={e => {
                    if (start.current || e.button !== 0) return;
                    start.current = { point: getPoint(e), pointer: e.pointerId };
                    e.currentTarget.setPointerCapture(e.pointerId);
                }} onPointerMove={e => {
                    if (start.current?.pointer === e.pointerId) setDrag(rectangle(start.current.point, getPoint(e)));
                }} onPointerUp={finishArea} onPointerCancel={() => { start.current = null; setDrag(null); }}>
                    {drag && <span className="rr-pdf-drag" style={rectStyle(drag)} />}
                </div>}
            </div>
        </div>
    </div>;
}
