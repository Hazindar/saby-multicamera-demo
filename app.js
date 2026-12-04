const stage = document.getElementById('stage');
const frame = DemoFrame.mount({
  stage,
  width: 1024,
  height: 768,
  gap: 20,
  devices: [{ id: 'laptop', label: 'Ноутбук', size: '1024х768', name: 'ноутбук (4:3)' }],
});
frame.panel.before(stage);
frame.panel.classList.add('comparison-panel');
const deviceIcon = new Image(16, 16);
deviceIcon.src = 'assets/panel/device.svg';
deviceIcon.alt = '';
frame.panel.querySelector('.df-device').replaceChildren(deviceIcon);
frame.panel.querySelector('.df-panel__top').append(document.getElementById('comparison-panel-view').content.cloneNode(true));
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
const freeCamera = preview.querySelector('.free-camera');
const surface = freeCamera.querySelector('.free-camera-surface');
const freeImage = surface.querySelector('img');
const removeButton = freeCamera.querySelector('.free-camera-remove');
const resizeEdges = [...freeCamera.querySelectorAll('.free-camera-edge')];
const cameraWidth = 78;
const cameraHeight = 55;
const aspect = cameraWidth / cameraHeight;
const dragThreshold = 4;
const splitThreshold = 0.45;
const layouts = new Map();
let mainCamera = tiles[0];
let cameraOff = false;
let activeCorner = null;
let gesture = null;
let thumbnailsPending = false;

function currentLayout() {
  const id = mainCamera.dataset.camera;
  if (!layouts.has(id)) {
    layouts.set(id, { camera: null, corner: corners[3], pairs: new Map() });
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

function splitGeometry(side, bounds) {
  const width = bounds.width / 2;
  return { x: side === 'left' ? 0 : width, y: 0, width, height: bounds.height };
}

function positionFreeCamera(pair) {
  const side = pair?.splitSide;
  preview.dataset.split = side ?? '';
  cornerLayer.hidden = cameraOff || Boolean(side);
  if (!pair) return;
  const { x, y, width, height = width / aspect } = side
    ? splitGeometry(side, { width: preview.clientWidth, height: preview.clientHeight }) : pair.geometry;
  const edgeClearance = {
    n: y,
    e: preview.clientWidth - x - width,
    s: preview.clientHeight - y - height,
    w: x,
  };
  for (const edge of resizeEdges) edge.hidden = edgeClearance[edge.dataset.resize] < 0.01;
  freeCamera.classList.toggle('remove-below', y < removeButton.offsetHeight + 2);
  Object.assign(freeCamera.style, {
    left: `${x}px`,
    top: `${y}px`,
    width: `${width}px`,
    height: `${height}px`,
  });
}

function renderThumbnails() {
  const previewWidth = preview.clientWidth;
  const previewHeight = preview.clientHeight;
  for (const tile of tiles) {
    const overlay = tile.querySelector('.camera-tile-composition');
    const layout = layouts.get(tile.dataset.camera);
    const pair = layout?.camera && layout.pairs.get(layout.camera.dataset.camera);
    tile.dataset.split = pair?.splitSide ?? '';
    overlay.hidden = !layout?.camera;
    if (overlay.hidden) continue;
    const { x, y, width, height = width / aspect } = pair.splitSide
      ? splitGeometry(pair.splitSide, { width: previewWidth, height: previewHeight }) : pair.geometry;
    overlay.src = layout.camera.querySelector('img').src;
    Object.assign(overlay.style, {
      left: `${100 * x / previewWidth}%`,
      top: `${100 * y / previewHeight}%`,
      width: `${100 * width / previewWidth}%`,
      height: `${100 * height / previewHeight}%`,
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
  mainImage.hidden = cameraOff;
  offPreview.hidden = !cameraOff;
  backgroundTrigger.hidden = cameraOff;
  if (cameraOff) backgroundPicker.close();
  offTile.setAttribute('aria-pressed', String(cameraOff));
  mainImage.src = mainCamera.querySelector('img').src;
  mainImage.alt = `Основное превью — ${mainCamera.getAttribute('aria-label')}`;
  for (const tile of tiles) {
    tile.setAttribute('aria-pressed', String(!cameraOff && tile === mainCamera));
  }
  freeCamera.hidden = cameraOff || !layout.camera;
  const pair = freeCamera.hidden ? null : layout.pairs.get(layout.camera.dataset.camera);
  if (pair) freeImage.src = layout.camera.querySelector('img').src;
  positionFreeCamera(pair);
  for (const corner of corners) {
    corner.classList.toggle('is-accent', !layout.camera && corner === layout.corner);
    corner.setAttribute('aria-expanded', 'false');
    corner.setAttribute('aria-controls', picker.id);
  }
  renderThumbnails();
}

function openPicker(corner) {
  closePicker();
  activeCorner = corner;
  picker.dataset.corner = corner.dataset.corner;
  const layout = currentLayout();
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
      const pair = layout.pairs.get(id) ?? { corner, geometry: null };
      pair.geometry = geometryAtCorner(corner, pair.geometry?.width);
      layout.pairs.set(id, pair);
      layout.camera = tile;
      layout.corner = pair.corner;
      closePicker();
      renderCameras();
      surface.focus();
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
  corner.addEventListener('click', () => openPicker(corner));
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
  if (handle.length === 1) {
    const horizontal = handle === 'e' || handle === 'w';
    const positive = handle === 'e' || handle === 's';
    const fixed = horizontal
      ? start.x + (positive ? 0 : start.width)
      : start.y + (positive ? 0 : start.width / aspect);
    const axisSize = horizontal ? bounds.width : bounds.height;
    const room = positive ? axisSize - fixed : fixed;
    const widthChange = (positive ? 1 : -1) * (horizontal ? dx : dy * aspect);
    const maxWidth = Math.min(bounds.width / 2, bounds.height * aspect, horizontal ? room : room * aspect);
    const width = clamp(start.width + widthChange, cameraWidth, Math.max(cameraWidth, maxWidth));
    const height = width / aspect;
    return {
      x: horizontal ? fixed - (positive ? 0 : width) : clamp(start.x + (start.width - width) / 2, 0, bounds.width - width),
      y: horizontal ? clamp(start.y + (start.width / aspect - height) / 2, 0, bounds.height - height) : fixed - (positive ? 0 : height),
      width,
    };
  }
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
  if (handle) {
    const horizontalEdge = handle === 'e' || handle === 'w';
    const verticalEdge = handle === 'n' || handle === 's';
    if (!gesture.resized && (verticalEdge || dx === 0) && (horizontalEdge || dy === 0)) return;
    gesture.resized = true;
    const geometry = resizedGeometry(gesture.resizeStart, handle, dx, dy, bounds);
    if (pair.splitSide && geometry.width >= bounds.width * splitThreshold) return;
    pair.splitSide = null;
    pair.geometry = geometry;
    if (geometry.width >= bounds.width * splitThreshold) {
      gesture.snapSide ??= geometry.x + geometry.width / 2 < bounds.width / 2 ? 'left' : 'right';
    } else {
      gesture.snapSide = null;
    }
    preview.dataset.snap = gesture.snapSide ?? '';
  } else if (pair.splitSide) {
    const rect = preview.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const inside = x >= 0 && x < rect.width && y >= 0 && y < rect.height;
    const pointerSide = x < rect.width / 2 ? 'left' : 'right';
    gesture.snapSide = inside && pointerSide !== pair.splitSide ? pointerSide : null;
    preview.dataset.snap = gesture.snapSide ?? '';
    return;
  } else {
    pair.geometry = {
      x: clamp(start.x + dx, 0, bounds.width - start.width),
      y: clamp(start.y + dy, 0, bounds.height - start.width / aspect),
      width: start.width,
    };
  }
  positionFreeCamera(pair);
}

function endGesture(cancelled) {
  const { pointerId, pair, start, startSplit, handle, dragging, snapSide } = gesture;
  gesture = null;
  if (cancelled) {
    pair.geometry = start;
    pair.splitSide = startSplit;
    positionFreeCamera(pair);
  } else if (snapSide) {
    pair.splitSide = snapSide;
    positionFreeCamera(pair);
    renderThumbnails();
  } else if (startSplit && !pair.splitSide) {
    renderThumbnails();
  } else if (!handle && !dragging) {
    setSelected(true);
  } else if (!startSplit || handle) {
    thumbnailsPending = true;
  }
  preview.classList.remove('is-dragging');
  delete preview.dataset.snap;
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
  let resizeStart = pair.geometry;
  if (handle && pair.splitSide) {
    // Anchor the proportional frame to the opposite corner of the split image.
    const { x, width, height } = splitGeometry(pair.splitSide, bounds);
    const verticalRoom = height - width / aspect;
    resizeStart = { x, y: handle.length === 1 ? verticalRoom / 2 : handle.startsWith('n') ? verticalRoom : 0, width };
  }
  gesture = {
    pointerId: event.pointerId,
    clientX: event.clientX,
    clientY: event.clientY,
    scaleX: bounds.width / rect.width,
    scaleY: bounds.height / rect.height,
    start: pair.geometry,
    startSplit: pair.splitSide,
    resizeStart,
    pair,
    bounds,
    handle,
    dragging: false,
  };
  if (handle) {
    setSelected(true);
    preview.dataset.resizing = handle;
  }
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

renderCameras();
