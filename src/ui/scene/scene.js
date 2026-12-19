/**
 * The 3D view: draws the current state and answers "what is under the finger?".
 * Rebuilt fully on every render call; the camera persists.
 * @module ui/scene/scene
 */
import { outlineMesh } from '../../core/outline.js';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { alongLine, bounds, ends } from '../../core/shape-geometry.js';
import { stitchStyle } from '../stitch-style.js';
import { createGuides, gridHalf } from './guides.js';
import { BUILDERS, SHARED_GEOMETRIES, designOutline } from './part-views.js';

/**
 * @typedef {import('../../core/pattern.js').Result} Result
 * @typedef {import('../../core/geometry.js').StitchPoint} StitchPoint
 * @typedef {import('../../core/project.js').Shape} Shape
 * @typedef {{partId: string, round: number, index: number}} StitchRef
 * @typedef {object} SceneState
 * @property {Result} result
 * @property {Map<string, StitchPoint[]>} points by part id
 * @property {Shape[]} shapes
 * @property {'shapes'|'stitches'|'making'} mode 'shapes': grabbable part ghosts; 'stitches': stitch
 *   marker; 'making': See it made (no ghosts, no centre line; {@link showMaking} shows the making)
 * @property {Set<string>} hiddenIds shapes not drawn; a piece is hidden when any of its balls is
 * @property {'plush'|'yarn'|'structure'} style
 * @property {'yarn'|'types'} colorMode stitches coloured by their yarn or by their stitch type
 * @property {Map<string, string>} yarnColors yarn id → colour
 * @property {'low'|'high'} quality
 * @property {boolean} showShapes outlines of all shapes
 * @property {string|null} selectedId selected shape
 * @property {Set<string>} [lit] shapes lit up to be tapped (connecting by pointing)
 * @property {StitchRef|null} selStitch
 * @property {{partId: string, from: number, to: number}|null} highlight rounds
 * @property {{partId: string, rounds: number[]}|null} [stuffMarks] rounds the piece is stuffed
 *   after, shown as rings
 * @property {boolean} snapping a dragged shape is snapped to the centre line
 * @property {'line'|'grid'} [guides] the centre line only, or lines in all three directions and
 *   see-through sheets
 * @typedef {import('../../core/making.js').MakingFrame} MakingFrame
 * @typedef {import('../../core/vector.js').Vec3} Vec3
 * @typedef {ReturnType<typeof createScene>} Scene
 */

/** Camera: vertical field of view (degrees), clip planes and start position (stitch units). */
const FOV = 38;
const NEAR = 0.1;
const FAR = 1000;
const CAMERA_START = [14, 12, 48];
/** JPEG quality of `snapshot()` (the PDF cover). */
const SNAPSHOT_QUALITY = 0.9;
/** Closest and farthest camera distance from the point looked at (stitch units). */
const ZOOM_RANGE = { min: 4, max: 400 };
const TARGET_START = [0, 4, 0];
/** Margin around the shapes when fitting the view. */
const FIT_MARGIN = 1.05;
/** Steps along a two-ended shape's outline, and around it. */
const LATHE_STEPS = 48;
const LATHE_SEGMENTS = 40;
/** Highest device pixel ratio rendered (performance on tablets). */
const MAX_PIXEL_RATIO = 2;
/** Picking a surface between stitches selects the nearest stitch within this distance. */
const SURFACE_PICK_REACH = 1.5;
/** Opacity of shape ghosts: selected, shown, hidden (still grabbable). */
const GHOST_OPACITY = { selected: 0.28, lit: 0.35, shown: 0.1, hidden: 0 };
const OUTLINE_OPACITY = { selected: 1, shown: 0.6 };
/** See it made: how strongly the design shows over the finished toy. */
const DESIGN_OPACITY = 0.25;
/** The side view looks a quarter turn round from the big view. */
const SIDE_TURN = Math.PI / 2;
const UP = new THREE.Vector3(0, 1, 0);
/** Selected-stitch ring: radius, tube, and distance above the stitch (stitch units). */
const MARKER_RADIUS = 0.75;
const MARKER_TUBE = 0.1;
const MARKER_GAP = 0.1;
/** Marker lift above non-plush views (stitch units). */
const MARKER_LIFT_YARN = 0.35;
/** A stuffing ring: thickness, and how many points per stitch along its round. */
const STUFF_RING_TUBE = 0.12;
const STUFF_RING_STEPS = 4;
/** Centre line extent (stitch units). */
const AXIS_FROM = -40;
const AXIS_TO = 60;
/** Quick views: direction from the target to the camera. Top is tilted slightly to keep "up". */
const VIEW_DIRECTIONS = {
  front: [0, 0, 1],
  side: [1, 0, 0],
  back: [0, 0, -1],
  top: [0, 1, 0.02],
};

const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const vec = (p) => new THREE.Vector3(p.x, p.y, p.z);

/**
 * @param {HTMLElement} stage element the canvas is put into (sized by CSS)
 */
export function createScene(stage) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO));
  stage.prepend(renderer.domElement);
  const canvas = renderer.domElement;
  const colors = {
    accent: css('--accent'),
    ghost: css('--ghost'),
    ghostLine: css('--ghost-line'),
    lit: css('--lit'),
    axis: css('--axis'),
  };

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(css('--bg'));
  const camera = new THREE.PerspectiveCamera(FOV, 1, NEAR, FAR);
  camera.position.set(...CAMERA_START);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.minDistance = ZOOM_RANGE.min;
  controls.maxDistance = ZOOM_RANGE.max;
  controls.target.set(...TARGET_START);

  scene.add(new THREE.HemisphereLight(0xffffff, 0xd2c2ad, 1.5));
  const sun = new THREE.DirectionalLight(0xffffff, 1.5);
  sun.position.set(12, 22, 18);
  const rim = new THREE.DirectionalLight(0xffffff, 0.5);
  rim.position.set(-15, 5, -10);
  scene.add(sun, rim);

  const axisMaterial = new THREE.LineDashedMaterial({
    color: colors.axis,
    dashSize: 0.8,
    gapSize: 0.6,
  });
  const axisLine = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, AXIS_FROM, 0),
      new THREE.Vector3(0, AXIS_TO, 0),
    ]),
    axisMaterial,
  );
  axisLine.computeLineDistances();
  scene.add(axisLine);
  const guides = createGuides(THREE, colors);
  scene.add(guides.group);

  const ghostGroup = new THREE.Group();
  const resultGroup = new THREE.Group();
  /** See it made: the design, see-through over the finished toy. */
  const designGroup = new THREE.Group();
  scene.add(resultGroup, ghostGroup, designGroup);
  const ghostGeometry = new THREE.SphereGeometry(1, 40, 20);
  const marker = new THREE.Mesh(
    new THREE.TorusGeometry(MARKER_RADIUS, MARKER_TUBE, 8, 32),
    new THREE.MeshBasicMaterial({ color: colors.accent }),
  );
  marker.visible = false;
  scene.add(marker);

  /** @type {THREE.Object3D[]} */
  let pickables = [];
  /** @type {THREE.Object3D[]} */
  let surfaces = [];
  /** @type {SceneState | null} */
  let state = null;
  /** Ids of the result parts that are drawn. */
  let shownParts = new Set();
  /** Per drawn part: its group (moved while it is sewn on) and how to show only its first stitches. */
  let partGroups = new Map();
  let reveals = new Map();
  /** Per drawn part: how to show it where the fabric is (See it made), and the shape it shows. */
  let deforms = new Map();
  let shapes = new Map();

  function clear(group) {
    for (const child of [...group.children]) {
      group.remove(child);
      if (child.isGroup) clear(child);
      const shared =
        child.geometry === ghostGeometry ||
        SHARED_GEOMETRIES.has(child.geometry) ||
        child.userData.cachedGeometry;
      if (child.geometry && !shared) child.geometry.dispose();
      if (child.material) child.material.dispose();
    }
  }

  function buildGhosts() {
    clear(ghostGroup);
    if (state.mode !== 'shapes') return;
    for (const shape of state.shapes) {
      if (state.hiddenIds.has(shape.id)) continue;
      const selected = shape.id === state.selectedId;
      const lit = !!state.lit?.has(shape.id);
      // Always present so it can be grabbed, even when outlines are switched off.
      const opacity = selected
        ? GHOST_OPACITY.selected
        : lit
          ? GHOST_OPACITY.lit
          : state.showShapes
            ? GHOST_OPACITY.shown
            : GHOST_OPACITY.hidden;
      const ghost = new THREE.Mesh(
        ghostGeometry,
        new THREE.MeshStandardMaterial({
          color: selected ? colors.accent : lit ? colors.lit : colors.ghost,
          transparent: true,
          depthWrite: false,
          opacity,
        }),
      );
      if (shape.outline) placeOutline(ghost, shape);
      else if (shape.end) placeLathe(ghost, shape);
      else {
        ghost.position.set(shape.x, shape.y, shape.z);
        ghost.scale.setScalar(shape.r);
      }
      ghost.userData.shapeId = shape.id;
      ghostGroup.add(ghost);
      // The flat outline circle only fits a ball.
      if (shape.end || (!selected && !state.showShapes)) continue;
      const outline = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.CircleGeometry(shape.r, 48)),
        new THREE.LineBasicMaterial({
          color: selected ? colors.accent : colors.ghostLine,
          transparent: true,
          opacity: selected ? OUTLINE_OPACITY.selected : OUTLINE_OPACITY.shown,
        }),
      );
      outline.position.copy(ghost.position);
      outline.userData.billboard = true;
      ghostGroup.add(outline);
    }
  }

  /**
   * Give a ghost the surface of a part shaped by its outline.
   * @param {THREE.Mesh} ghost
   * @param {Shape} shape
   */
  function placeOutline(ghost, shape) {
    const { positions, indices } = outlineMesh(/** @type {any} */ (shape));
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    ghost.geometry = geometry;
  }

  /**
   * Give a ghost the outline of a shape with two ends: its profile turned around its axis.
   * @param {THREE.Mesh} ghost
   * @param {Shape} shape
   */
  function placeLathe(ghost, shape) {
    const { a, b } = ends(shape);
    const axis = new THREE.Vector3(b.x - a.x, b.y - a.y, b.z - a.z).normalize();
    const along = alongLine(shape, { origin: a, axis });
    const points = [];
    for (let i = 0; i <= LATHE_STEPS; i++) {
      const t = along.min + ((along.max - along.min) * i) / LATHE_STEPS;
      points.push(new THREE.Vector2(along.radiusAt(t), t));
    }
    ghost.geometry = new THREE.LatheGeometry(points, LATHE_SEGMENTS);
    ghost.position.set(a.x, a.y, a.z);
    ghost.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis);
  }

  /** A ring along each round the chosen piece is stuffed after, just off its surface. */
  function buildStuffRings() {
    const marks = state.stuffMarks;
    const group = marks && partGroups.get(marks.partId);
    if (!group) return;
    const part = state.result.parts.find((p) => p.id === marks.partId);
    const pts = state.points.get(marks.partId);
    const lift = MARKER_LIFT_YARN + MARKER_GAP;
    for (const round of marks.rounds) {
      const ring = pts.filter((p) => p.round === round);
      if (ring.length < 2) continue;
      const closed = !part.rounds.find((rd) => rd.index === round)?.row;
      const curve = new THREE.CatmullRomCurve3(
        ring.map((p) => vec(p).addScaledVector(vec(p.normal), lift)),
        closed,
      );
      const tube = new THREE.TubeGeometry(
        curve,
        ring.length * STUFF_RING_STEPS,
        STUFF_RING_TUBE,
        6,
        closed,
      );
      group.add(new THREE.Mesh(tube, new THREE.MeshBasicMaterial({ color: colors.accent })));
    }
  }

  function placeMarker() {
    const sel = state.selStitch;
    const pts = sel && state.points.get(sel.partId);
    const s = pts && pts.find((p) => p.round === sel.round && p.index === sel.index);
    marker.visible = !!s && state.mode === 'stitches';
    if (!marker.visible) return;
    const n = vec(s.normal);
    const lift =
      (state.style === 'plush' ? stitchStyle(s.type).lift : MARKER_LIFT_YARN) + MARKER_GAP;
    marker.position.copy(vec(s)).addScaledVector(n, lift);
    marker.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
  }

  /**
   * Redraw everything for a new state.
   * @param {SceneState} next
   */
  function render(next) {
    state = next;
    clear(resultGroup);
    pickables = [];
    surfaces = [];
    shownParts = new Set();
    partGroups = new Map();
    reveals = new Map();
    deforms = new Map();
    shapes = new Map();
    clear(designGroup);
    for (const part of state.result.parts) {
      if (part.balls.some((b) => state.hiddenIds.has(b.id))) continue;
      shownParts.add(part.id);
      const group = new THREE.Group();
      resultGroup.add(group);
      const ctx = { state, group, pickables, surfaces, reveal: null, deform: null };
      BUILDERS[state.style](part, state.points.get(part.id), ctx);
      partGroups.set(part.id, group);
      if (ctx.reveal) reveals.set(part.id, ctx.reveal);
      if (ctx.deform) deforms.set(part.id, ctx.deform);
    }
    buildStuffRings();
    buildGhosts();
    placeMarker();
    axisLine.visible = state.mode !== 'making';
    guides.group.visible = state.guides === 'grid' && state.mode !== 'making';
    if (guides.group.visible) guides.update(gridHalf(state.shapes));
    axisMaterial.color.set(state.snapping ? colors.accent : colors.axis);
  }

  /**
   * See it made: show only what is made so far, sewn-on parts where they are, each part in the
   * shape the fabric has now, a ring at the newest stitch. Null shows every part whole, as
   * designed and in its place.
   * @param {(MakingFrame & {shapes?: Map<string, Vec3[]|null>})|null} frame
   */
  function showMaking(frame) {
    for (const [id, group] of partGroups) {
      const off = frame?.offsets.get(id);
      group.position.set(off?.x || 0, off?.y || 0, off?.z || 0);
      reveals.get(id)?.(frame?.counts.get(id) ?? Infinity);
      const shape = frame?.shapes?.get(id) ?? null;
      if ((shapes.get(id) ?? null) === shape) continue;
      shapes.set(id, shape);
      deforms.get(id)?.(shape);
    }
    const at = frame?.at;
    const s = at && shownParts.has(at.partId) && state.points.get(at.partId)?.[at.index];
    marker.visible = !!s;
    if (!s) return;
    const n = vec(s.normal);
    marker.position
      .copy(vec(shapes.get(at.partId)?.[at.index] ?? s))
      .addScaledVector(n, MARKER_LIFT_YARN + MARKER_GAP)
      .add(partGroups.get(at.partId).position);
    marker.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
  }

  /**
   * See it made, at the end: the design see-through over the finished toy, or not.
   * @param {boolean} on
   */
  function showDesign(on, drop = 0) {
    clear(designGroup);
    if (!on || !state) return;
    designGroup.position.y = -drop;
    for (const part of state.result.parts) {
      if (!shownParts.has(part.id)) continue;
      const outline = new THREE.Mesh(
        designOutline(part),
        new THREE.MeshBasicMaterial({
          color: colors.ghost,
          transparent: true,
          opacity: DESIGN_OPACITY,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
      );
      designGroup.add(outline);
    }
  }

  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  function setRay(e) {
    // Meshes rebuilt since the last frame have no world position yet: a tap right after a
    // change would miss them.
    scene.updateMatrixWorld();
    camera.updateMatrixWorld();
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
  }

  /**
   * @param {{clientX: number, clientY: number}} e
   * @returns {string|null} id of the visible shape under the pointer ('shapes' mode only)
   */
  function pickShape(e) {
    if (!state || state.mode !== 'shapes') return null;
    setRay(e);
    const hit = ray.intersectObjects(
      ghostGroup.children.filter((c) => c.isMesh),
      false,
    )[0];
    return hit ? hit.object.userData.shapeId : null;
  }

  /**
   * Stitch under the pointer; tapping the surface between stitches picks the nearest one.
   * @param {{clientX: number, clientY: number}} e
   * @returns {StitchRef|null}
   */
  function pickStitch(e) {
    if (!state) return null;
    setRay(e);
    const hit = ray.intersectObjects([...pickables, ...surfaces], false)[0];
    if (!hit) return null;
    if (hit.object.userData.lookup) return hit.object.userData.lookup[hit.instanceId];
    let best = null;
    let bestDistance = SURFACE_PICK_REACH;
    for (const [partId, pts] of state.points) {
      if (!shownParts.has(partId)) continue;
      for (const s of pts) {
        const d = hit.point.distanceTo(vec(s));
        if (d < bestDistance) {
          bestDistance = d;
          best = { partId, round: s.round, index: s.index };
        }
      }
    }
    return best;
  }

  const dragPlane = new THREE.Plane();
  const hitPoint = new THREE.Vector3();

  /**
   * Start dragging a shape on the plane through its centre, facing the camera.
   * @param {{clientX: number, clientY: number}} e
   * @param {Shape} shape
   * @returns {THREE.Vector3} offset from the pointer to the shape centre
   */
  function beginDrag(e, shape) {
    setRay(e);
    const centre = vec(shape);
    dragPlane.setFromNormalAndCoplanarPoint(camera.getWorldDirection(new THREE.Vector3()), centre);
    ray.ray.intersectPlane(dragPlane, hitPoint);
    return centre.sub(hitPoint);
  }

  /**
   * @param {{clientX: number, clientY: number}} e
   * @param {THREE.Vector3} offset from {@link beginDrag}
   * @returns {THREE.Vector3|null} new shape centre
   */
  function dragPoint(e, offset) {
    setRay(e);
    return ray.ray.intersectPlane(dragPlane, hitPoint) ? hitPoint.clone().add(offset) : null;
  }

  /**
   * Point the camera at all shapes.
   * @param {Shape[]} shapes
   */
  function fit(shapes) {
    if (!shapes.length) return;
    const box = new THREE.Box3();
    for (const s of shapes) {
      const { min, max } = bounds(s);
      box.union(
        new THREE.Box3(
          new THREE.Vector3(min.x, min.y, min.z),
          new THREE.Vector3(max.x, max.y, max.z),
        ),
      );
    }
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    const dir = camera.position.clone().sub(controls.target).normalize();
    const dist = (sphere.radius / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2))) * FIT_MARGIN;
    controls.target.copy(sphere.center);
    camera.position.copy(sphere.center).addScaledVector(dir, dist);
  }

  /**
   * Turn the camera to a fixed view, keeping the distance and the point it looks at.
   * @param {keyof typeof VIEW_DIRECTIONS} name
   */
  function setView(name) {
    const dir = new THREE.Vector3(...VIEW_DIRECTIONS[name]).normalize();
    const distance = camera.position.distanceTo(controls.target);
    camera.position.copy(controls.target).addScaledVector(dir, distance);
    controls.update();
  }

  /**
   * Come closer (factor < 1) or step back (factor > 1), keeping the point looked at.
   * @param {number} factor
   */
  function zoom(factor) {
    const offset = camera.position.clone().sub(controls.target).multiplyScalar(factor);
    const distance = THREE.MathUtils.clamp(
      offset.length(),
      controls.minDistance,
      controls.maxDistance,
    );
    camera.position.copy(controls.target).add(offset.setLength(distance));
    controls.update();
  }

  /**
   * Where a 3D point appears on the stage.
   * @param {{x: number, y: number, z: number}} p
   * @returns {{x: number, y: number}} px from the stage's top-left corner
   */
  function project(p) {
    const v = vec(p).project(camera);
    const r = canvas.getBoundingClientRect();
    return { x: ((v.x + 1) / 2) * r.width, y: ((1 - v.y) / 2) * r.height };
  }

  /**
   * Screen pixels per stitch unit at a point (for dragging sizes on screen).
   * @param {{x: number, y: number, z: number}} p
   * @returns {number}
   */
  function pixelsPerUnit(p) {
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
    const a = project(p);
    const b = project(vec(p).add(right));
    return Math.hypot(b.x - a.x, b.y - a.y);
  }

  // ---------- side view: a second camera drawn into a corner of the canvas ----------
  const sideCamera = new THREE.PerspectiveCamera(FOV, 1, NEAR, FAR);
  const sideBackground = new THREE.Color(css('--panel'));
  /** @type {HTMLElement|null} the element whose place on the canvas shows the side view */
  let inset = null;
  let sideTurn = SIDE_TURN;

  /** Where the side camera stands: level with the target, turned round from the big camera. */
  function sideOffset() {
    const offset = camera.position.clone().sub(controls.target);
    const level = new THREE.Vector3(offset.x, 0, offset.z);
    if (level.lengthSq() < 1e-6) level.set(0, 0, 1); // seen from straight above: the front
    return level.setLength(offset.length()).applyAxisAngle(UP, sideTurn);
  }

  function drawInset() {
    const c = canvas.getBoundingClientRect();
    const r = inset.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const [x, y, w, h] = [r.left - c.left, c.bottom - r.bottom, r.width, r.height];
    sideCamera.position.copy(controls.target).add(sideOffset());
    sideCamera.lookAt(controls.target);
    if (sideCamera.aspect !== w / h) {
      sideCamera.aspect = w / h;
      sideCamera.updateProjectionMatrix();
    }
    for (const g of ghostGroup.children)
      if (g.userData.billboard) g.quaternion.copy(sideCamera.quaternion);
    const background = scene.background;
    scene.background = sideBackground;
    renderer.setScissorTest(true);
    renderer.setScissor(x, y, w, h);
    renderer.setViewport(x, y, w, h);
    renderer.render(scene, sideCamera);
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, c.width, c.height);
    scene.background = background;
  }

  /** The big view turns to where the side view looks from; the side view shows where it was. */
  function swapInset() {
    camera.position.copy(controls.target).add(sideOffset());
    sideTurn = -sideTurn;
    controls.update();
  }

  /** @type {Array<() => void>} */
  const frameListeners = [];
  /** @type {{resolve: (url: string) => void, view?: keyof typeof VIEW_DIRECTIONS}[]} pictures
   * waiting to be drawn, one per frame */
  const snapshots = [];

  new ResizeObserver(() => {
    const r = stage.getBoundingClientRect();
    renderer.setSize(r.width, r.height);
    camera.aspect = r.width / Math.max(1, r.height);
    camera.updateProjectionMatrix();
  }).observe(stage);

  /** Drawing stopped (hold): the toy is under the loading card. */
  let held = false;
  function drawFrame() {
    controls.update();
    const shot = snapshots.shift();
    // A picture from a fixed view: the camera looks from there for this one frame.
    const kept = shot?.view ? camera.position.clone() : null;
    if (shot?.view) {
      const dir = new THREE.Vector3(...VIEW_DIRECTIONS[shot.view]).normalize();
      const distance = camera.position.distanceTo(controls.target);
      camera.position.copy(controls.target).addScaledVector(dir, distance);
      camera.lookAt(controls.target);
    }
    for (const c of ghostGroup.children)
      if (c.userData.billboard) c.quaternion.copy(camera.quaternion);
    renderer.render(scene, camera);
    // Not in pictures of the toy (PDF).
    if (inset && !inset.hidden && !shot) drawInset();
    for (const listener of frameListeners) listener();
    // Read the picture right after drawing, while the canvas still holds it.
    if (shot) shot.resolve(canvas.toDataURL('image/jpeg', SNAPSHOT_QUALITY));
    if (kept) {
      camera.position.copy(kept);
      camera.lookAt(controls.target);
    }
  }
  renderer.setAnimationLoop(drawFrame);

  return {
    canvas,
    controls,
    render,
    showMaking,
    showDesign,
    pickShape,
    pickStitch,
    beginDrag,
    dragPoint,
    fit,
    setView,
    zoom,
    project,
    pixelsPerUnit,
    /**
     * @param {keyof typeof VIEW_DIRECTIONS} [view] seen from the front, side, back or top (same
     *   distance); left out: as on screen
     * @returns {Promise<string>} the toy as drawn in a coming frame, a JPEG data URL
     */
    snapshot: (view) =>
      new Promise((resolve) => {
        snapshots.push({ resolve, view });
        if (held) requestAnimationFrame(drawFrame);
      }),
    /**
     * Stop drawing the toy, or go on: while a design is made under the loading card,
     * the computer's time goes to the pattern.
     * @param {boolean} on
     */
    hold(on) {
      held = on;
      renderer.setAnimationLoop(on ? null : drawFrame);
    },
    /** @param {() => void} listener called after every drawn frame */
    onFrame: (listener) => frameListeners.push(listener),
    /** @returns {THREE.Vector3} the point the camera looks at */
    target: () => controls.target,
    /** @param {HTMLElement|null} el where the side view is drawn (while shown), or none */
    setInset: (el) => (inset = el),
    swapInset,
  };
}
