// Keep the catalog and every quest readable without JavaScript.
const board = document.querySelector('#quests');
if (board) {
  const cards = [...board.querySelectorAll('.card')];
  const search = board.querySelector('input');
  const type = board.querySelector('select');
  const tabs = [...board.querySelectorAll('.filters button')];
  const empty = board.querySelector('.empty');
  const status = board.querySelector('#results');
  const random = document.querySelector('.random');
  const first = cards.filter(card => card.hasAttribute('data-start'));
  const normalize = text => text.toLowerCase().replace(/[’']/g, '');
  const index = cards.map(card => normalize(card.textContent));
  let track = '';

  function filter() {
    const words = normalize(search.value).trim().split(/\s+/);
    let total = 0;
    for (const tab of tabs) tab.setAttribute('aria-pressed', tab.dataset.track === track);
    cards.forEach((card, i) => {
      const kind = type.value === 'start' ? first.includes(card) : !type.value || card.dataset.kind === type.value;
      card.hidden = !(kind && (!track || card.dataset.track === track) && words.every(word => index[i].includes(word)));
      if (!card.hidden) total++;
    });
    empty.hidden = total > 0;
    status.textContent = total && total !== cards.length ? total + (total === 1 ? ' quest' : ' quests') : '';
    // Restore the board after visiting a quest without exposing searches in the URL.
    history.replaceState({track, kind:type.value, search:search.value}, '');
  }

  function restore() {
    const state = history.state;
    if (state) {
      track = state.track || '';
      type.value = state.kind || '';
      search.value = state.search || '';
    }
    filter();
  }

  for (const tab of tabs) tab.onclick = () => { track = tab.dataset.track; filter(); };
  search.oninput = type.onchange = filter;
  empty.querySelector('button').onclick = () => {
    search.value = type.value = track = '';
    filter();
    search.focus();
  };
  random.onclick = () => first[Math.floor(Math.random() * first.length)].querySelector('a').click();
  random.hidden = !first.length;
  board.querySelector('.controls').hidden = board.querySelector('.filters').hidden = false;
  window.addEventListener('pageshow', restore);
  restore();
}

const copy = document.querySelector('.copy');
if (copy) {
  const prompt = document.querySelector('blockquote');
  const status = copy.nextElementSibling;
  copy.hidden = false;
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(prompt.textContent);
      status.textContent = 'Prompt copied!';
    } catch {
      const range = document.createRange();
      range.selectNodeContents(prompt);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      status.textContent = 'Prompt selected. Use your device’s Copy command.';
    }
  };
}
