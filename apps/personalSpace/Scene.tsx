import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import * as T from 'three';
import type { SceneProps, SpaceItem } from '../../utils/personalSpace/model';
import { cameraPath, cameraPose, editorPose, sceneCamera } from './sceneCamera';
import { itemDimensions, sceneClear, sceneMoveProblem, sceneRoomOverview, sceneShiftItems, sceneView } from './sceneLayout';
import { meshRoom } from './sceneMeshes';
import './scene.css';

export { sceneSurfaceHeight } from './sceneLayout';

type Graphics = {
    renderer: T.WebGLRenderer;
    camera: T.PerspectiveCamera;
    world?: ReturnType<typeof meshRoom>;
    worldLocked?: boolean;
    repaint: () => void;
    resize: () => void;
};
type Frame = { eye: T.Vector3; direction: T.Quaternion; door: number; book: number; bookId: string; field: number };
type Journey = { layout: string; start: Frame; elapsed: number; sample: (elapsed: number) => Frame };
type Drag = { id: string; pointer: number; clientX: number; clientY: number; floor: T.Vector3 | null; x: number; z: number };

const smooth = (t: number) => { const clamped = Math.min(1, Math.max(0, t)); return clamped * clamped * (3 - 2 * clamped); };

function viewDirection(eye: T.Vector3, target: T.Vector3) {
    return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().lookAt(eye, target, new T.Vector3(0, 1, 0)));
}

function initialFrame(props: SceneProps): Frame {
    const first = props.focus === 'door' ? 'door' : 'room';
    const pose = cameraPose(sceneView(props.room, first).pose);
    const field = first === 'room' ? sceneRoomOverview(props.room).field : 62;
    return { eye: pose.eye, direction: viewDirection(pose.eye, pose.target), door: first === 'door' ? 0 : 1, book: 0, bookId: '', field };
}

function interactive(props: SceneProps, item: SpaceItem) {
    return props.editing || (!props.canSelect || props.canSelect(item));
}

function projectItems(camera: T.PerspectiveCamera, items: SpaceItem[]) {
    camera.updateMatrixWorld();
    const anchor = new T.Vector3();
    return Object.fromEntries(items.map(item => {
        anchor.set(item.x, item.y + itemDimensions(item)[2] * item.scale * .68, item.z);
        anchor.applyMatrix4(camera.matrixWorldInverse);
        // A point behind the eye has no screen projection. Keep it on its own side of the camera.
        const x = anchor.z >= -camera.near ? (anchor.x < 0 ? 0 : 1) : T.MathUtils.clamp((anchor.applyMatrix4(camera.projectionMatrix).x + 1) / 2, 0, 1);
        return [item.id, Math.round(x * 1000) / 1000];
    }));
}

export default function Scene(props: SceneProps & { doorActions?: ReactNode }) {
    const locked = Boolean(props.locked);
    const room = useMemo(() => locked ? { ...props.room, items: [] } : props.room, [locked, props.room]);
    const focus = locked ? 'door' : props.focus;
    const editing = locked ? false : props.editing;
    const latest = useRef(props);
    latest.current = { ...props, room, focus, editing };
    const surface = useRef<HTMLDivElement>(null);
    const graphics = useRef<Graphics | null>(null);
    const frame = useRef<Frame | null>(null);
    const journey = useRef<Journey>();
    const lastClear = useRef<T.Vector3>();
    const settled = useRef(focus === 'door' ? 'door' : 'room');
    const finishMotion = useRef<(() => void) | null>(null);
    const bookTurn = useRef<{ id: string; from: number; progress: number }>();
    const lastPage = useRef<{ id: string; page: number }>();
    const revealTimer = useRef<ReturnType<typeof setTimeout>>();
    const drag = useRef<Drag | null>(null);
    const projection = useRef<Record<string, number>>();
    const [sceneStatus, setStatus] = useState<'loading' | 'ready' | 'fallback'>('loading');
    const [renderedLock, setRenderedLock] = useState<boolean>();
    const [showTargets, setShowTargets] = useState(false);
    const [peek, setPeek] = useState<string[]>([]);
    const [motion, setMotion] = useState(false);
    const [blocked, setBlocked] = useState('');
    const [completedFocus, setCompletedFocus] = useState(settled.current);
    const { theme, door, selected, lights, readingPage, readingNote } = props;
    const targets = room.items.filter(item => interactive(props, item));
    const surfaceReady = sceneStatus === 'ready' && renderedLock === locked;
    const layout = useMemo(() => JSON.stringify([room.id, room.width, room.depth, room.height, room.doorOffset, room.doorWidth, room.doorSwing,
        room.items.map(({ id, kind, variant, x, y, z, scale, rotation, parentId, camera }) => [id, kind, variant, x, y, z, scale, rotation, parentId, camera])]), [room]);
    const landedLayout = useRef(layout);
    const fallback = sceneStatus === 'fallback';

    function publishProjection(xs: Record<string, number>) {
        const callback = latest.current.onProjection;
        if (!callback) { projection.current = undefined; return; }
        const previous = projection.current;
        const keys = Object.keys(xs);
        if (previous && Object.keys(previous).length === keys.length && keys.every(key => xs[key] === previous[key])) return;
        projection.current = xs;
        callback(xs);
    }

    function reveal() {
        if (latest.current.locked || settled.current === 'door') return;
        if (revealTimer.current) clearTimeout(revealTimer.current);
        setPeek(targets.map(item => item.id));
        revealTimer.current = setTimeout(() => setPeek([]), 4200);
        graphics.current?.repaint();
    }

    useEffect(() => () => { if (revealTimer.current) clearTimeout(revealTimer.current); }, []);

    useEffect(() => {
        const element = surface.current;
        if (!element) return;
        let renderer: T.WebGLRenderer;
        try {
            renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
        } catch {
            setStatus('fallback');
            return;
        }
        const camera = new T.PerspectiveCamera(50, 1, .034, 100);
        const canvas = renderer.domElement;
        canvas.setAttribute('aria-hidden', 'true');
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.55));
        renderer.outputColorSpace = T.SRGBColorSpace;
        renderer.toneMapping = T.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.26;
        renderer.shadowMap.enabled = (navigator.hardwareConcurrency || 6) > 4;
        renderer.shadowMap.type = T.PCFShadowMap;
        renderer.shadowMap.autoUpdate = false;
        let redraw = 0;
        let available = true;
        let paintedLock: boolean | undefined;
        const state: Graphics = { renderer, camera, repaint, resize };
        graphics.current = state;
        element.append(canvas);

        function repaint() {
            if (redraw || !available) return;
            redraw = requestAnimationFrame(() => {
                redraw = 0;
                const world = state.world;
                const current = frame.current;
                if (!world || !current || state.worldLocked !== Boolean(latest.current.locked)) return;
                const fit = T.MathUtils.radToDeg(2 * Math.atan(Math.tan(T.MathUtils.degToRad(current.field) / 2) / camera.aspect));
                const fov = latest.current.editing ? 47 : T.MathUtils.clamp(fit, 44, 104);
                if (fov !== camera.fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
                if (latest.current.editing) {
                    const view = editorPose(latest.current.room, camera.aspect);
                    camera.position.copy(view.eye);
                    camera.lookAt(view.target);
                } else {
                    camera.position.copy(current.eye);
                    camera.quaternion.copy(current.direction);
                }
                world.setDoor(current.door);
                const turning = bookTurn.current?.id === current.bookId ? bookTurn.current : undefined;
                world.setBook(current.bookId, current.book, latest.current.readingPage ?? 0, Boolean(latest.current.readingNote), turning);
                renderer.render(world.root, camera);
                if (paintedLock !== state.worldLocked) { paintedLock = state.worldLocked; setRenderedLock(paintedLock); }
                if (!finishMotion.current && latest.current.onProjection) {
                    const indoor = !latest.current.locked && !latest.current.editing && settled.current !== 'door';
                    publishProjection(indoor ? projectItems(camera, latest.current.room.items) : {});
                }
            });
        }
        function resize() {
            if (!element) return;
            const width = Math.max(1, element.clientWidth), height = Math.max(1, element.clientHeight);
            camera.aspect = width / height;
            camera.updateProjectionMatrix();
            renderer.setSize(width, height);
            repaint();
        }
        const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(resize);
        observer?.observe(element);
        window.addEventListener('resize', resize);
        const loss = (event: Event) => { event.preventDefault(); available = false; setStatus('fallback'); };
        const restore = () => { available = true; renderer.shadowMap.needsUpdate = true; setStatus('ready'); repaint(); };
        canvas.addEventListener('webglcontextlost', loss);
        canvas.addEventListener('webglcontextrestored', restore);
        resize();
        setStatus('ready');
        return () => {
            if (redraw) cancelAnimationFrame(redraw);
            observer?.disconnect();
            window.removeEventListener('resize', resize);
            canvas.removeEventListener('webglcontextlost', loss);
            canvas.removeEventListener('webglcontextrestored', restore);
            renderer.dispose();
            renderer.forceContextLoss();
            canvas.remove();
            graphics.current = null;
        };
    }, []);

    useEffect(() => {
        frame.current = initialFrame(latest.current);
        journey.current = undefined;
        lastClear.current = undefined;
        landedLayout.current = layout;
        settled.current = latest.current.focus === 'door' ? 'door' : 'room';
        setCompletedFocus(settled.current);
        setBlocked('');
    }, [room.id, editing]);

    useEffect(() => {
        if (!locked) return;
        frame.current = initialFrame(latest.current);
        journey.current = undefined;
        lastClear.current = undefined;
        landedLayout.current = layout;
        settled.current = 'door';
        setCompletedFocus('door');
        setShowTargets(false);
        setPeek([]);
        setMotion(false);
        latest.current.onMotion?.(false);
        setBlocked('');
        publishProjection({});
    }, [locked]);

    const needsProjection = Boolean(props.onProjection);
    useEffect(() => {
        if (!needsProjection) projection.current = undefined;
        else if (sceneStatus === 'fallback' || locked || editing) publishProjection({});
        else graphics.current?.repaint();
    }, [needsProjection, sceneStatus, locked, editing]);

    useEffect(() => {
        const state = graphics.current;
        if (!state) return;
        const world = meshRoom(room, theme, door, Boolean(editing), state.repaint, locked);
        world.setLights(latest.current.lights);
        world.setOutline(latest.current.selected);
        state.world = world;
        state.worldLocked = locked;
        state.renderer.shadowMap.needsUpdate = true;
        state.resize();
        return () => { world.dispose(); if (state.world === world) state.world = undefined; };
    }, [room, theme, door, editing, locked]);

    useEffect(() => {
        const state = graphics.current;
        state?.world?.setLights(lights);
        state?.world?.setOutline(selected);
        state?.repaint();
    }, [lights, selected, readingPage, readingNote]);

    useEffect(() => {
        const id = frame.current?.bookId;
        const page = readingPage ?? 0;
        const previous = lastPage.current;
        lastPage.current = id ? { id, page } : undefined;
        bookTurn.current = undefined;
        if (!id || previous?.id !== id || previous.page === page || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
        const start = performance.now();
        let frameRequest = 0;
        const turn = (now: number) => {
            const time = Math.min(1, (now - start) / 420);
            bookTurn.current = time >= 1 ? undefined : { id, from: previous.page, progress: smooth(time) };
            graphics.current?.repaint();
            if (time < 1) frameRequest = requestAnimationFrame(turn);
        };
        frameRequest = requestAnimationFrame(turn);
        return () => { cancelAnimationFrame(frameRequest); bookTurn.current = undefined; };
    }, [readingPage, completedFocus]);

    useEffect(() => {
        if (!editing || !selected) return;
        const world = graphics.current?.world;
        const start = sceneView(room, 'room').pose.eye;
        const route = sceneCamera(room, 'room', selected, new T.Vector3(...start));
        world?.showRoute(route ? route.path.map(point => new T.Vector3(point.x, .036, point.z)) : []);
        graphics.current?.repaint();
        return () => world?.showRoute([]);
    }, [editing, selected, room]);

    useEffect(() => {
        if (editing) return;
        const current = frame.current ?? initialFrame(latest.current);
        frame.current = current;
        const requestedItem = room.items.find(entry => entry.id === focus);
        const requested = requestedItem || focus === 'door' ? focus : 'room';
        const from = settled.current;
        const previous = journey.current;
        if (!previous && from === requested && landedLayout.current === layout) return;
        const rewind = previous?.layout === layout && previous.elapsed > 0 ? previous : undefined;
        const start = rewind?.start ?? current;
        const requestGoal = rewind && from === requested ? undefined : sceneCamera(room, from, requested, start.eye, lastClear.current);
        const changedLayout = (previous?.layout ?? landedLayout.current) !== layout;
        const message = !requestGoal && (from !== requested || changedLayout && !!requestedItem)
            ? `${requestedItem ? `通往「${requestedItem.name}」的` : requested === 'door' ? '门前的' : '返回房间的'}路线被挡住了。` : '';
        const retreat = !requestGoal && changedLayout && from !== requested ? sceneCamera(room, from, from, start.eye, lastClear.current) : undefined;
        const stand = !requestGoal && !retreat && changedLayout && from !== 'door'
            ? sceneCamera(room, from, 'room', start.eye, lastClear.current) : undefined;
        const goal = requestGoal ?? retreat ?? stand;
        const destination = retreat ? from : stand ? 'room' : requested;
        const item = room.items.find(entry => entry.id === destination);
        setBlocked('');
        const angle = goal && viewDirection(goal.eye, goal.target);
        const activeBook = item?.kind === 'book' ? item.id : '';
        const field = destination === 'room' ? sceneRoomOverview(room).field
            : !item ? 62 : item.kind === 'desk' || item.kind === 'table' ? 61 : 56;
        const opening = !!goal && destination !== 'door' && start.door < .95;
        const leaving = !!goal && destination === 'door' && start.door > .05;
        const openDuration = opening ? 780 : 0;
        const walkDuration = !goal ? 0 : goal.close ? 560 : T.MathUtils.clamp(820 + (goal.path.length - 1) * 130, 850, 1370);
        const total = openDuration + walkDuration + (leaving ? 640 : 0);
        const path = goal && cameraPath(room, goal.path);
        const rewindFrom = rewind?.elapsed ?? 0;
        const rewindDuration = Math.min(650, rewindFrom);
        const startTime = performance.now();
        const media = window.matchMedia?.('(prefers-reduced-motion: reduce)');
        let next = 0;
        let ended = false;

        function show(value: Frame) {
            const old = frame.current, oldBook = old?.bookId;
            if (oldBook && oldBook !== value.bookId) graphics.current?.world?.setBook(oldBook, 0, 0, false);
            frame.current = value;
            const foot = { x: value.eye.x, z: value.eye.z };
            if (foot.z < room.depth / 2 - .08 && sceneClear(room, foot, foot)) lastClear.current = value.eye;
            if (graphics.current) {
                if (old?.door !== value.door || old?.book !== value.book || oldBook !== value.bookId) graphics.current.renderer.shadowMap.needsUpdate = true;
                graphics.current.repaint();
            }
        }

        function sample(elapsed: number): Frame {
            if (!path || !angle) return start;
            const walkElapsed = elapsed - openDuration;
            const t = smooth(walkElapsed / walkDuration);
            const door = opening ? T.MathUtils.lerp(start.door, 1, smooth(elapsed / openDuration))
                : leaving ? 1 - smooth((elapsed - walkDuration) / 640) : start.door;
            const direction = start.direction.clone().slerp(angle, goal?.close ? t : smooth((walkElapsed + 120) / walkDuration));
            const closingBook = start.bookId && start.bookId !== activeBook && (!activeBook || t < .30);
            const bookId = closingBook ? start.bookId : activeBook;
            const book = closingBook ? start.book * (1 - smooth(t * (activeBook ? 3.34 : 2.6)))
                : activeBook ? T.MathUtils.lerp(start.bookId === activeBook ? start.book : 0, 1, smooth((t - .30) / .70)) : 0;
            return { eye: path(t), direction, door, book, bookId, field: T.MathUtils.lerp(start.field, field, t) };
        }
        const forward = { layout, start, elapsed: 0, sample };

        function arrive() {
            if (ended) return;
            ended = true;
            cancelAnimationFrame(next);
            if (latest.current.locked && destination !== 'door') return;
            journey.current = undefined;
            finishMotion.current = null;
            setMotion(false);
            latest.current.onMotion?.(false);
            const report = (arrivedAt: string) => {
                setBlocked(message);
                latest.current.onBlocked?.(message, arrivedAt);
            };
            if (!goal || !angle) {
                if (rewind) show(start);
                if (message) {
                    // A layout edit can remove the close-up while every exit is physically obstructed.
                    // Stay at the actual camera position and drop the stale object panel.
                    const stillAt = changedLayout && !rewind && from !== 'door' ? 'room' : from;
                    settled.current = stillAt;
                    landedLayout.current = layout;
                    setCompletedFocus(stillAt);
                    report(stillAt);
                }
                return;
            }
            show({ eye: goal.eye, direction: angle, door: destination === 'door' ? 0 : 1, book: activeBook ? 1 : 0, bookId: activeBook, field });
            settled.current = destination;
            landedLayout.current = layout;
            setCompletedFocus(destination);
            if (message) report(destination);
            else if (from !== destination) latest.current.onArrive?.(destination);
        }
        function step(now: number) {
            if (latest.current.locked && destination !== 'door') return;
            const elapsed = now - startTime;
            if (elapsed >= rewindDuration + total || media?.matches) { arrive(); return; }
            if (rewind && elapsed < rewindDuration) {
                rewind.elapsed = rewindFrom * (1 - smooth(elapsed / rewindDuration));
                journey.current = rewind;
                show(rewind.sample(rewind.elapsed));
            } else {
                forward.elapsed = elapsed - rewindDuration;
                journey.current = forward;
                show(forward.sample(forward.elapsed));
            }
            next = requestAnimationFrame(step);
        }
        if (fallback || media?.matches || !rewind && (!goal || angle && !opening && !leaving &&
                goal.eye.distanceTo(current.eye) < .006 && current.direction.angleTo(angle) < .006 && current.bookId === activeBook)) {
            arrive();
        } else {
            setMotion(true);
            latest.current.onMotion?.(true);
            finishMotion.current = arrive;
            journey.current = rewind ?? forward;
            next = requestAnimationFrame(step);
        }
        return () => { cancelAnimationFrame(next); if (finishMotion.current === arrive) finishMotion.current = null; };
    }, [layout, focus, editing, fallback]);

    function cast(clientX: number, clientY: number) {
        const state = graphics.current;
        const rect = surface.current?.getBoundingClientRect();
        if (!state || !rect?.width || !rect.height) return null;
        const ray = new T.Raycaster();
        state.camera.updateMatrixWorld();
        ray.setFromCamera(new T.Vector2((clientX - rect.left) / rect.width * 2 - 1, 1 - (clientY - rect.top) / rect.height * 2), state.camera);
        return ray;
    }

    function hit(clientX: number, clientY: number) {
        const state = graphics.current;
        const ray = cast(clientX, clientY);
        if (!state?.world || !ray) return '';
        const hit = ray.intersectObjects(state.world.root.children, true).find(entry => {
            let node: T.Object3D | null = entry.object;
            while (node) { if (!node.visible) return false; node = node.parent; }
            return true;
        });
        for (let node = hit?.object; node; node = node.parent ?? undefined) {
            if (typeof node.userData.target === 'string') return node.userData.target;
        }
        return '';
    }

    function choose(id: string) {
        if (locked) {
            if (id === 'room') props.onSelect(id);
            return;
        }
        if (finishMotion.current) { finishMotion.current(); return; }
        const item = room.items.find(entry => entry.id === id);
        if (id === 'room' || id === 'door' || (item && interactive(props, item))) {
            setBlocked('');
            setShowTargets(false);
            setPeek([]);
            props.onSelect(id);
        }
    }

    function updateDrag(event: PointerEvent<HTMLDivElement>, item: SpaceItem) {
        const state = graphics.current;
        const active = drag.current;
        if (!active?.floor || !state?.world) return;
        const ray = cast(event.clientX, event.clientY);
        const plane = new T.Plane(new T.Vector3(0, 1, 0), -item.y);
        const floor = ray?.ray.intersectPlane(plane, new T.Vector3());
        if (!floor) return;
        active.x = Math.round((item.x + floor.x - active.floor.x) * 20) / 20;
        active.z = Math.round((item.z + floor.z - active.floor.z) * 20) / 20;
        for (const moved of sceneShiftItems(room.items, item.id, active.x, active.z)) state.world.objects.get(moved.id)?.position.set(moved.x, moved.y, moved.z);
        state.world.setOutline(item.id);
        state.renderer.shadowMap.needsUpdate = true;
        state.repaint();
    }

    function startPointer(event: PointerEvent<HTMLDivElement>) {
        if (event.button !== 0 || !surfaceReady) return;
        const id = hit(event.clientX, event.clientY);
        const item = room.items.find(entry => entry.id === id);
        if (editing && item) props.onSelect(id);
        const floor = item && editing && props.onMove ? cast(event.clientX, event.clientY)?.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), -item.y), new T.Vector3()) : null;
        drag.current = { id, pointer: event.pointerId, clientX: event.clientX, clientY: event.clientY, floor: floor ?? null, x: item?.x ?? 0, z: item?.z ?? 0 };
        event.currentTarget.setPointerCapture(event.pointerId);
    }

    function resetDraggedPositions() {
        const state = graphics.current;
        for (const item of room.items) state?.world?.objects.get(item.id)?.position.set(item.x, item.y, item.z);
        state?.world?.setOutline(selected);
        if (state) state.renderer.shadowMap.needsUpdate = true;
        state?.repaint();
    }

    function moveItem(id: string, x: number, z: number) {
        const problem = sceneMoveProblem(room, id, x, z, door);
        if (problem) {
            resetDraggedPositions();
            setBlocked(problem);
            props.onBlocked?.(problem);
            return;
        }
        setBlocked('');
        props.onMove?.(id, x, z);
        resetDraggedPositions();
    }

    function movePointer(event: PointerEvent<HTMLDivElement>) {
        if (!editing || !drag.current || drag.current.pointer !== event.pointerId) return;
        if (Math.hypot(event.clientX - drag.current.clientX, event.clientY - drag.current.clientY) < 4) return;
        const item = room.items.find(entry => entry.id === drag.current?.id);
        if (item) updateDrag(event, item);
    }

    function endPointer(event: PointerEvent<HTMLDivElement>) {
        const active = drag.current;
        if (!active || active.pointer !== event.pointerId) return;
        drag.current = null;
        const moved = Math.hypot(event.clientX - active.clientX, event.clientY - active.clientY) > 4;
        if (event.type === 'pointercancel') { if (editing) resetDraggedPositions(); return; }
        if (editing) {
            if (moved && active.floor && props.onMove) moveItem(active.id, active.x, active.z);
            return;
        }
        if (!moved) {
            if (locked) { if (active.id === 'room') choose('room'); }
            else if (finishMotion.current) finishMotion.current();
            else if (completedFocus === 'door') { if (active.id === 'room') choose('room'); }
            else if (active.id && active.id !== 'room') choose(active.id);
            else reveal();
        }
    }

    function handleKey(event: KeyboardEvent<HTMLDivElement>) {
        if (event.target !== event.currentTarget) return;
        const changes: Record<string, [number, number]> = { ArrowLeft: [-.1, 0], ArrowRight: [.1, 0], ArrowUp: [0, -.1], ArrowDown: [0, .1] };
        const change = changes[event.key];
        const item = editing && room.items.find(entry => entry.id === selected);
        if (change && item && props.onMove) { event.preventDefault(); moveItem(item.id, item.x + change[0], item.z + change[1]); }
        else if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            if (locked) choose('room');
            else if (finishMotion.current) finishMotion.current();
            else if (!editing && completedFocus === 'door') choose('room');
            else setShowTargets(value => !value);
        }
    }

    const outside = locked || (!editing && completedFocus === 'door' && focus === 'door');
    const currentItem = room.items.find(item => item.id === completedFocus);
    const canShowTargets = !outside && (showTargets || sceneStatus === 'fallback');
    return <div className="ps-room-scene" data-theme={theme} data-door={door} data-editing={editing || undefined} data-outside={outside || undefined} tabIndex={0} aria-label={`${room.name}场景`} onKeyDown={handleKey}>
        <div ref={surface} className={`ps-room-surface${surfaceReady ? '' : ' ps-room-surface-hidden'}`} onPointerDown={startPointer} onPointerMove={movePointer} onPointerUp={endPointer} onPointerCancel={endPointer} onLostPointerCapture={event => { if (drag.current?.pointer === event.pointerId) { drag.current = null; if (editing) resetDraggedPositions(); } }} />
        {!surfaceReady && <div className="ps-room-fallback" aria-hidden="true">
            {outside ? <div className="ps-room-fallback-door"><i /><i /><b /></div> : <div className="ps-room-plan" style={{ aspectRatio: `${room.width}/${room.depth}`, backgroundColor: room.floor }}>
                {room.items.map(item => {
                    const [w, d] = itemDimensions(item);
                    return <span key={item.id} data-kind={item.kind} data-selected={item.id === (editing ? selected : completedFocus) || undefined} style={{
                        left: `${50 + 100 * item.x / room.width}%`, top: `${50 + 100 * item.z / room.depth}%`, width: `${100 * w * item.scale / room.width}%`, height: `${100 * d * item.scale / room.depth}%`, transform: `translate(-50%, -50%) rotate(${-item.rotation}deg)`, backgroundColor: item.color, zIndex: Math.floor(item.y * 10) + (item.kind === 'rug' ? 0 : 1),
                    }} />;
                })}
            </div>}
        </div>}
        <div className="ps-room-vignette" aria-hidden="true" />
        {surfaceReady && !editing && !outside && !motion && !canShowTargets && peek.length > 0 &&
            <TargetMarkers graphics={graphics.current} items={targets.filter(item => peek.includes(item.id))} onSelect={choose} />}
        {!locked && blocked && !props.onBlocked && <p className="ps-room-message" role="status">{blocked}</p>}
        <div className="ps-room-access" data-door-actions={outside && (!motion || locked) && Boolean(props.doorActions) || undefined}>
            {motion && !locked ? <button type="button" onClick={() => finishMotion.current?.()}>跳过过渡</button> : outside ? <>
                <button type="button" className="ps-room-entry" onClick={() => choose('room')}>推门</button>
                {props.doorActions}
            </> : <>
                {sceneStatus !== 'fallback' && <button type="button" aria-expanded={showTargets} onClick={() => setShowTargets(value => !value)} aria-label={editing ? '选择物件' : '查看场景目标'} className="ps-room-target-switch"><svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round"><path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" /></svg></button>}
                {canShowTargets && <div className="ps-room-targets" aria-label={editing ? '选中物件' : '前往场景中的位置'}>
                    {targets.map(item => <button type="button" key={item.id} onClick={() => choose(item.id)} aria-pressed={item.id === (editing ? selected : completedFocus)}>{item.name}</button>)}
                    {!editing && currentItem && <button type="button" onClick={() => choose('room')}>回到房间</button>}
                    {!editing && <button type="button" onClick={() => choose('door')}>回到门口</button>}
                </div>}
            </>}
        </div>
    </div>;
}

type LabelBox = {left:number; top:number; right:number; bottom:number};

// Work in local CSS pixels even when the phone shell is scaled on a desktop.
function placeLabels(layer:HTMLDivElement, buttons:HTMLButtonElement[], controls:HTMLElement[]) {
    const view=layer.getBoundingClientRect();
    const w=layer.clientWidth, h=layer.clientHeight;
    if (!view.width || !view.height || !w || !h) return;
    const sx=w/view.width, sy=h/view.height;
    const occupied:LabelBox[]=controls.map(el=>el.getBoundingClientRect()).filter(box=>box.width && box.height).map(box=>({
        left:(box.left-view.left)*sx, right:(box.right-view.left)*sx,
        top:(box.top-view.top)*sy, bottom:(box.bottom-view.top)*sy,
    }));
    const measured=buttons.map(button=>({button, width:button.offsetWidth, height:button.offsetHeight,
        x:Number(button.dataset.x)*w, y:Number(button.dataset.y)*h}));
    const near=(a:LabelBox,b:LabelBox)=>a.left<b.right+8 && a.right>b.left-8 && a.top<b.bottom+8 && a.bottom>b.top-8;
    for (const {button,width,height,x,y} of measured) {
        const connector=button.previousElementSibling as SVGSVGElement;
        const line=connector.querySelector('line')!;
        const dot=connector.querySelector('circle')!;
        const maxShift=Math.min(168,Math.max(80,Math.min(w,h)*.44));
        let best:LabelBox|undefined, score=Infinity;
        for(let r=0;r<=maxShift;r+=10) {
            const count=r ? 16 : 1;
            for(let i=0;i<count;i++) {
                const angle=2*Math.PI*i/count;
                const left=Math.round(Math.min(w-width-8,Math.max(8,x+Math.sin(angle)*r-width/2)));
                const top=Math.round(Math.min(h-height-8,Math.max(8,y-Math.cos(angle)*r-height/2)));
                const rect={left,top,right:left+width,bottom:top+height};
                if (left<8 || top<8 || occupied.some(box=>near(box,rect))) continue;
                const dx=left+width/2-x, dy=top+height/2-y;
                const distance=Math.hypot(dx,dy);
                if (distance>maxShift) continue;
                // Prefer the space just above the object. Leave neighbouring anchors visible.
                const obscures=measured.some(p=>p.button!==button && p.x>left-3 && p.x<rect.right+3 && p.y>top-3 && p.y<rect.bottom+3);
                const cost=distance+Math.abs(dx)*.15+(dy>0?5:0)+(obscures?45:0);
                if(cost<score) {best=rect;score=cost;}
            }
            if(score<r) break;
        }
        if (!best) {
            button.style.visibility='hidden';
            connector.style.visibility='hidden';
            continue;
        }
        occupied.push(best);
        button.style.left=best.left+'px';
        button.style.top=best.top+'px';
        button.style.visibility='visible';
        const endX=Math.max(best.left,Math.min(best.right,x)), endY=Math.max(best.top,Math.min(best.bottom,y));
        connector.style.visibility=Math.hypot(endX-x,endY-y)>7 ? 'visible' : 'hidden';
        line.setAttribute('x1',String(x));line.setAttribute('y1',String(y));
        line.setAttribute('x2',String(endX));line.setAttribute('y2',String(endY));
        dot.setAttribute('cx',String(x));dot.setAttribute('cy',String(y));
    }
}

function TargetMarkers({ graphics, items, onSelect }: { graphics: Graphics | null; items: SpaceItem[]; onSelect: (id: string) => void }) {
    const layer=useRef<HTMLDivElement>(null);
    useLayoutEffect(()=>{
        const root=layer.current;
        if (!root) return;
        const host=root.closest('.psc-stage, .psh-visit') ?? root.parentElement!;
        const controls=Array.from(host.querySelectorAll<HTMLElement>(
            '.ps-room-access,.psc-stage-top,.psh-visit-top,.psh-talk,.psh-voice,.psh-here,.psh-alert,.ps-object-tray'));
        const buttons=Array.from(root.querySelectorAll('button'));
        const layout=()=>placeLabels(root,buttons,controls);
        layout();
        const observer=new ResizeObserver(layout);
        for(const node of [root,...buttons,...controls]) observer.observe(node);
        return ()=>observer.disconnect();
    });
    if (!graphics?.world) return null;
    const { camera, world } = graphics;
    camera.updateMatrixWorld();
    const look = camera.getWorldDirection(new T.Vector3());
    const priority=(item:SpaceItem)=>['book','scroll','phone','laptop','monitor','lamp','mirror','board'].includes(item.kind) ? 0 : item.kind==='rug' ? 2 : 1;
    return <div ref={layer} className="ps-room-markers">{items.sort((a,b)=>priority(a)-priority(b)).map(item => {
        const [w, d, height] = itemDimensions(item);
        const vector = new T.Vector3(item.x, item.y + height * item.scale * .68, item.z);
        if (vector.clone().sub(camera.position).dot(look) < 0) return null;
        const ray = new T.Raycaster(camera.position, vector.clone().sub(camera.position).normalize());
        const blocking = ray.intersectObjects(world.root.children, true).find(entry => {
            for (let node: T.Object3D | null = entry.object; node; node = node.parent) if (!node.visible) return false;
            return true;
        });
        if (blocking && blocking.distance < vector.distanceTo(camera.position) - Math.max(w, d) * item.scale / 2 - .03) {
            let node: T.Object3D | null = blocking.object;
            while (node && node.userData.target !== item.id) node = node.parent;
            if (!node) return null;
        }
        const projected = vector.project(camera);
        if (Math.abs(projected.x) > .89 || Math.abs(projected.y) > .85) return null;
        return <div className="ps-room-pin" key={item.id}>
            <svg aria-hidden="true"><line/><circle r="3"/></svg>
            <button type="button" title={item.name} data-x={(1+projected.x)/2} data-y={(1-projected.y)/2}
                onClick={()=>onSelect(item.id)}>{item.name}</button>
        </div>;
    })}</div>;
}
