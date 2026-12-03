function mountBackgroundPicker(trigger, popup) {
  const tiles = [...popup.querySelectorAll('.background-picker-tile[aria-pressed]')];
  const closeButton = popup.querySelector('.background-picker-close');
  const check = document.createElement('span');
  check.className = 'camera-check icon';
  check.setAttribute('aria-hidden', 'true');
  check.textContent = '\uE75E';

  function select(tile) {
    for (const choice of tiles) choice.setAttribute('aria-pressed', String(choice === tile));
    tile.append(check);
  }

  function close(restoreFocus = false) {
    if (popup.hidden) return;
    popup.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
    if (restoreFocus) trigger.focus();
  }

  trigger.addEventListener('click', () => {
    if (!popup.hidden) {
      close(true);
      return;
    }
    popup.hidden = false;
    trigger.setAttribute('aria-expanded', 'true');
    closeButton.focus({ preventScroll: true });
  });
  closeButton.addEventListener('click', () => close(true));
  document.addEventListener('pointerdown', (event) => {
    if (!popup.contains(event.target) && !trigger.contains(event.target)) close();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !popup.hidden) close(true);
  });
  for (const tile of tiles) tile.addEventListener('click', () => select(tile));
  select(tiles.find(tile => tile.getAttribute('aria-pressed') === 'true') ?? tiles[0]);
  return { close };
}
