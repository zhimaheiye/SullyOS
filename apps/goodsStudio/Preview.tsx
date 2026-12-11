import React, { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import {
  ART_SIZE, bound, createWorkspace, drawGoods, facePoint, imagePalette, isOnPhoto,
  originalColor, photoBox, placement,
  type GoodsDesign, type GoodsMode, type GoodsPoint, type GoodsStroke,
} from './artwork';

export interface GoodsPreviewHandle {
  exportPng(): Promise<Blob>;
  extractPalette(): string[];
}

interface Props {
  src: string;
  design: GoodsDesign;
  mode: GoodsMode;
  motionEnabled?: boolean;
  onChange: (patch: Partial<GoodsDesign>) => void;
  onPickColor?: (color: string) => void;
  onError?: (message: string) => void;
  onReady?: (ready: boolean) => void;
}

type Drag = {
  id: number; start: GoodsPoint; design: GoodsDesign; mode: GoodsMode;
  stroke?: GoodsStroke;
};
type CanvasPointer = React.PointerEvent<HTMLCanvasElement>;

function canvasPoint(event: CanvasPointer): GoodsPoint {
  const box = event.currentTarget.getBoundingClientRect();
  return { x: (event.clientX - box.left) * ART_SIZE / box.width, y: (event.clientY - box.top) * ART_SIZE / box.height };
}

function sourcePoint(point: GoodsPoint, image: HTMLImageElement, design: GoodsDesign) {
  const face = facePoint(point, design), art = placement(image, design);
  return { x: (face.x - art.x) / art.w, y: (face.y - art.y) / art.h };
}

const names = { badge: '圆形吧唧', palette: '印象色卡', card: '双闪小卡' };

export default forwardRef<GoodsPreviewHandle, Props>(function GoodsPreview(props, ref) {
  const { src, design, mode } = props;
  const callbacks = useRef(props);
  callbacks.current = props;
  const surface = useRef<HTMLCanvasElement>(null);
  const buffers = useRef<ReturnType<typeof createWorkspace>>();
  const drag = useRef<Drag | null>(null), frame = useRef(0);
  const motionBase = useRef<{ beta: number; gamma: number; rotation: number; x: number; y: number } | null>(null);
  const [loaded, setLoaded] = useState<{ src: string; image: HTMLImageElement } | null>(null);
  const image = loaded?.src === src ? loaded.image : null;

  useEffect(() => {
    let active = true;
    cancelAnimationFrame(frame.current); frame.current = 0;
    callbacks.current.onReady?.(false);
    drag.current = null;
    if (!src) { setLoaded(null); return; }
    const next = new Image();
    if (/^https?:/i.test(src)) next.crossOrigin = 'anonymous';
    next.onload = () => {
      if (active) setLoaded({ src, image: next });
    };
    next.onerror = () => {
      if (!active) return;
      setLoaded(null);
      callbacks.current.onError?.('图片未能打开，请重新导入。');
    };
    next.src = src;
    return () => { active = false; next.onload = null; next.onerror = null; };
  }, [src]);

  function draw(target: HTMLCanvasElement, source: HTMLImageElement, value: GoodsDesign) {
    buffers.current ??= createWorkspace();
    drawGoods(target, source, value, buffers.current);
  }

  function drawPreview() {
    if (!surface.current || !image) return;
    const current = callbacks.current.design;
    const stroke = drag.current?.stroke;
    draw(surface.current, image, stroke ? { ...current, strokes: [...current.strokes, stroke] } : current);
  }

  useLayoutEffect(() => {
    if (!image) {
      surface.current?.getContext('2d')?.clearRect(0, 0, 720, 720);
      return;
    }
    drawPreview();
  }, [image, design]);
  useEffect(() => { if (image) callbacks.current.onReady?.(true); }, [image]);
  useEffect(() => () => { cancelAnimationFrame(frame.current); }, []);
  useEffect(() => {
    motionBase.current = null;
    if (!props.motionEnabled || mode !== 'view' || !image) return;
    let lastSample = 0;
    function follow(event: DeviceOrientationEvent) {
      const { beta, gamma } = event;
      if (beta === null || gamma === null || !Number.isFinite(beta) || !Number.isFinite(gamma) || drag.current || document.hidden) return;
      const now = performance.now();
      if (now - lastSample < 32) return;
      lastSample = now;
      const { tiltX, tiltY } = callbacks.current.design;
      const rotation = screen.orientation?.angle ?? window.orientation ?? 0;
      const base = motionBase.current;
      if (!base || base.rotation !== rotation) {
        motionBase.current = { beta, gamma, rotation, x: tiltX, y: tiltY };
        return;
      }
      const horizontal = ((gamma - base.gamma + 540) % 360 - 180) / 32;
      const vertical = ((beta - base.beta + 540) % 360 - 180) / 32;
      const radians = rotation * Math.PI / 180;
      const x = bound(base.x + horizontal * Math.cos(radians) + vertical * Math.sin(radians), -1, 1);
      const y = bound(base.y + vertical * Math.cos(radians) - horizontal * Math.sin(radians), -1, 1);
      if (Math.abs(x - tiltX) > .01 || Math.abs(y - tiltY) > .01) callbacks.current.onChange({ tiltX: x, tiltY: y });
    }
    const resume = () => { motionBase.current = null; };
    window.addEventListener('deviceorientation', follow);
    document.addEventListener('visibilitychange', resume);
    return () => {
      window.removeEventListener('deviceorientation', follow);
      document.removeEventListener('visibilitychange', resume);
    };
  }, [props.motionEnabled, mode, image, design.back, design.kind]);

  useImperativeHandle(ref, () => ({
    async exportPng() {
      if (!image) throw new Error('图片还未载入');
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 1200;
      draw(canvas, image, design);
      return new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('生成成品图片失败')), 'image/png');
      });
    },
    extractPalette() {
      if (!image) throw new Error('图片还未载入');
      const colors = imagePalette(image);
      if (!colors.length) throw new Error('图里没有可提取的颜色');
      return colors;
    },
  }), [image, design]);

  function repaintStroke() {
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      drawPreview();
    });
  }

  function begin(event: CanvasPointer) {
    if (!image || drag.current || event.button !== 0) return;
    const start = canvasPoint(event), face = facePoint(start, design);
    if (mode !== 'view' && !isOnPhoto(face, design)) return;
    if (mode === 'pick') {
      try {
        const point = sourcePoint(start, image, design);
        const color = originalColor(image, point.x, point.y);
        if (color) callbacks.current.onPickColor?.(color);
        else callbacks.current.onError?.('此处是透明像素，请点有颜色的位置。');
      } catch { callbacks.current.onError?.('无法从这张图片取色。'); }
      return;
    }
    const gesture: Drag = { id: event.pointerId, start, design, mode };
    motionBase.current = null;
    if (mode === 'paint' || mode === 'erase') {
      gesture.stroke = { points: [sourcePoint(start, image, design)], radius: 15 / placement(image, design).w, erase: mode === 'erase' };
    }
    drag.current = gesture;
    event.currentTarget.setPointerCapture(event.pointerId);
    if (gesture.stroke) repaintStroke();
  }

  function move(event: CanvasPointer) {
    const gesture = drag.current;
    if (!gesture || gesture.id !== event.pointerId || !image) return;
    const point = canvasPoint(event), start = gesture.start, initial = gesture.design;
    if (gesture.stroke) {
      const next = sourcePoint(point, image, initial);
      const points = gesture.stroke.points, prev = points[points.length - 1];
      if (Math.hypot(next.x - prev.x, next.y - prev.y) < .001) return;
      points.push(next); repaintStroke();
    } else if (gesture.mode === 'crop') {
      const from = facePoint(start, initial), to = facePoint(point, initial);
      const r = photoBox(initial), art = placement(image, initial);
      callbacks.current.onChange({
        panX: art.w > r.w ? bound(initial.panX + (to.x - from.x) * 2 / (art.w - r.w), -1, 1) : 0,
        panY: art.h > r.h ? bound(initial.panY + (to.y - from.y) * 2 / (art.h - r.h), -1, 1) : 0,
      });
    } else if (gesture.mode === 'view') {
      callbacks.current.onChange({
        tiltX: bound(initial.tiltX + (point.x - start.x) / 185, -1, 1),
        tiltY: bound(initial.tiltY - (point.y - start.y) / 185, -1, 1),
      });
    }
  }

  function end(event: CanvasPointer, cancelled = false) {
    const gesture = drag.current;
    if (!gesture || gesture.id !== event.pointerId) return;
    if (!cancelled) move(event);
    drag.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    if (gesture.stroke) {
      cancelAnimationFrame(frame.current); frame.current = 0;
      if (cancelled) drawPreview();
      else callbacks.current.onChange({ strokes: [...callbacks.current.design.strokes, gesture.stroke] });
    }
  }

  return <canvas ref={surface} width={720} height={720} role="img"
    aria-label={`${names[design.kind]} · ${design.back ? '背面' : '正面'}`}
    style={{ display: 'block', width: '100%', height: 'auto', aspectRatio: '1', touchAction: 'none', cursor: mode === 'crop' ? 'move' : mode === 'view' ? 'grab' : 'crosshair' }}
    onPointerDown={begin} onPointerMove={move} onPointerUp={event => end(event)}
    onPointerCancel={event => end(event, true)} onLostPointerCapture={event => end(event, true)} />;
});
