const stage = document.getElementById('stage');
const frame = DemoFrame.mount({
  stage,
  width: 1024,
  height: 768,
  gap: 20,
  devices: [{ id: 'laptop', label: 'Ноутбук', size: '1024х768', name: 'ноутбук (4:3)' }],
  scenarios: [{
    group: 'Замена фона',
    items: [
      { id: 'menu', title: 'Меню «Фон камеры» (бой)' },
      { id: 'preview-button', title: 'Кнопка «Фон» на основной камере' },
      { id: 'controls', title: 'Блок управления камерами' },
    ],
  }],
  value: { scenario: 'menu' },
  onChange: ({ scenario }) => switchBackgroundScenario(scenario),
});
frame.panel.before(stage);
frame.panel.classList.add('comparison-panel');
const deviceIcon = new Image(16, 16);
deviceIcon.src = 'assets/panel/device.svg';
deviceIcon.alt = '';
frame.panel.querySelector('.df-device').replaceChildren(deviceIcon);
const scenarioGroup = frame.panel.querySelector('.df-card--scen');
scenarioGroup.setAttribute('aria-label', 'Замена фона');
scenarioGroup.prepend(document.getElementById('comparison-panel-view').content.cloneNode(true));
frame.panel.append(document.getElementById('comparison-panel-info').content.cloneNode(true));

const preview = stage.querySelector('.preview');
const mainImage = preview.querySelector('img');
const corners = [...preview.querySelectorAll('.camera-corner')];
const strip = stage.querySelector('.camera-strip');
const tiles = [...strip.querySelectorAll('.camera-tile[data-camera]')];
const offTile = strip.querySelector('.camera-off-tile');
const arrows = [...strip.querySelectorAll('.camera-list-arrow')];
const offPreview = preview.querySelector('.preview-camera-off');
const cornerLayer = preview.querySelector('.camera-corners');
const picker = preview.querySelector('.camera-picker');
const backgroundTrigger = stage.querySelector('.camera-background-trigger');
const backgroundPicker = mountBackgroundPicker(backgroundTrigger, stage.querySelector('#camera-background-picker'));
const modes = [...stage.querySelectorAll('.camera-mode [data-mode]')];
const modeRow = stage.querySelector('.camera-mode');
const modeLabel = modeRow.querySelector('.camera-mode-label');
const freeCamera = preview.querySelector('.free-camera');
const surface = freeCamera.querySelector('.free-camera-surface');
const freeImage = surface.querySelector('img');
const removeButton = freeCamera.querySelector('.free-camera-remove');
const cameraWidth = 78;
const cameraHeight = 55;
const aspect = cameraWidth / cameraHeight;
const dragThreshold = 4;
const layouts = new Map();
let mainCamera = tiles[0];
let cameraOff = false;
let activeCorner = null;
let gesture = null;
let thumbnailsPending = false;

function switchBackgroundScenario(scenario) {
  closePicker();
  backgroundPicker.close();
  stage.dataset.backgroundScenario = scenario;
  const controls = scenario === 'controls';
  if (controls) {
    preview.after(modeRow);
    modeRow.append(backgroundTrigger);
  } else {
    preview.before(modeRow);
    preview.append(backgroundTrigger);
  }
  modeLabel.textContent = controls ? 'Камеры' : 'Расположение камер';
  modes[0].textContent = controls ? 'Фиксировано' : 'Фиксированное';
  modes[1].textContent = controls ? 'Произвольно' : 'Свободное';
  backgroundTrigger.lastChild.textContent = controls ? 'Фон камеры' : 'Фон';
  renderCameras();
}

function currentLayout() {
  const id = mainCamera.dataset.camera;
  if (!layouts.has(id)) {
    layouts.set(id, { mode: 'fixed', camera: null, corner: corners[3], pairs: new Map() });
  }
  return layouts.get(id);
}

function geometryAtCorner(corner, width = cameraWidth) {
  const index = Number(corner.dataset.corner);
  return {
    x: index % 2 ? preview.clientWidth - width : 0,
    y: index >= 2 ? preview.clientHeight - width / aspect : 0,
    width,
  };
}

function setSelected(selected) {
  freeCamera.classList.toggle('is-selected', selected);
  surface.setAttribute('aria-pressed', String(selected));
}

function positionFreeCamera({ x, y, width }) {
  freeCamera.classList.toggle('remove-below', y < removeButton.offsetHeight + 2);
  Object.assign(freeCamera.style, {
    left: `${x}px`,
    top: `${y}px`,
    width: `${width}px`,
    height: `${width / aspect}px`,
  });
}

function renderThumbnails() {
  const previewWidth = preview.clientWidth;
  const previewHeight = preview.clientHeight;
  for (const tile of tiles) {
    const overlay = tile.querySelector('.camera-tile-composition');
    const layout = layouts.get(tile.dataset.camera);
    overlay.hidden = !layout?.camera;
    if (overlay.hidden) continue;
    const pair = layout.pairs.get(layout.camera.dataset.camera);
    const fallback = geometryAtCorner(layout.corner);
    const { x, y, width } = layout.mode === 'free' ? pair.geometry ?? fallback : fallback;
    overlay.src = layout.camera.querySelector('img').src;
    Object.assign(overlay.style, {
      left: `${100 * x / previewWidth}%`,
      top: `${100 * y / previewHeight}%`,
      width: `${100 * width / previewWidth}%`,
      height: `${100 * width / aspect / previewHeight}%`,
    });
  }
  thumbnailsPending = false;
}

function removeCamera(layout) {
  layout.pairs.delete(layout.camera.dataset.camera);
  layout.camera = null;
  closePicker();
  renderCameras();
  layout.corner.focus();
}

function closePicker(restoreFocus = false) {
  if (!activeCorner) return;
  const trigger = activeCorner;
  trigger.setAttribute('aria-expanded', 'false');
  activeCorner = null;
  picker.hidden = true;
  picker.replaceChildren();
  if (restoreFocus) trigger.focus();
}

function renderCameras() {
  if (gesture) endGesture(true);
  setSelected(false);
  const layout = currentLayout();
  const isFree = layout.mode === 'free';
  preview.dataset.mode = layout.mode;
  mainImage.hidden = cameraOff;
  offPreview.hidden = !cameraOff;
  const scenario = stage.dataset.backgroundScenario;
  modeRow.classList.toggle('is-disabled', cameraOff);
  backgroundTrigger.hidden = scenario === 'menu';
  backgroundTrigger.disabled = cameraOff;
  if (cameraOff) backgroundPicker.close();
  cornerLayer.hidden = cameraOff;
  offTile.setAttribute('aria-pressed', String(cameraOff));
  for (const button of modes) {
    const selected = button.dataset.mode === layout.mode;
    button.classList.toggle('is-selected', selected);
    button.setAttribute('aria-pressed', String(selected));
    button.disabled = cameraOff;
  }
  mainImage.src = mainCamera.querySelector('img').src;
  mainImage.alt = `Основное превью — ${mainCamera.getAttribute('aria-label')}`;
  for (const tile of tiles) {
    tile.setAttribute('aria-pressed', String(!cameraOff && tile === mainCamera));
  }
  freeCamera.hidden = cameraOff || !(isFree && layout.camera);
  if (!freeCamera.hidden) {
    const pair = layout.pairs.get(layout.camera.dataset.camera);
    pair.geometry ??= geometryAtCorner(layout.corner);
    freeImage.src = layout.camera.querySelector('img').src;
    positionFreeCamera(pair.geometry);
  }
  for (const corner of corners) {
    const fixedCamera = !isFree && layout.corner === corner ? layout.camera : null;
    corner.classList.toggle('is-filled', Boolean(fixedCamera));
    corner.classList.toggle('is-accent', !layout.camera && corner === layout.corner);
    corner.setAttribute('aria-label', fixedCamera
      ? `Удалить дополнительную камеру ${corner.dataset.position}`
      : `Добавить камеру ${corner.dataset.position}`);
    if (fixedCamera) {
      corner.removeAttribute('aria-expanded');
      corner.removeAttribute('aria-controls');
      corner.replaceChildren(fixedCamera.querySelector('img').cloneNode());
      corner.firstChild.alt = '';
    } else {
      corner.setAttribute('aria-expanded', 'false');
      corner.setAttribute('aria-controls', picker.id);
      corner.replaceChildren();
    }
  }
  renderThumbnails();
}

function openPicker(corner) {
  closePicker();
  activeCorner = corner;
  picker.dataset.corner = corner.dataset.corner;
  const layout = currentLayout();
  const isFree = layout.mode === 'free';
  for (const tile of tiles) {
    if (tile === mainCamera) continue;
    const option = document.createElement('button');
    option.type = 'button';
    option.className = 'camera-option';
    option.dataset.camera = tile.dataset.camera;
    option.setAttribute('aria-label', `Добавить: ${tile.getAttribute('aria-label')}`);
    option.append(tile.querySelector('img').cloneNode());
    option.firstChild.alt = '';
    option.addEventListener('click', () => {
      const id = tile.dataset.camera;
      const pair = layout.pairs.get(id) ?? { fixedCorner: corner, geometry: null };
      if (isFree) {
        pair.geometry = geometryAtCorner(corner, pair.geometry?.width);
      } else {
        pair.fixedCorner = corner;
      }
      layout.pairs.set(id, pair);
      layout.camera = tile;
      layout.corner = pair.fixedCorner;
      closePicker();
      renderCameras();
      (isFree ? surface : corner).focus();
    });
    picker.append(option);
  }
  const cancel = document.createElement('button');
  cancel.type = 'button';
  cancel.className = 'camera-option camera-picker-cancel';
  cancel.setAttribute('aria-label', 'Закрыть выбор дополнительной камеры');
  cancel.addEventListener('click', () => closePicker(true));
  picker.append(cancel);
  picker.hidden = false;
  corner.setAttribute('aria-expanded', 'true');
  picker.firstElementChild.focus();
}

for (const button of modes) {
  button.addEventListener('click', () => {
    const layout = currentLayout();
    if (layout.mode === button.dataset.mode) return;
    closePicker();
    layout.mode = button.dataset.mode;
    renderCameras();
  });
}
for (const tile of tiles) {
  tile.addEventListener('click', () => {
    closePicker();
    mainCamera = tile;
    cameraOff = false;
    renderCameras();
  });
}
offTile.addEventListener('click', () => {
  closePicker();
  cameraOff = true;
  renderCameras();
});
for (const arrow of arrows) {
  arrow.addEventListener('click', (event) => {
    strip.dataset.side = arrow.dataset.showSide;
    offTile.inert = strip.dataset.side === 'right';
    tiles.at(-1).inert = strip.dataset.side === 'left';
    if (event.detail === 0) arrows.find(other => other !== arrow).focus();
  });
}
for (const corner of corners) {
  corner.addEventListener('click', () => {
    const layout = currentLayout();
    if (layout.mode === 'fixed' && layout.camera && layout.corner === corner) {
      removeCamera(layout);
    } else {
      openPicker(corner);
    }
  });
}
document.addEventListener('click', (event) => {
  if (!preview.contains(event.target)) closePicker();
  if (!freeCamera.contains(event.target)) {
    setSelected(false);
    if (thumbnailsPending) renderThumbnails();
  }
});
preview.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && activeCorner) closePicker(true);
});

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function resizedGeometry(start, handle, dx, dy, bounds) {
  const east = handle.endsWith('e');
  const south = handle.startsWith('s');
  const fixedX = east ? start.x : start.x + start.width;
  const fixedY = south ? start.y : start.y + start.width / aspect;
  // Project the pointer motion onto the diagonal of the camera frame.
  const widthChange = ((east ? dx : -dx) + (south ? dy : -dy) / aspect) / (1 + 1 / aspect ** 2);
  const maxWidth = Math.min(
    bounds.width / 2,
    east ? bounds.width - fixedX : fixedX,
    (south ? bounds.height - fixedY : fixedY) * aspect,
  );
  const width = clamp(start.width + widthChange, cameraWidth, Math.max(cameraWidth, maxWidth));
  return { x: east ? fixedX : fixedX - width, y: south ? fixedY : fixedY - width / aspect, width };
}

function moveGesture(event) {
  if (gesture?.pointerId !== event.pointerId) return;
  const { pair, start, bounds, handle } = gesture;
  const dx = (event.clientX - gesture.clientX) * gesture.scaleX;
  const dy = (event.clientY - gesture.clientY) * gesture.scaleY;
  if (!handle && !gesture.dragging) {
    if (Math.hypot(dx, dy) < dragThreshold) return;
    gesture.dragging = true;
    preview.classList.add('is-dragging');
  }
  pair.geometry = handle ? resizedGeometry(start, handle, dx, dy, bounds) : {
    x: clamp(start.x + dx, 0, bounds.width - start.width),
    y: clamp(start.y + dy, 0, bounds.height - start.width / aspect),
    width: start.width,
  };
  positionFreeCamera(pair.geometry);
}

function endGesture(cancelled) {
  const { pointerId, pair, start, handle, dragging } = gesture;
  gesture = null;
  if (cancelled) {
    pair.geometry = start;
    positionFreeCamera(start);
  } else if (!handle && !dragging) {
    setSelected(true);
  } else {
    thumbnailsPending = true;
  }
  preview.classList.remove('is-dragging');
  delete preview.dataset.resizing;
  if (freeCamera.hasPointerCapture(pointerId)) freeCamera.releasePointerCapture(pointerId);
}

freeCamera.addEventListener('pointerdown', (event) => {
  const handle = event.target.dataset.resize;
  if (gesture || !event.isPrimary || event.button !== 0 || (!handle && event.target !== surface)) return;
  event.preventDefault();
  closePicker();
  const layout = currentLayout();
  const pair = layout.pairs.get(layout.camera.dataset.camera);
  const rect = preview.getBoundingClientRect();
  const bounds = { width: preview.clientWidth, height: preview.clientHeight };
  gesture = {
    pointerId: event.pointerId,
    clientX: event.clientX,
    clientY: event.clientY,
    scaleX: bounds.width / rect.width,
    scaleY: bounds.height / rect.height,
    start: pair.geometry,
    pair,
    bounds,
    handle,
    dragging: false,
  };
  if (handle) preview.dataset.resizing = handle;
  freeCamera.setPointerCapture(event.pointerId);
});
freeCamera.addEventListener('pointermove', moveGesture);
freeCamera.addEventListener('pointerup', (event) => {
  if (gesture?.pointerId !== event.pointerId) return;
  moveGesture(event);
  endGesture(false);
  const underPointer = document.elementFromPoint(event.clientX, event.clientY);
  if (thumbnailsPending && !freeCamera.classList.contains('is-selected') && !freeCamera.contains(underPointer)) {
    renderThumbnails();
  }
});
freeCamera.addEventListener('pointerleave', () => {
  if (thumbnailsPending && !gesture && !freeCamera.classList.contains('is-selected')) renderThumbnails();
});
function cancelGesture(event) {
  if (gesture?.pointerId === event.pointerId) endGesture(true);
}
freeCamera.addEventListener('pointercancel', cancelGesture);
freeCamera.addEventListener('lostpointercapture', cancelGesture);
surface.addEventListener('click', (event) => {
  if (event.detail === 0) setSelected(true);
});
removeButton.addEventListener('click', () => removeCamera(currentLayout()));

switchBackgroundScenario('menu');
