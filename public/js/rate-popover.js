// Game page: closing a card's rating pop-up without saving throws away what was
// changed in it. Every pop-up sits in one form, so without this a closed pop-up's
// edits would quietly ride along with the next card's Save.
document.querySelectorAll('form .card-pop').forEach((pop) => {
  pop.addEventListener('toggle', (event) => {
    if (event.newState !== 'closed') return;
    pop.querySelectorAll('input[type="radio"]').forEach((r) => { r.checked = r.defaultChecked; });
    pop.querySelectorAll('textarea').forEach((t) => { t.value = t.defaultValue; });
  });
});
