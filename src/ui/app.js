/**
 * The editor controller: owns the project and the UI state, regenerates the pattern on every
 * change and redraws the workspace. All project changes go through core/project-ops.
 * @module ui/app
 */
import { yarnLetter } from '../core/colors.js';
import { stitchPoints } from '../core/geometry.js';
import { createHistory } from '../core/history.js';
import { createId } from '../core/ids.js';
import { partnerOf } from '../core/pairs.js';
import { ADD_KINDS, addShape, setShapeKind } from '../core/add-shape.js';
import { setOutline } from '../core/outline-ops.js';
import { addMeshCache } from '../core/mesh/mesh-rounds.js';
import { generate, patternText } from '../core/pattern.js';
import { changePatternText } from '../core/pattern-texts.js';
import {
  LIMIT_RANGES,
  toPatternInput,
  withAssets,
  withoutAssets,
  YARN_MAX,
} from '../core/project.js';
import { STITCH_MAX, STITCH_MIN } from '../core/stitch-limits.js';
import { boundingRadius, widestRadius } from '../core/shape-geometry.js';
import {
  copyItem,
  deleteItem,
  groupShapes,
  itemIds,
  setCorners,
  setStuffing,
  setSewing,
  shiftItem,
  shiftShapes,
  turnItem,
  turnShapes,
} from '../core/group-ops.js';
import {
  addYarn,
  clearColorEdits,
  clearEdits,
  deleteShape,
  separateShape,
  setStartFrom,
  setEnd,
  deleteYarn,
  duplicateShape,
  fillShape,
  isOnAxis,
  moveEntry,
  moveToGroupFront,
  patchShape,
  patchYarn,
  roundPosition,
  setStitchTypes,
  setTitle,
  setYarns,
  touch,
} from '../core/project-ops.js';
import { isEditable } from '../core/stitches.js';
import { DEFAULT_STARTER, starterProject } from '../core/starters.js';
import { inLanguage } from './example-names.js';
import { createLoading } from './loading.js';
import { createPatternMaker } from './pattern-maker.js';
import { startPatternWorker } from './pattern-worker-start.js';
import { DOWNLOAD_BUILD } from './download-build.js';
import { mirrorStitchTargets } from '../core/symmetry.js';
import { brushTargets, refKey } from './brush.js';
import { summarizeChange } from './change-summary.js';
import {
  maybeShowFirstStart,
  showAskName,
  showConfirm,
  showHelpSearch,
  showHomeScreenHelp,
  showNewDesign,
  showStitchLimits,
} from './dialogs.js';
import { byId, escapeHtml as esc } from './dom.js';
import { createInstall } from './install.js';
import { createMenubar } from './menubar.js';
import { createOptionsBar } from './options-bar.js';
import { escapeOverlay } from './overlay.js';
import { createDock } from './dock.js';
import { createTray, TRAY_KINDS } from './tray.js';
import {
  loadMyShapes,
  mergeMyShapes,
  MY_SHAPES_MAX,
  myShapesFile,
  myShapesFileName,
  readMyShapesFile,
  storeMyShapes,
} from './my-shapes-store.js';
import { insertSaved, savedItem } from '../core/my-shapes.js';
import { createCardShell } from './card-shell.js';
import { createDesignCard } from './design-card.js';
import { createOutlineEditor } from './outline-editor.js';
import { createPartCard } from './part-card.js';
import { createGroupCard } from './group-card.js';
import { createSeveralCard } from './several-card.js';
import { createEndHandles } from './end-handles.js';
import { createQuickBar } from './quick-bar.js';
import { createPartsPanel } from './parts-panel.js';
import { createMakingPlayer } from './making-player.js';
import { markLine, renderPatternView, scrollToHighlight } from './pattern-view.js';
import { closePopup, isPopupOpen, openPopup, togglePopup } from './popup.js';
import { pickQuality } from './quality.js';
import { createScene } from './scene/scene.js';
import { createSelectionBox } from './selection-box.js';
import { createSideView } from './side-view.js';
import { createPdfDesigner } from './pdf-designer.js';
import { SHAPE_ICONS } from './shape-icons.js';
import { shareProject } from './share.js';
import { attachStageInput } from './stage-input.js';
import { createStatusbar } from './statusbar.js';
import {
  askToKeepStorage,
  downloadFile,
  loadAutosave,
  pickProjectFile,
  readProjectFile,
  saveAutosave,
} from './storage.js';
import { createStartDots } from './start-dots.js';
import { LANG, STRINGS, listOr } from './strings.js';
import { stripMarks } from '../core/text-marks.js';
import { LANGUAGES, languageOf, storeLanguage } from './i18n/languages.js';
import { createToast } from './toast.js';
import { STITCH_TOOLS, TOOLS, createToolbar } from './toolbar.js';
import { chooseYarnColor } from './yarn-colors.js';

/** A dragged part snaps onto the middle within this distance (stitch units). */
const AXIS_DRAG_SNAP = 1.2;
/** Panels in the order they are shown. */
/** Pop-up item that adds a yarn (the last one of every yarn pop-up). */
const ADD_YARN = '+yarn';

const now = () => new Date().toISOString();

/** Start the editor on the frame of index.html. */
export function createApp() {
  const autosaved = loadAutosave(now());
  let project =
    autosaved ||
    inLanguage(starterProject(DEFAULT_STARTER, { newId: createId, now: now() }), DEFAULT_STARTER);
  const history = createHistory();
  const install = createInstall();
  const ui = {
    /** The part whose outline is being shaped in the outline editor, or null. */
    outlineId: /** @type {string|null} */ (null),
    /** @type {string[]} parts chosen together with Ctrl (2 or more), else none */
    several: [],
    tool: /** @type {import('./toolbar.js').ToolId} */ ('move'),
    brush: 'bobble',
    size: /** @type {import('./brush.js').BrushSize} */ ('stitch'),
    /** Yarn of the Yarn brush and Fill (kept valid in update()). */
    yarn: '',
    yarnSize: /** @type {import('./brush.js').BrushSize} */ ('round'),
    /** Fill: stripes every n rounds (0 = none) in `stripeYarn`. */
    stripes: 0,
    stripeYarn: '',
    erase: /** @type {'stitches'|'yarn'|'both'} */ ('stitches'),
    symmetry: true,
    style: /** @type {'plush'|'yarn'|'structure'} */ ('structure'),
    selectedId: /** @type {string|null} */ (null),
    /** The design is chosen; a chosen part or group clears it. */
    other: /** @type {null|'design'} */ (null),
    /** A shape of the chosen group, or null; a chosen part clears it. */
    group: /** @type {string|null} */ (null),
    /** A shape of the part or group that Group is putting parts into, or null. */
    grouping: /** @type {string|null} */ (null),
    /** A row held in Parts: a shape of the part or group (`whole`: the group), its name and where
     * it can go. */
    rowDrag:
      /** @type {(import('./parts-panel.js').DragOptions & {id: string, whole: boolean, name: string})|null} */ (
        null
      ),
    /** A part is being dragged or resized (the quick bar hides). */
    dragging: false,
    selStitch: /** @type {{partId: string, round: number, index: number}|null} */ (null),
    highlight: /** @type {{partId: string, from: number, to: number}|null} */ (null),
    /** Shapes hidden on the toy (not saved, not an undo step). */
    hidden: /** @type {Set<string>} */ (new Set()),
    snapping: false,
    /** Lines and see-through sheets in all three directions (kept for the session). */
    grid: false,
    /** "+ Add" makes mirrored pairs (kept for the session). */
    addPair: false,
    /** See it made is playing over the toy. */
    making: false,
  };
  const quality = pickQuality();
  /** @type {import('../core/pattern.js').Result} */
  let result = null;
  /** @type {Map<string, import('../core/geometry.js').StitchPoint[]>} */
  let points = new Map();
  /** Result at the start of the current shape gesture, for the change message. */
  let gestureStart = null;

  // ---------- views ----------
  const overlay = byId('overlay');
  const toast = createToast(byId('toast'));
  const scene = createScene(byId('stage'));
  const maker = createPatternMaker({
    createWorker: startPatternWorker,
    generateHere: ({ balls, options, edits, colors, texts }) =>
      generate(balls, options, edits, colors, texts),
  });
  const loading = createLoading(byId('busy'), {
    menubar: byId('menubar'),
    onCancel: () => {
      maker.cancel();
      scene.hold(false);
    },
  });
  const menubar = createMenubar(byId('menubar'), {
    onHome: () => newDesign(true),
    onRename: rename,
    onUndo: () => undo(),
    onRedo: () => redo(),
    onChecks: () => dock.show('parts', true),
    onPattern: () => showPattern(!dock.shown('pattern')),
    onMaking: () => (ui.making ? player.close() : startMaking()),
    onMore: (button) => togglePopup(button, () => openMoreMenu(button)),
  });
  const toolbar = createToolbar(byId('toolbar'), setTool);
  const optionsBar = createOptionsBar(byId('options'), {
    onBrush(type) {
      ui.brush = type;
      refresh();
    },
    onSize(size) {
      ui.size = /** @type {import('./brush.js').BrushSize} */ (size);
      refresh();
    },
    onYarn(id) {
      ui.yarn = id;
      refresh();
    },
    onYarnSize(size) {
      ui.yarnSize = /** @type {import('./brush.js').BrushSize} */ (size);
      refresh();
    },
    onStripes(every) {
      ui.stripes = every;
      refresh();
    },
    onStripeYarn(id) {
      ui.stripeYarn = id;
      refresh();
    },
    onAddYarn(anchor, key) {
      addYarnAnd(anchor, (id) => {
        if (key === 'yarn') ui.yarn = id;
        else ui.stripeYarn = id;
      });
    },
    onErase(what) {
      ui.erase = /** @type {'stitches'|'yarn'|'both'} */ (what);
      refresh();
    },
    onSymmetry() {
      ui.symmetry = !ui.symmetry;
      refresh();
    },
    onGrid(on) {
      ui.grid = on;
      refresh();
    },
    onLook(look) {
      ui.style = /** @type {'plush'|'yarn'|'structure'} */ (look);
      refresh();
    },
    onPattern: () => showPattern(!dock.shown('pattern')),
    onMaking: () => (ui.making ? player.close() : startMaking()),
    onView: (name) => scene.setView(name),
  });
  const statusbar = createStatusbar(byId('status'), {
    onView: (name) => scene.setView(name),
    onZoom: (factor) => scene.zoom(factor),
    onFit: () => scene.fit(visibleShapes()),
  });
  // An empty toy says what to do and offers the button right there.
  const emptyToy = byId('empty-toy');
  emptyToy.innerHTML = `<p>${esc(STRINGS.emptyToy.text)}</p>
    <button type="button" class="primary">${esc(STRINGS.emptyToy.add)}</button>`;
  const emptyAdd = emptyToy.querySelector('button');
  emptyAdd.addEventListener('click', () => togglePopup(emptyAdd, () => openAddPart(emptyAdd)));

  const selection = createSelectionBox(byId('selection'), scene, {
    onSizeStart() {
      ui.dragging = true;
      beginGesture();
    },
    onSize(half) {
      // The box holds the whole part: its size grows as much as the box.
      const shape = project.shapes.find((s) => s.id === ui.selectedId);
      const r = (shape.r * half) / boundingRadius(shape);
      project = patchShape(project, ui.selectedId, { r: roundPosition(r) }, sym());
      update();
    },
    onSizeEnd() {
      ui.dragging = false;
      update();
      endGesture();
    },
  });
  const startDots = createStartDots(byId('start-dots'), scene, { onPick: startAt });
  const sideView = createSideView(/** @type {HTMLButtonElement} */ (byId('side-view')), scene);
  const endHandles = createEndHandles(byId('ends'), scene, {
    onStart() {
      ui.dragging = true;
      beginGesture();
    },
    onMove(which, at) {
      ui.snapping = Math.hypot(at.x, at.z) < AXIS_DRAG_SNAP;
      const snapped = ui.snapping ? { ...at, x: 0, z: 0 } : at;
      project = setEnd(project, ui.selectedId, which, { at: snapped }, sym());
      update();
    },
    onThick(which, r) {
      project = setEnd(project, ui.selectedId, which, { r }, sym());
      update();
    },
    onEnd() {
      ui.dragging = false;
      ui.snapping = false;
      update();
      endGesture();
    },
  });
  const quickBar = createQuickBar(
    byId('quick-bar'),
    scene,
    {
      onYarnMenu(button) {
        const group = chosenGroup();
        if (group) {
          return togglePopup(button, () =>
            openYarnPopup(button, null, (yarn) => fillPiece(group.id, yarn)),
          );
        }
        const id = ui.selectedId;
        togglePopup(button, () =>
          openYarnPopup(button, yarnOfShape(shapeById(id)).id, (yarn) =>
            fill(id, { yarn, stripes: shapeById(id).stripes || null }),
          ),
        );
      },
      onTurn: () => (ui.group ? groupCard : card).showTurn(),
      onGroup: startGrouping,
      onMirror: () => copyChosen(true),
      onCopy: () => copyChosen(false),
      onDelete: removeChosen,
      onDone: stopGrouping,
      onSave: () => saveForLater(),
      onDetails: () => dock.show('card', true),
    },
    byId('part-card'),
  );
  // The panels: movable on wide screens, sheets from the menu below on phones.
  const d = STRINGS.dock;
  const dock = createDock({
    work: byId('work'),
    docks: { left: byId('dock-left'), right: byId('dock-right'), bottom: byId('dock-bottom') },
    layer: byId('float-layer'),
    menu: byId('mobile-menu'),
    panels: [
      { id: 'tools', title: d.tools, icon: '✥' },
      { id: 'parts', title: d.parts, icon: '☰' },
      { id: 'card', title: d.card, icon: 'ⓘ' },
      { id: 'shapes', title: d.shapes, icon: '＋' },
      { id: 'pattern', title: d.pattern, icon: '📖' },
    ],
    onChange: () => optionsBar.setPattern(dock.shown('pattern')),
  });
  dock.body('tools').append(byId('toolbar'), byId('options'));
  dock.body('card').append(byId('part-card'));
  const nothingChosen = Object.assign(document.createElement('p'), {
    className: 'dock-empty',
    textContent: d.nothingChosen,
  });
  dock.body('card').append(nothingChosen);
  // The Look select (and the views) sit on the toy, always in reach.
  byId('stage-look').append(optionsBar.lookEl);
  const saveButton = Object.assign(document.createElement('button'), {
    type: 'button',
    className: 'dpanel-save',
    textContent: STRINGS.tray.save,
    onclick: () => saveForLater(),
  });
  dock.extra('card').append(saveButton);
  /** My shapes on this device. */
  let myShapes = loadMyShapes(now());
  const tray = createTray(dock.body('shapes'), {
    onAdd: (kind) => addPart(kind),
    onPair() {
      ui.addPair = !ui.addPair;
      refresh();
    },
    onAddSaved: addSaved,
    onRemoveSaved: removeSaved,
    onToFile: saveMyShapesFile,
    onFromFile: addMyShapesFile,
  });
  /** The design couldn't be kept in the browser and the maker was told. */
  let toldNotKept = false;
  const partsPanel = createPartsPanel(dock.body('parts'), {
    onChoose(id, add) {
      if (ui.grouping) return groupTap(id);
      if (add) return toggleSeveral(id);
      const next = id === ui.selectedId ? null : id;
      // Phones: the list makes way for the part's card.
      if (next) dock.closeSheet();
      choose(next);
    },
    onEye(ids) {
      const hide = !ids.some((id) => ui.hidden.has(id));
      for (const id of ids) {
        if (hide) ui.hidden.add(id);
        else ui.hidden.delete(id);
      }
      ui.selStitch = null;
      refresh();
    },
    onDesign: () => chooseOther(ui.other === 'design' ? null : 'design'),
    onDragRow(held) {
      if (ui.grouping) return null;
      const group = 'piece' in held ? result.parts.find((p) => p.id === held.piece) : null;
      const id = group ? leadOf(group) : 'id' in held ? held.id : null;
      if (!id) return null;
      const own = itemIds(project, id);
      // A part of a group can join another group or leave its own; parts keep their order in it.
      const inGroup = !group && own.length > 1;
      const lit = new Set(project.shapes.filter((s) => !own.includes(s.id)).map((s) => s.id));
      const slots = !inGroup && result.parts.length > 1;
      if (!lit.size && !inGroup && !slots) return null;
      const name = group ? group.name : shapeById(id).name;
      ui.rowDrag = { id, whole: !inGroup, name, lit, out: inGroup, slots };
      refresh();
      return ui.rowDrag;
    },
    onDropRow(held, target) {
      const drag = ui.rowDrag;
      ui.rowDrag = null;
      let done = false;
      if (target && ('before' in target || 'end' in target)) done = placeItem(drag.id, target);
      else if (target && 'out' in target) done = takeOut(drag.id);
      else if (target) done = groupWith(target.id, drag.id, drag.whole);
      if (!done) refresh();
    },
    onPiece(partId) {
      const part = result.parts.find((p) => p.id === partId);
      if (!part) return;
      if (ui.grouping) return groupTap(leadOf(part));
      const again = chosenGroup() === part;
      if (!again) dock.closeSheet();
      chooseGroup(again ? null : leadOf(part));
    },
    onAdd: (button) => togglePopup(button, () => openAddPart(button)),
  });
  const cardShell = createCardShell(byId('part-card'), {
    onTitle(text) {
      if (ui.other === 'design') return rename(text);
      if (!ui.selectedId) return;
      commit();
      project = patchShape(project, ui.selectedId, { name: text }, sym());
      update();
    },
    onClose: () => choose(null),
  });
  const designCard = createDesignCard(cardShell.section('design'), {
    onChoose(id) {
      ui.yarn = id;
      if (ui.tool !== 'yarnBrush' && ui.tool !== 'fill') ui.tool = 'yarnBrush';
      refresh();
    },
    onAdd(color, name) {
      const next = addYarn(project, { id: createId(), name, color });
      if (!next) return toast.show(STRINGS.yarns.full);
      commit();
      project = next;
      ui.yarn = project.yarns[project.yarns.length - 1].id;
      update();
    },
    onRename(id, name) {
      commit();
      project = patchYarn(project, id, { name });
      update();
    },
    onRecolor(id, color) {
      commit();
      project = patchYarn(project, id, { color });
      update();
    },
    onDelete(id) {
      const yarn = yarnById(id);
      const next = deleteYarn(project, id);
      if (!next) return;
      commit();
      project = next;
      update();
      toast.show(STRINGS.toast.deletedYarn({ name: yarn.name }), { undo });
    },
    onCopy: copyPattern,
    onHighlight: toggleHighlight,
    onText: changeText,
  });
  const turnHandlers = {
    onTurnStart() {
      ui.dragging = true;
      beginGesture();
    },
    onTurnEnd() {
      ui.dragging = false;
      update();
      endGesture();
    },
  };
  createSeveralCard(cardShell.section('several'), {
    onNudge(delta) {
      commit();
      project = shiftShapes(project, ui.several, delta, sym());
      update();
    },
    onTurnStart: turnHandlers.onTurnStart,
    onTurn(axis, degrees) {
      project = turnShapes(project, ui.several, axis, degrees, sym());
      update();
    },
    onTurnEnd: turnHandlers.onTurnEnd,
  });
  const groupCard = createGroupCard(cardShell.section('group'), {
    onYarnMenu(partId, button) {
      togglePopup(button, () => openYarnPopup(button, null, (yarn) => fillPiece(partId, yarn)));
    },
    onStart: startAt,
    onMove: moveInPattern,
    onHighlight: toggleHighlight,
    onText: changeText,
    onSewn: setSewn,
    onBeginEdit: commit,
    onStuffing: stuffing,
    onCorners(leadId, corners) {
      beginGesture();
      project = setCorners(project, leadId, corners);
      update();
      endGesture();
    },
    ...turnHandlers,
    onTurn: (id, axis, degrees) => turn(id, axis, degrees, true),
  });
  // The outline editor: the chosen part's outline, changed point by point.
  const outlineEditor = createOutlineEditor(
    /** @type {HTMLElement} */ (document.getElementById('outline-editor')),
    {
      shape: () => (ui.outlineId ? shapeById(ui.outlineId) : null),
      options: () => toPatternInput(project).options,
      onBegin: commit,
      onChange(change) {
        project = setOutline(project, ui.outlineId, change, sym());
        update();
      },
      onClose() {
        ui.outlineId = null;
        outlineEditor.close();
      },
    },
  );
  const card = createPartCard(cardShell.section('part'), {
    onBeginEdit: commit,
    onPatch(id, patch) {
      project = patchShape(project, id, patch, sym());
      update();
    },
    onKind(id, kind) {
      commit();
      project = setShapeKind(project, id, kind, sym());
      update();
    },
    onEditOutline(id) {
      if (!shapeById(id)?.outline) {
        commit();
        project = setOutline(project, id, {}, sym());
        update();
      }
      ui.outlineId = id;
      outlineEditor.open();
    },
    onOutline(id, change) {
      commit();
      project = setOutline(project, id, change, sym());
      update();
    },
    onOutlineLive(id, change) {
      project = setOutline(project, id, change, sym());
      update();
    },
    onSewn: setSewn,
    onStuffing: stuffing,
    onChooseGroup: chooseGroup,
    onTakeOut: takeOut,
    onToFront: toGroupFront,
    ...turnHandlers,
    onTurn: (id, axis, degrees) => turn(id, axis, degrees, false),
    onStart: startAt,
    onMove: moveInPattern,
    onClearEdits(id) {
      commit();
      project = clearEdits(project, id);
      update();
    },
    onYarnMenu(id, button) {
      togglePopup(button, () =>
        openYarnPopup(button, yarnOfShape(shapeById(id)).id, (yarn) =>
          fill(id, { yarn, stripes: shapeById(id).stripes || null }),
        ),
      );
    },
    onClearColors(id) {
      commit();
      project = clearColorEdits(project, id);
      update();
    },
    onHighlight: toggleHighlight,
    onText: changeText,
  });
  const patternEl = dock.body('pattern');
  const copyButton = Object.assign(document.createElement('button'), {
    type: 'button',
    textContent: STRINGS.pattern.copy,
    onclick: copyPattern,
  });
  const makingButton = Object.assign(document.createElement('button'), {
    type: 'button',
    textContent: STRINGS.making.open,
    onclick: () => (ui.making ? player.close() : startMaking()),
  });
  dock.extra('pattern').append(makingButton, copyButton);
  const pdfDesigner = createPdfDesigner(byId('pdf-designer'), {
    overlay,
    newId: createId,
    /** A picture of the toy, for one frame in another look if asked. */
    async snapshot(view, look) {
      const kept = ui.style;
      if (look) ui.style = look;
      if (look && look !== kept) refresh();
      const shot = await scene.snapshot(view);
      ui.style = kept;
      if (look && look !== kept) refresh();
      return shot;
    },
    onPdf: setPdf,
    onUndo: () => undo(),
    onRedo: () => redo(),
  });

  const player = createMakingPlayer(byId('making'), {
    scene,
    onClose: endMaking,
    onLine: (partId, line) => markLine(patternEl, partId, line),
  });

  // ---------- state ----------
  const shapeById = (id) => project.shapes.find((s) => s.id === id) || null;
  const selected = () => shapeById(ui.selectedId);
  const sym = () => ({ symmetry: ui.symmetry });
  const isStitchTool = () => STITCH_TOOLS.includes(ui.tool);
  /** Stitches show their stitch type (not their yarn) while stitches are being changed. */
  const showsTypes = () => ui.tool === 'brush' || (ui.tool === 'eraser' && ui.erase !== 'yarn');
  const yarnById = (id) => project.yarns.find((y) => y.id === id) || null;
  const yarnOfShape = (shape) => yarnById(shape.yarn) || project.yarns[0];
  const yarnLabel = (yarn) => `${yarnLetter(project.yarns.indexOf(yarn))} ${yarn.name}`;
  /** The yarns as pop-up items, and + Add yarn. */
  const yarnItems = (checkedId) => [
    ...project.yarns.map((y) => ({
      id: y.id,
      label: yarnLabel(y),
      dot: y.color,
      checked: y.id === checkedId,
    })),
    { id: ADD_YARN, label: STRINGS.yarns.addItem, disabled: project.yarns.length >= YARN_MAX },
  ];
  const visibleShapes = () => {
    const shown = project.shapes.filter((s) => !ui.hidden.has(s.id));
    return shown.length ? shown : project.shapes;
  };

  function currentStitch() {
    const s = ui.selStitch;
    const pts = s && points.get(s.partId);
    return (pts && pts.find((p) => p.round === s.round && p.index === s.index)) || null;
  }

  /**
   * Every picture of the PDF pages seen in this session: undo steps leave pictures out (they
   * never change and can be big) and take them from here.
   * @type {Map<string, string>}
   */
  const assetPool = new Map();
  /** The project as an undo step. */
  const snap = () => JSON.stringify(withoutAssets(project));
  /** Snapshot for the next undo step when the design already changed (see openYarnPopup). */
  let held = /** @type {string|null} */ (null);
  /** Start of one undo step: remember the project as it is now. */
  function commit() {
    history.record(held ?? snap());
    held = null;
  }

  function restore(snapshot) {
    if (snapshot === null) return;
    project = withAssets(JSON.parse(snapshot), assetPool);
    if (!selected()) ui.selectedId = null;
    // Choosing anything else ends it; undo may have taken parts away.
    const left = ui.selectedId || ui.group || ui.other ? [] : ui.several.filter(shapeById);
    ui.several = left.length > 1 ? left : [];
    if (!shapeById(ui.group)) ui.group = null;
    ui.selStitch = null;
    ui.grouping = null;
    update();
  }

  const undo = () => restore(history.undo(snap()));
  const redo = () => restore(history.redo(snap()));

  /**
   * The PDF pages changed (one undo step); `added`: new pictures they use.
   * @param {import('../core/pdf-doc.js').PdfDoc|null} doc
   * @param {Record<string, string>} [added]
   */
  function setPdf(doc, added = {}) {
    commit();
    for (const [id, url] of Object.entries(added)) assetPool.set(id, url);
    const { pdf: _old, ...rest } = project;
    project = withAssets(doc ? { ...rest, pdf: doc } : rest, assetPool);
    update();
  }

  /** Regenerate the pattern from the project, save it, then redraw everything. */
  function update() {
    const { balls, options, edits, colors, texts } = toPatternInput(project);
    // While dragging, a rough pattern keeps the toy following the finger; the drag's end updates again.
    updateWith(generate(balls, { ...options, rough: ui.dragging }, edits, colors, texts));
  }

  /**
   * Make a whole design (an example, an opened copy) away from the page, with the loading card
   * over the app meanwhile; the design on screen stays until it is ready. A newer
   * call or the card's Cancel drops this one.
   * @param {import('../core/project.js').Project} next
   * @param {(made: import('../core/pattern.js').Result) => void} done with `next`'s pattern
   */
  function loadDesign(next, done) {
    const { options, ...input } = toPatternInput(next);
    loading.show(next.meta.title);
    // The toy under the card stays as it is: drawing it would take time from the pattern.
    scene.hold(true);
    const end = () => {
      loading.hide();
      scene.hold(false);
    };
    maker.make({ ...input, options: { ...options, rough: false } }).then(
      (made) => {
        if (!made) return;
        addMeshCache(made.cache);
        end();
        done(made.result);
      },
      (err) => {
        end();
        console.error(err);
      },
    );
  }

  /**
   * update() with the pattern of the project already made (loadDesign).
   * @param {import('../core/pattern.js').Result} made
   */
  function updateWith(made) {
    result = made;
    if (!yarnById(ui.yarn)) ui.yarn = project.yarns[0].id;
    if (!yarnById(ui.stripeYarn)) ui.stripeYarn = (project.yarns[1] || project.yarns[0]).id;
    points = new Map(result.parts.map((p) => [p.id, stitchPoints(p)]));
    if (ui.selStitch && !currentStitch()) ui.selStitch = null;
    const h = ui.highlight;
    if (
      h &&
      !result.parts.some(
        (p) => p.id === h.partId && p.lines.some((l) => l.from === h.from && l.to === h.to),
      )
    ) {
      ui.highlight = null;
    }
    for (const id of ui.hidden) if (!shapeById(id)) ui.hidden.delete(id);
    for (const [id, url] of Object.entries(project.assets ?? {})) assetPool.set(id, url);
    project = touch(project, now());
    if (saveAutosave(project)) toldNotKept = false;
    else if (!toldNotKept) {
      toldNotKept = true;
      toast.show(STRINGS.toast.notKept, { long: true });
    }
    menubar.flashSaved();
    refresh();
  }

  /** Redraw without regenerating (choice, highlight, tool and view changes). */
  function refresh() {
    keepChoiceValid();
    const shape = selected();
    // The outline editor follows the chosen part; another part or none closes it.
    if (ui.outlineId && (shape?.id !== ui.outlineId || !shape.outline)) {
      ui.outlineId = null;
      outlineEditor.close();
    } else if (ui.outlineId) outlineEditor.draw();
    const yarnColors = new Map(project.yarns.map((y) => [y.id, y.color]));
    const visible = shape && !ui.hidden.has(shape.id) ? shape : null;
    const mode = ui.making
      ? 'making'
      : isStitchTool() && !ui.grouping && !ui.rowDrag
        ? 'stitches'
        : 'shapes';
    scene.render({
      result,
      points,
      shapes: project.shapes,
      mode,
      // While grouping: the group being made; a chosen group: its parts.
      lit: new Set(
        ui.rowDrag ? [] : [...itemIds(project, ui.grouping || ui.group || ''), ...ui.several],
      ),
      // See it made shows every part, in yarn.
      hiddenIds: ui.making ? new Set() : ui.hidden,
      style: ui.making ? 'yarn' : ui.style,
      colorMode: showsTypes() && !ui.making ? 'types' : 'yarn',
      yarnColors,
      quality,
      // Outlines belong to the Rounds look; Soft and Yarn show the toy as it will be.
      showShapes: !ui.making && ui.style === 'structure',
      selectedId: shape && shape.id,
      selStitch: ui.selStitch,
      highlight: ui.highlight,
      stuffMarks: ui.making ? null : stuffMarksOf(shape ? partOf(shape.id) : chosenGroup()),
      snapping: ui.snapping,
      guides: ui.grid ? 'grid' : 'line',
    });
    // The player needs the room of the side view.
    sideView.render(project.shapes.length > 0 && !ui.making);
    selection.render(visible);
    endHandles.render(ui.tool === 'move' && !ui.grouping ? visible : null);
    // A chosen group shows where it can start (a part on its own has its end dots there).
    startDots.render(shape || ui.grouping || ui.making || ui.rowDrag ? null : chosenGroup());
    const chosen = chosenShapes();
    quickBar.render({
      shapes: chosen.some((s) => ui.hidden.has(s.id)) ? [] : chosen,
      yarnColor: chosen.length ? yarnOfShape(chosen[0]).color : '',
      canMirror: canMirror(chosen),
      canTurn: chosen.length > 1 || chosen.some((s) => s.end),
      grouping: ui.grouping && STRINGS.grouping.hint({ name: itemName(ui.grouping) }),
      dragging: ui.dragging,
    });
    emptyToy.hidden = project.shapes.length > 0;
    menubar.render({
      title: project.meta.title,
      canUndo: history.canUndo(),
      canRedo: history.canRedo(),
      warnings: result.parts.reduce((n, p) => n + (p.warnings?.length || 0), 0),
      pattern: dock.shown('pattern'),
      making: ui.making,
    });
    tray.render({
      pair: ui.addPair,
      iosTip: install.isIos() && install.available(),
      saved: myShapes.map((s) => ({
        id: s.id,
        name: s.name,
        count: s.project.shapes.length,
        colors: s.project.yarns.map((y) => y.color),
      })),
    });

    toolbar.render(ui.tool);
    optionsBar.render({
      tool: ui.tool,
      brush: ui.brush,
      size: ui.size,
      yarns: project.yarns,
      yarn: ui.yarn,
      yarnSize: ui.yarnSize,
      stripes: ui.stripes,
      stripeYarn: ui.stripeYarn,
      erase: ui.erase,
      symmetry: ui.symmetry,
      look: ui.style,
      grid: ui.grid,
      making: ui.making,
    });
    statusbar.render(statusText());
    if (ui.selectedId) ui.other = null;
    partsPanel.render({
      title: project.meta.title,
      partCount: project.shapes.length,
      madeNames: new Set(project.shapes.filter((s) => s.madeName).map((s) => s.id)),
      design: ui.other === 'design',
      chosenGroup: chosenGroup()?.id || null,
      result,
      edits: project.edits,
      selectedId: ui.selectedId,
      several: ui.several,
      hidden: ui.hidden,
      colorOf: (id) => yarnOfShape(shapeById(id)).color,
      orderOf: (id) => project.shapes.findIndex((s) => s.id === id),
    });
    dock.setSub(
      'parts',
      `· ${project.meta.title} · ${STRINGS.parts.partCount({ n: project.shapes.length })}`,
    );
    renderCard(shape, yarnColors);
    nothingChosen.hidden = !byId('part-card').hidden;
    saveButton.hidden = !chosenShapes().length;
    renderPatternView(patternEl, result, {
      highlight: ui.highlight,
      yarnColors,
      onSelect: (partId, from, to) =>
        ui.making ? player.seekRound(partId, from) : toggleHighlight(partId, from, to),
      onText: changeText,
    });
    makingButton.setAttribute('aria-pressed', String(ui.making));
    if (ui.making) player.redraw();
    if (pdfDesigner.shown())
      pdfDesigner.render({
        project,
        result,
        canUndo: history.canUndo(),
        canRedo: history.canRedo(),
      });
  }

  /** See it made: put the tools away and play the making over the toy. */
  function startMaking() {
    if (!result.parts.length) return toast.show(STRINGS.making.empty);
    const h = ui.highlight;
    ui.selectedId = null;
    ui.other = null;
    ui.group = null;
    ui.grouping = null;
    ui.selStitch = null;
    ui.highlight = null;
    ui.making = true;
    dock.closeSheet();
    setResting(true);
    refresh();
    player.open({ parts: result.parts, points, start: h && { partId: h.partId, round: h.from } });
  }

  function endMaking() {
    ui.making = false;
    setResting(false);
    refresh();
  }

  /** While See it made plays, the tools and Parts can't be used. */
  function setResting(on) {
    for (const el of [
      byId('toolbar'),
      optionsBar.toolsEl,
      dock.section('parts'),
      dock.section('shapes'),
    ]) {
      el.inert = on;
      el.classList.toggle('resting', on);
    }
  }

  function statusText() {
    if (ui.making) return STRINGS.making.hint;
    if (ui.rowDrag) {
      const { name, lit, out, slots } = ui.rowDrag;
      const d = STRINGS.drag;
      const ways = [lit.size > 0 && d.group, slots && d.order, out && d.out].filter(Boolean);
      return d.hint({ name, ways: listOr(ways) });
    }
    if (ui.grouping) return STRINGS.grouping.hint({ name: itemName(ui.grouping) });
    const st = ui.tool === 'picker' && currentStitch();
    if (st) {
      const part = result.parts.find((p) => p.id === ui.selStitch.partId);
      return STRINGS.status.stitch({
        part: part.name,
        round: st.round,
        stitch: st.index + 1,
        count: points.get(part.id).filter((p) => p.round === st.round).length,
        label: `${STRINGS.stitchLabels[st.type] || st.type} · ${yarnLabel(yarnById(st.yarn) || project.yarns[0])}`,
      });
    }
    const shape = selected();
    if (ui.tool === 'move' && shape?.end && !ui.hidden.has(shape.id)) {
      return STRINGS.ends.hint({ kind: shape.kind });
    }
    const hint = STRINGS.tools[ui.tool].hint;
    if (typeof hint !== 'function') return hint;
    return ui.tool === 'brush'
      ? hint({ stitch: STRINGS.stitchLabels[ui.brush] })
      : hint({ yarn: yarnById(ui.yarn).name });
  }

  /** @returns {import('./part-card.js').PartCardModel} */
  function cardModel(shape, yarnColors) {
    const part = partOf(shape.id);
    const alone = !!part && part.balls.length === 1;
    return {
      shape,
      partner: partnerOf(project, shape.id),
      sewn: alone && part.host ? sewnOf(shape) : null,
      group: part && !alone ? { name: part.name, first: firstInGroup(part) === shape.id } : null,
      stuffing: alone ? stuffingOf(part) : null,
      canTurn: !!shape.end,
      widest: widestRadius(shape),
      options: toPatternInput(project).options,
      editCount: project.edits.filter((e) => e.shapeId === shape.id).length,
      yarn: {
        ...yarnOfShape(shape),
        letter: yarnLetter(project.yarns.indexOf(yarnOfShape(shape))),
      },
      paintedCount: project.colorEdits.filter((e) => e.shapeId === shape.id).length,
      warnings: part?.warnings || [],
      symmetry: ui.symmetry,
      pattern: { ...result, parts: part ? [part] : [] },
      ownPiece: alone && part.kind === 'piece' ? part : null,
      place: alone ? placeOf(part) : null,
      highlight: ui.highlight,
      yarnColors,
    };
  }

  /** The card of what is chosen: a part, a group or the design (or none). */
  function renderCard(shape, yarnColors) {
    const group = chosenGroup();
    if (ui.several.length) {
      const text = STRINGS.card.several({ n: ui.several.length });
      cardShell.show('several', 'several', { text, label: text, editable: false });
    } else if (shape) {
      cardShell.show('part', `part:${shape.id}`, {
        text: shape.name,
        label: STRINGS.card.name,
        editable: true,
        made: !!shape.madeName,
      });
      card.render(cardModel(shape, yarnColors));
    } else if (group) {
      cardShell.show('group', `group:${group.id}`, {
        text: group.name,
        label: group.name,
        editable: false,
      });
      const lead = shapeById(leadOf(group));
      const yarns = new Set(group.balls.map((b) => yarnOfShape(shapeById(b.id)).id));
      const yarn = yarns.size === 1 ? yarnById([...yarns][0]) : null;
      groupCard.render({
        part: group,
        leadId: lead.id,
        sewn: group.host ? sewnOf(lead) : null,
        stuffing: stuffingOf(group),
        corners: group.corners?.length ? lead.corners || 'rows' : null,
        yarn: yarn && { ...yarn, letter: yarnLetter(project.yarns.indexOf(yarn)) },
        pattern: { ...result, parts: [group] },
        place: placeOf(group),
        highlight: ui.highlight,
        yarnColors,
      });
    } else if (ui.other === 'design') {
      cardShell.show('design', 'design', {
        text: project.meta.title,
        label: STRINGS.design.name,
        editable: true,
      });
      designCard.render({
        pieces: result.parts.length,
        rounds: result.parts.reduce((n, p) => n + p.rounds.length, 0),
        stitches: result.parts.reduce((n, p) => n + p.totalStitches, 0),
        yarns: { yarns: project.yarns, chosen: ui.yarn },
        pattern: result,
        highlight: ui.highlight,
        yarnColors,
      });
    } else {
      ui.other = null;
      cardShell.hide();
    }
  }

  function setTool(tool) {
    ui.tool = tool;
    ui.grouping = null;
    if (tool !== 'picker') ui.selStitch = null;
    refresh();
  }

  /** Choose a part (or nothing); its card shows its settings. */
  function choose(id) {
    if (id && dock.wide() && !dock.shown('card')) dock.show('card', true);
    ui.selectedId = id;
    ui.group = null;
    ui.other = null;
    ui.grouping = null;
    ui.several = [];
    refresh();
  }

  /** Add a part to the parts chosen with Ctrl, or take it out. */
  function toggleSeveral(id) {
    const before = ui.several.length ? ui.several : chosenShapes().map((s) => s.id);
    const next = before.includes(id) ? before.filter((i) => i !== id) : [...before, id];
    if (next.length < 2) return choose(next[0] ?? null);
    choose(null);
    ui.several = next;
    refresh();
  }

  /** Choose the group a shape is in (or nothing): it is handled like one part. */
  function chooseGroup(id) {
    if (id && dock.wide() && !dock.shown('card')) dock.show('card', true);
    ui.selectedId = null;
    ui.group = id;
    ui.other = null;
    ui.grouping = null;
    refresh();
  }

  /** The chosen group in the pattern, or null. */
  function chosenGroup() {
    return (ui.group && partOf(ui.group)) || null;
  }

  /** The shapes of the chosen part or group. */
  function chosenShapes() {
    if (ui.group) return itemIds(project, ui.group).map(shapeById);
    return ui.selectedId ? [selected()] : [];
  }

  /** A mirror copy needs shapes off the middle that have no other side yet. */
  function canMirror(shapes) {
    return (
      shapes.length > 0 &&
      !shapes.some((s) => partnerOf(project, s.id)) &&
      !shapes.every((s) => isOnAxis(s))
    );
  }

  /** A chosen group that fell apart is the part that is left; a gone shape is chosen no more. */
  function keepChoiceValid() {
    if (ui.grouping && !shapeById(ui.grouping)) ui.grouping = null;
    if (!ui.group) return;
    const part = partOf(ui.group);
    if (part && part.balls.length > 1) return;
    ui.selectedId = part ? ui.group : null;
    ui.group = null;
  }

  /** The name of the part or group a shape is in ("Body + Head"). */
  function itemName(id) {
    return partOf(id)?.name || shapeById(id)?.name || '';
  }

  /** Group (quick bar): taps put parts in one piece with the chosen part or group. */
  function startGrouping() {
    ui.grouping = ui.group || ui.selectedId;
    refresh();
  }

  function stopGrouping() {
    ui.grouping = null;
    refresh();
  }

  /**
   * While grouping: a tap on a part (on the toy or in Parts) puts its part or group in, or takes
   * one of the group's parts out; a tap on empty space (null) stops. The group stays chosen.
   */
  function groupTap(id) {
    if (!id || !shapeById(id)) return stopGrouping();
    const own = itemIds(project, ui.grouping);
    if (!own.includes(id)) {
      if (!groupWith(ui.grouping, id, true)) return;
    } else {
      if (own.length < 2 || !takeOut(id)) return;
      if (id === ui.grouping) ui.grouping = own.find((o) => o !== id);
    }
    ui.selectedId = null;
    ui.group = ui.grouping;
    refresh();
  }

  /**
   * Crochet a part (`whole`: its whole group) in one piece with `targetId`'s part or group (one
   * undo step). A part taken from another group leaves that group.
   * @returns {boolean} the design changed
   */
  function groupWith(targetId, id, whole) {
    if (itemIds(project, targetId).includes(id)) return false;
    const [name, target] = [whole ? itemName(id) : shapeById(id).name, itemName(targetId)];
    const loose = whole ? project : separateShape(project, id);
    const next = loose && groupShapes(loose, targetId, id);
    if (!next) return false;
    commit();
    project = next;
    update();
    toast.show(STRINGS.grouping.added({ name, group: target }), { undo });
    return true;
  }

  /** The id of the first of a group's parts in the list. */
  const firstInGroup = (part) =>
    project.shapes.find((s) => part.balls.some((b) => b.id === s.id))?.id;

  /** Move a part to the front of its group (one undo step). */
  function toGroupFront(id) {
    const next = moveToGroupFront(project, id, result);
    if (!next) return;
    commit();
    project = next;
    update();
  }

  /**
   * Take a part out of its group: a part of its own, sewn on (one undo step).
   * @returns {boolean} the design changed
   */
  function takeOut(id) {
    const next = separateShape(project, id);
    if (!next) return false;
    commit();
    project = next;
    update();
    toast.show(STRINGS.grouping.out({ name: shapeById(id).name }), { undo });
    return true;
  }

  /** The maker's words in the pattern (one undo step). */
  function changeText(change) {
    commit();
    project = changePatternText(project, change);
    update();
  }

  /** Where a part or group is stuffed (its first part's marks; the undo step is begun first). */
  function stuffing(id, stuff) {
    project = setStuffing(project, id, stuff, sym());
    update();
  }

  /** How a part or group is sewn on (its first part's way; one undo step). */
  function setSewn(id, join) {
    beginGesture();
    project = setSewing(project, id, join, sym());
    update();
    endGesture();
  }

  /** Turn a part (`whole`: its whole group) by `degrees`; part of a Turn press or hold. */
  function turn(id, axis, degrees, whole) {
    project = turnItem(project, id, axis, degrees, { ...sym(), whole });
    update();
  }

  /** Choose the design (or nothing); its card opens. */
  function chooseOther(other) {
    ui.selectedId = null;
    ui.group = null;
    ui.other = other;
    refresh();
  }

  function rename(title) {
    commit();
    project = setTitle(project, title);
    update();
  }

  function toggleHighlight(partId, from, to) {
    const h = ui.highlight;
    ui.highlight = h && h.partId === partId && h.from === from ? null : { partId, from, to };
    refresh();
  }

  async function copyPattern() {
    const text = patternText(result);
    try {
      await navigator.clipboard.writeText(text);
      toast.show(STRINGS.toast.copied);
    } catch {
      window.prompt(STRINGS.pattern.copyPrompt, text);
    }
  }

  // ---------- part actions ----------
  function openAddPart(button) {
    const s = STRINGS.parts;
    const shapes = ADD_KINDS.map((kind) => ({
      id: kind,
      label: s.shapes[kind],
      icon: SHAPE_ICONS[kind],
    }));
    const pair = { id: 'pair', label: s.pair, icon: '⇆', pressed: ui.addPair, wide: true };
    openPopup(button, [...shapes, pair], addPart, { grid: true });
  }

  function addPart(kind) {
    if (kind === 'pair') {
      ui.addPair = !ui.addPair;
      return;
    }
    commit();
    const outline = !ADD_KINDS.includes(kind) && TRAY_KINDS.includes(kind);
    const added = addShape(project, {
      kind: outline ? 'ball' : kind,
      label: stripMarks(STRINGS.parts.shapes[kind]),
      pair: ui.addPair,
      chosenId: ui.selectedId,
      near: scene.target(),
      newId: createId,
      sides: nameWords(),
    });
    project = added.project;
    if (outline) {
      // Both parts of a new pair get the shape, mirrored, and keep their "right" / "left" names.
      const pair = added.shapeIds.length > 1;
      project = setShapeKind(project, added.shapeIds[0], kind, { symmetry: pair });
      if (!pair) {
        const name = stripMarks(STRINGS.parts.shapes[kind]);
        project = patchShape(project, added.shapeIds[0], { name, madeName: true });
      }
    }
    ui.selectedId = added.shapeIds[0];
    update();
    scene.fit(visibleShapes());
  }

  /** The words the program puts into part names, in the chosen language. */
  function nameWords() {
    const w = STRINGS.names;
    return {
      right: stripMarks(w.right),
      left: stripMarks(w.left),
      copy: stripMarks(w.copy),
      mirror: stripMarks(w.mirror),
    };
  }

  /** Copy (or mirror-copy) the chosen part or group; the copy is chosen (one undo step). */
  function copyChosen(mirror) {
    const id = ui.group || ui.selectedId;
    if (!id) return;
    const whole = !!ui.group || itemIds(project, id).length === 1;
    const one =
      !whole && duplicateShape(project, id, { newId: createId(), mirror, words: nameWords() });
    const copy = whole
      ? copyItem(project, id, { newId: createId, mirror, words: nameWords() })
      : one && { project: one.project, ids: [one.shapeId] };
    if (!copy) return;
    commit();
    project = copy.project;
    if (ui.group) ui.group = copy.ids[0];
    else ui.selectedId = copy.ids[0];
    update();
  }

  /** Delete the chosen part or group (and with both sides, its other side; one undo step). */
  function removeChosen() {
    const group = chosenGroup();
    if (!group) return remove(ui.selectedId);
    const partner = ui.symmetry ? partnerOf(project, leadOf(group)) : null;
    const other = partner && !itemIds(project, ui.group).includes(partner.id) && partOf(partner.id);
    commit();
    project = deleteItem(project, ui.group, sym());
    ui.group = null;
    update();
    toast.show(
      other
        ? STRINGS.toast.deletedPair({ name: group.name, other: other.name })
        : STRINGS.toast.deleted({ name: group.name }),
      { undo },
    );
  }

  function remove(id) {
    const shape = shapeById(id);
    if (!shape) return;
    const partner = ui.symmetry ? partnerOf(project, id) : null;
    commit();
    project = deleteShape(project, id, sym());
    ui.selectedId = null;
    update();
    toast.show(
      partner
        ? STRINGS.toast.deletedPair({ name: shape.name, other: partner.name })
        : STRINGS.toast.deleted({ name: shape.name }),
      { undo },
    );
  }

  /** Crochet a whole part (and with both sides, its partner) in one yarn, with optional stripes. */
  function fill(id, { yarn, stripes }) {
    const shape = shapeById(id);
    commit();
    project = fillShape(project, id, { yarn, stripes }, sym());
    ui.selectedId = id;
    update();
    toast.show(STRINGS.toast.filled({ part: shape.name, yarn: yarnById(yarn).name }), { undo });
  }

  /** Start a piece at one of its part ends. */
  function startAt(partId, key) {
    const piece = result.parts.find((p) => p.id === partId);
    const start = piece?.starts?.find((s) => s.key === key);
    if (!piece?.startId || !start || key === piece.startKey) return;
    commit();
    project = setStartFrom(project, piece.startId, start);
    update();
    toast.show(STRINGS.group.started({ name: piece.name, where: start.label }), { undo });
  }

  /** The part or group a shape is in. */
  function partOf(shapeId) {
    return result.parts.find((p) => p.balls.some((b) => b.id === shapeId)) || null;
  }

  /** The first part of a group (where its settings live). */
  function leadOf(part) {
    return part.startId || part.balls[0].id;
  }

  /** @returns {import('./stuffing-section.js').StuffingModel} where a piece is stuffed */
  function stuffingOf(piece) {
    return { stuff: piece.stuff ?? null, last: piece.rounds.at(-1).index, auto: !!piece.stuffAuto };
  }

  /** The rounds of a piece marked for stuffing, to show on the toy (none: null). */
  function stuffMarksOf(piece) {
    if (!piece?.stuff?.at.length) return null;
    const { last } = stuffingOf(piece);
    return { partId: piece.id, rounds: piece.stuff.at.map((n) => Math.min(n, last)) };
  }

  /** How a part or group is sewn on, by its first part. */
  function sewnOf(first) {
    return first.join === 'stuffed' ? 'stuffed' : 'open';
  }

  /**
   * Drop a held part or group on a "Move here" slot (one undo step).
   * @param {string} id a shape of the part or group
   * @param {{before: string}|{end: string}} target
   * @returns {boolean} false when it stays where it was
   */
  function placeItem(id, target) {
    const list = result.parts;
    const other = 'before' in target ? list.find((p) => p.id === target.before) : list.at(-1);
    return !!other && moveNextTo(partOf(id), other, !('before' in target));
  }

  /** Move a piece or part just before or after another one (one undo step); false: no change. */
  function moveNextTo(part, other, after) {
    const ids = (p) => p.balls.map((b) => b.id);
    const next = moveEntry(project, ids(part), ids(other), after);
    if (next === project) return false;
    commit();
    project = next;
    update();
    return true;
  }

  /** @returns {import('./group-card.js').Place|null} null when there is nothing to move past */
  function placeOf(part) {
    const list = result.parts;
    if (list.length < 2) return null;
    const i = list.indexOf(part);
    return { partId: part.id, first: i === 0, last: i === list.length - 1 };
  }

  /** One place earlier or later in the pattern and the list (one undo step). */
  function moveInPattern(partId, step) {
    const part = result.parts.find((p) => p.id === partId);
    const next = part && result.parts[result.parts.indexOf(part) + step];
    if (next) moveNextTo(part, next, step > 0);
  }

  function fillPiece(partId, yarn) {
    const piece = result.parts.find((p) => p.id === partId);
    if (!piece) return;
    commit();
    for (const b of piece.balls) project = fillShape(project, b.id, { yarn, stripes: null });
    update();
    toast.show(STRINGS.toast.filled({ part: piece.name, yarn: yarnById(yarn).name }), { undo });
  }

  /**
   * A pop-up of the yarns under `button`; picking one calls `use`, + Add yarn first adds one.
   * @param {HTMLElement} button
   * @param {string|null} checkedId
   * @param {(yarnId: string) => void} use
   */
  function openYarnPopup(button, checkedId, use) {
    openPopup(button, yarnItems(checkedId), (id) => {
      if (id !== ADD_YARN) return use(id);
      chooseYarnColor(button, (color, name) => {
        const next = addYarn(project, { id: createId(), name, color });
        if (!next) return toast.show(STRINGS.yarns.full);
        // `use` makes the undo step; it takes the design from before the yarn was added.
        held = snap();
        project = next;
        use(project.yarns[project.yarns.length - 1].id);
        held = null;
      });
    });
  }

  /**
   * Add a yarn from the colour grid under `anchor` and use it (one undo step).
   * @param {HTMLElement} anchor
   * @param {(yarnId: string) => void} use changes `ui` or `project` without its own undo step
   */
  function addYarnAnd(anchor, use) {
    togglePopup(anchor, () =>
      chooseYarnColor(anchor, (color, name) => {
        const next = addYarn(project, { id: createId(), name, color });
        if (!next) return toast.show(STRINGS.yarns.full);
        commit();
        project = next;
        use(project.yarns[project.yarns.length - 1].id);
        update();
      }),
    );
  }

  /** Start of a shape gesture: one undo step, and remember the pattern for the change message. */
  function beginGesture() {
    commit();
    gestureStart = result;
  }

  function endGesture() {
    const text = summarizeChange(gestureStart, result);
    gestureStart = null;
    if (text) toast.show(text);
  }

  function replaceProject(next, message) {
    loadDesign(next, (made) => showDesign(next, made, message));
  }

  /**
   * Put a design made by loadDesign on screen (one undo step back to the one before).
   * @param {import('../core/project.js').Project} next
   * @param {import('../core/pattern.js').Result} made its pattern
   * @param {string} message
   */
  function showDesign(next, made, message) {
    commit();
    project = next;
    ui.selectedId = null;
    ui.other = null;
    ui.group = null;
    ui.grouping = null;
    ui.selStitch = null;
    ui.highlight = null;
    ui.hidden.clear();
    updateWith(made);
    scene.fit(project.shapes);
    toast.show(message, { undo });
  }

  // ---------- menu ----------
  function fileAction(id) {
    // The design can only change with See it made closed.
    if (ui.making) player.close();
    const actions = {
      new: () => newDesign(true),
      open: openCopy,
      share: () => shareProject(project),
      pdf() {
        pdfDesigner.open();
        refresh();
      },
      copyText: copyPattern,
      home: () => (install.isIos() ? showHomeScreenHelp(overlay) : install.prompt()),
    };
    actions[id]();
  }

  /** How far a stitch may stretch or bunch. The design can only change with See it made closed. */
  function showLimits() {
    if (ui.making) player.close();
    showStitchLimits(overlay, {
      min: project.settings.stitchMin ?? STITCH_MIN,
      max: project.settings.stitchMax ?? STITCH_MAX,
      normal: { min: STITCH_MIN, max: STITCH_MAX },
      ranges: LIMIT_RANGES,
      onChange(limits) {
        beginGesture();
        project = { ...project, settings: { ...project.settings, ...limits } };
        update();
        endGesture();
      },
    });
  }

  /** Show or close the Pattern panel. */
  function showPattern(on) {
    dock.show('pattern', on);
    refresh();
  }

  /** ⋯ More in the top bar: everything that is not used all the time. */
  function openMoreMenu(button) {
    const m = STRINGS.menus.file;
    const b = STRINGS.menubar;
    const items = [
      { id: 'new', label: m.newDesign },
      { id: 'open', label: m.open },
      { id: 'share', label: m.share },
      { id: 'pdf', label: m.pdf },
      { id: 'copyText', label: m.copyText },
      ...(install.available() ? [{ id: 'home', label: m.homeScreen }] : []),
      '-',
      { id: 'limits', label: `⚙ ${b.limits}` },
      '-',
      ...(dock.wide()
        ? [
            ...['tools', 'parts', 'card', 'shapes', 'pattern'].map((id) => ({
              id: `panel:${id}`,
              label: `${b.panels}: ${STRINGS.dock[id]}`,
              checked: dock.shown(id),
            })),
            { id: 'resetPanels', label: b.resetPanels },
            '-',
          ]
        : []),
      { id: 'help', label: `? ${b.help}` },
      { id: 'tips', label: b.tips },
      // The legal page belongs to a web server's operator; a downloaded copy has none.
      ...(DOWNLOAD_BUILD ? [] : [{ id: 'legal', label: `§ ${b.legal}` }]),
      '-',
      ...LANGUAGES.map((l) => ({
        id: `lang:${l.code}`,
        label: `🌐 ${l.name}`,
        checked: l.code === LANG,
      })),
    ];
    openPopup(button, items, (id) => {
      if (id.startsWith('panel:')) return (dock.toggle(id.slice(6)), refresh());
      if (id.startsWith('lang:')) return chooseLanguage(id.slice(5));
      const more = {
        limits: showLimits,
        resetPanels: () => (dock.reset(), refresh()),
        help: () =>
          showHelpSearch(overlay, { onTips: () => maybeShowFirstStart(overlay, { force: true }) }),
        tips: () => maybeShowFirstStart(overlay, { force: true }),
        // A plain page next to the app (public/legal.html): Impressum and privacy notice.
        legal: () => window.open('./legal.html', '_blank', 'noopener'),
      };
      if (more[id]) return more[id]();
      fileAction(id);
    });
  }

  /** ☆ Save for later: the chosen part or group goes into My shapes. */
  function saveForLater() {
    const id = ui.group || ui.selectedId;
    if (!id) return;
    if (myShapes.length >= MY_SHAPES_MAX) return toast.show(STRINGS.tray.full);
    const t = STRINGS.tray;
    showAskName(overlay, {
      title: t.saveTitle,
      label: t.saveName,
      value: itemName(id),
      help: t.saveHelp,
      ok: t.saveOk,
      cancel: t.cancel,
      onOk(name) {
        const saved = savedItem(project, id, { name, now: now() });
        if (!saved) return;
        myShapes = [...myShapes, { id: createId(), name, project: saved }];
        const kept = storeMyShapes(myShapes);
        tray.showMine();
        dock.show('shapes', true);
        refresh();
        if (kept) toast.show(t.saved({ name }));
        else toast.show(t.notKept({ name }), { long: true });
        askToKeepStorage();
      },
    });
  }

  /** Add a part or group from My shapes beside the chosen part (else in the middle). */
  function addSaved(savedId) {
    const item = myShapes.find((s) => s.id === savedId);
    if (!item) return;
    const chosen = chosenShapes();
    const at = chosen.length
      ? { x: chosen[0].x + chosen[0].r * 1.5, y: chosen[0].y, z: chosen[0].z }
      : scene.target();
    commit();
    const added = insertSaved(project, item.project, { newId: createId, at });
    project = added.project;
    ui.selectedId = null;
    ui.group = added.ids.length > 1 ? added.ids[0] : null;
    ui.selectedId = added.ids.length === 1 ? added.ids[0] : null;
    update();
    scene.fit(visibleShapes());
    toast.show(STRINGS.tray.added({ name: item.name }), { undo });
  }

  function removeSaved(savedId) {
    const kept = myShapes;
    const item = kept.find((s) => s.id === savedId);
    if (!item) return;
    myShapes = kept.filter((s) => s.id !== savedId);
    storeMyShapes(myShapes); // if it fails, the item comes back at the next visit: harmless
    refresh();
    toast.show(STRINGS.tray.removed({ name: item.name }), {
      undo() {
        myShapes = kept;
        if (!storeMyShapes(myShapes)) toast.show(STRINGS.tray.notKeptAll, { long: true });
        refresh();
      },
    });
  }

  /** My shapes → Save to a file: all saved items, to keep or to move. */
  function saveMyShapesFile() {
    const blob = new Blob([JSON.stringify(myShapesFile(myShapes), null, 1)], {
      type: 'application/json',
    });
    downloadFile(blob, myShapesFileName(now()));
  }

  /** My shapes → Add from a file. */
  async function addMyShapesFile() {
    const file = await pickProjectFile();
    if (!file) return;
    const t = STRINGS.tray;
    let incoming;
    try {
      incoming = readMyShapesFile(JSON.parse(await file.text()), now());
    } catch {
      incoming = null;
    }
    if (!incoming) return toast.show(t.notAFile, { long: true });
    const merged = mergeMyShapes(myShapes, incoming);
    myShapes = merged.list;
    const kept = !merged.added || storeMyShapes(myShapes);
    tray.showMine();
    refresh();
    const said = [t.fileAdded({ n: merged.added })];
    if (merged.same) said.push(t.fileSame({ n: merged.same }));
    if (merged.noRoom) said.push(t.fileFull({ n: merged.noRoom }));
    if (!kept) said.push(t.notKeptAll);
    toast.show(said.join(' '), { long: merged.noRoom > 0 || !kept });
    askToKeepStorage();
  }

  /**
   * Show the app in another language: the page loads again with the design as it is (autosaved);
   * the steps to undo are lost, so it asks first when there are any.
   * @param {string} code
   */
  function chooseLanguage(code) {
    if (code === LANG) return;
    const reload = () => {
      storeLanguage(code);
      location.reload();
    };
    if (!history.canUndo() && !history.canRedo()) return reload();
    const t = STRINGS.language;
    showConfirm(overlay, {
      title: t.confirm({ language: languageOf(code).name }),
      text: t.lost,
      yes: t.switch,
      no: t.cancel,
      onYes: reload,
    });
  }

  function newDesign(canCancel) {
    showNewDesign(overlay, {
      canCancel,
      onStarter(key) {
        const next = inLanguage(starterProject(key, { newId: createId, now: now() }), key);
        if (canCancel) {
          replaceProject(next, STRINGS.toast.started({ title: next.meta.title }));
          return;
        }
        // First visit: nothing to go back to.
        loadDesign(next, (made) => {
          project = next;
          updateWith(made);
          scene.fit(project.shapes);
          maybeShowFirstStart(overlay);
        });
      },
    });
  }

  async function openCopy() {
    const file = await pickProjectFile();
    if (!file) return;
    const res = await readProjectFile(file, now());
    if (!res.ok) {
      toast.show(STRINGS.openFailed[res.error]);
      return;
    }
    replaceProject(res.project, STRINGS.toast.opened({ title: res.project.meta.title }));
  }

  // ---------- keyboard ----------
  /** Keys while the PDF designer is shown: Esc, undo / redo and Delete; nothing for the toy. */
  function pdfKey(e) {
    if (e.key === 'Escape') {
      if (isPopupOpen()) closePopup();
      else if (!escapeOverlay(overlay)) pdfDesigner.escape();
      return;
    }
    if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || !overlay.hidden) return;
    const mod = e.ctrlKey || e.metaKey;
    const key = e.key.toLowerCase();
    if (mod && (key === 'z' || key === 'y')) {
      e.preventDefault();
      if (key === 'y' || e.shiftKey) redo();
      else undo();
    } else if (key === 'delete' || key === 'backspace') {
      e.preventDefault();
      pdfDesigner.deleteChosen();
    }
  }

  window.addEventListener('keydown', (e) => {
    if (ui.making && overlay.hidden && !isPopupOpen()) {
      if (e.key === 'Escape') return player.close();
      if (e.key === ' ') {
        e.preventDefault();
        return player.toggle();
      }
      if (!(e.ctrlKey || e.metaKey) || e.key !== '0') return; // only Show the whole toy
    }
    if (pdfDesigner.shown()) return pdfKey(e);
    if (e.key === 'Escape') {
      if (isPopupOpen()) closePopup();
      else if (escapeOverlay(overlay)) return;
      else if (ui.grouping) stopGrouping();
      else if (ui.selectedId || ui.other || ui.group || ui.several.length) choose(null);
      return;
    }
    if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || !overlay.hidden) return;
    const mod = e.ctrlKey || e.metaKey;
    const key = e.key.toLowerCase();
    if (mod && key === 'z') {
      e.preventDefault();
      if (e.shiftKey) redo();
      else undo();
    } else if (mod && key === 'y') {
      e.preventDefault();
      redo();
    } else if (mod && key === 'j') {
      e.preventDefault();
      copyChosen(false);
    } else if (mod && key === '0') {
      e.preventDefault();
      scene.fit(visibleShapes());
    } else if ((key === 'delete' || key === 'backspace') && chosenShapes().length) {
      e.preventDefault();
      removeChosen();
    } else if (!mod && !e.altKey) {
      const tool = TOOLS.find((t) => t.key === key);
      if (tool) setTool(tool.id);
    }
  });

  // ---------- the toy: what a finger does depends on the tool ----------
  let dragOffset = null;
  /** The shape under the finger while a chosen group is dragged, else null. */
  let dragGroup = null;
  /** The shape pressed, whether Ctrl was down, and whether it was among several chosen already. */
  let pressed = null;
  let pressedCtrl = false;
  let wasChosen = false;
  /** The brush or eraser stroke in progress. */
  let stroke = null;

  function onTap(e) {
    if (ui.making) return;
    if (ui.grouping) {
      groupTap(scene.pickShape(e));
    } else if (ui.tool === 'move') {
      const id = scene.pickShape(e);
      if (e.ctrlKey || e.metaKey) {
        if (id) toggleSeveral(id);
      } else choose(id);
    } else if (ui.tool === 'fill') {
      const id = scene.pickShape(e);
      if (!id) return;
      const stripes = ui.stripes ? { yarn: ui.stripeYarn, every: ui.stripes } : null;
      fill(id, { yarn: ui.yarn, stripes });
    } else if (ui.tool === 'picker') {
      const st = scene.pickStitch(e);
      ui.selStitch = st;
      ui.highlight = st ? lineFor(st.partId, st.round) : null;
      const point = currentStitch();
      if (point && isEditable(point.type)) ui.brush = point.type;
      if (point && yarnById(point.yarn)) ui.yarn = point.yarn;
      refresh();
      if (dock.shown('pattern')) scrollToHighlight(patternEl);
      scrollToHighlight(byId('part-card'));
    }
  }

  function lineFor(partId, round) {
    const part = result.parts.find((p) => p.id === partId);
    const line = part.lines.find((l) => l.kind === 'round' && l.from <= round && round <= l.to);
    return { partId, from: line.from, to: line.to };
  }

  /** Paint (or erase) everything the stroke touched so far, starting again from its start. */
  function paintAt(e) {
    const hit = scene.pickStitch(e);
    if (!hit) return;
    const size = ui.tool === 'yarnBrush' ? ui.yarnSize : ui.size;
    let added = false;
    for (const t of brushTargets(stroke.points, hit, size)) {
      const key = refKey(t);
      if (stroke.keys.has(key)) continue;
      stroke.keys.add(key);
      stroke.targets.push(t);
      added = true;
    }
    if (!added) return;
    const all = ui.symmetry
      ? mirrorStitchTargets(stroke.project, stroke.result, stroke.points, stroke.targets)
      : stroke.targets;
    const next = strokeResult(all, size === 'round');
    if (!next) return;
    if (!stroke.changed) commit();
    stroke.changed = true;
    project = next;
    update();
  }

  /**
   * The project after the whole stroke so far, from the project at its start.
   * @param {import('../core/project-ops.js').StitchRef[]} targets
   * @param {boolean} whole the brush paints whole rounds
   * @returns {import('../core/project.js').Project|null} null if nothing changes
   */
  function strokeResult(targets, whole) {
    const { project: start, result: res, points: pts } = stroke;
    if (ui.tool === 'brush') return setStitchTypes(start, res, pts, targets, ui.brush);
    if (ui.tool === 'yarnBrush') return setYarns(start, res, pts, targets, ui.yarn, { whole });
    // Eraser: stitch edits don't touch colour edits, so both can start from the same result.
    const stitches = ui.erase !== 'yarn' ? setStitchTypes(start, res, pts, targets, 'sc') : null;
    const colors =
      ui.erase !== 'stitches'
        ? setYarns(stitches || start, res, pts, targets, null, { whole })
        : null;
    return colors || stitches;
  }

  attachStageInput(scene, {
    canDrag(e) {
      if (ui.grouping || ui.making) return null;
      if (ui.tool === 'move') return scene.pickShape(e);
      if (['brush', 'eraser', 'yarnBrush'].includes(ui.tool)) {
        return scene.pickStitch(e) ? 'stroke' : null;
      }
      return null;
    },
    onDragStart(token, e) {
      if (token === 'stroke') {
        stroke = { project, result, points, keys: new Set(), targets: [], changed: false };
        paintAt(e);
        return;
      }
      // Several chosen parts move together: Ctrl adds the part pressed; a tap with Ctrl takes it
      // out again, one without chooses just it (see onDragEnd).
      pressed = token;
      pressedCtrl = e.ctrlKey || e.metaKey;
      wasChosen = ui.several.includes(token);
      if (pressedCtrl && !wasChosen) toggleSeveral(token);
      if (ui.several.includes(token)) {
        dragGroup = null;
        dragOffset = scene.beginDrag(e, shapeById(token));
        return;
      }
      // A chosen group moves as a whole; another part gets chosen and moves alone.
      dragGroup = ui.group && itemIds(project, ui.group).includes(token) ? token : null;
      if (!dragGroup && token !== ui.selectedId) choose(token);
      dragOffset = scene.beginDrag(e, shapeById(token));
    },
    onDragBegin() {
      if (stroke) return;
      ui.dragging = true;
      beginGesture();
    },
    onDragMove(e) {
      if (stroke) {
        paintAt(e);
        return;
      }
      const p = scene.dragPoint(e, dragOffset);
      if (!p) return;
      if (ui.several.includes(pressed)) {
        const at = shapeById(pressed);
        const delta = { x: p.x - at.x, y: p.y - at.y, z: p.z - at.z };
        project = shiftShapes(project, ui.several, delta, sym());
        return update();
      }
      if (dragGroup) {
        const at = shapeById(dragGroup);
        const delta = { x: p.x - at.x, y: p.y - at.y, z: p.z - at.z };
        project = shiftItem(project, ui.group, delta, sym());
        return update();
      }
      ui.snapping = Math.hypot(p.x, p.z) < AXIS_DRAG_SNAP;
      const patch = {
        x: ui.snapping ? 0 : roundPosition(p.x),
        y: roundPosition(p.y),
        z: ui.snapping ? 0 : roundPosition(p.z),
      };
      project = patchShape(project, ui.selectedId, patch, sym());
      update();
    },
    onDragEnd(moved) {
      if (stroke) {
        const locked = ui.tool === 'brush' || (ui.tool === 'eraser' && ui.erase === 'stitches');
        if (locked && !stroke.changed && stroke.targets.length) toast.show(STRINGS.toast.locked);
        stroke = null;
        return;
      }
      ui.snapping = false;
      ui.dragging = false;
      dragGroup = null;
      if (moved) {
        update();
        endGesture();
      } else if (wasChosen) {
        if (pressedCtrl) toggleSeveral(pressed);
        else choose(pressed);
      }
      wasChosen = false;
    },
    onTap,
  });

  // ---------- start ----------
  update();
  scene.fit(project.shapes);
  // The translating setup: only on the dev server with VITE_TRANSLATE=true; a
  // build leaves the whole mode out.
  if (import.meta.env.DEV && import.meta.env.VITE_TRANSLATE === 'true') {
    import('./i18n/translate-mode.js').then((m) =>
      m.startTranslating({ menubar: byId('menubar'), onTranslated: refresh }),
    );
  }
  if (!autosaved) newDesign(false);
}
