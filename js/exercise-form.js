import * as db from './db.js';
import { MUSCLES, norm } from './logic.js';
import { $, esc, sheet, toast } from './ui.js';

export function exerciseForm(initial = {}) {
  const editing = !!initial.id;
  const d = sheet(`<form>
    <h2>${editing ? 'Editar ejercicio' : 'Nuevo ejercicio'}</h2>
    <label>Nombre<input name="name" maxlength="80" autocomplete="off" value="${esc(initial.name || '')}" placeholder="Jalón espalda barra"></label>
    <fieldset><legend>Grupo muscular principal</legend><div class="muscle-grid">
      ${Object.entries(MUSCLES).map(([k, [n, c]]) => `<label style="--c:${c}"><input type="radio" name="muscle" value="${k}" ${initial.muscle === k ? 'checked' : ''}><span>${n}</span></label>`).join('')}
    </div></fieldset>
    <label>Nota (opcional)<textarea name="note" rows="2" placeholder="Agarre, altura del asiento…">${esc(initial.note || '')}</textarea></label>
    <p class="error" role="alert"></p>
    <button class="btn primary">${editing ? 'Guardar cambios' : 'Crear ejercicio'}</button>
    <button type="button" class="btn ghost" data-close>Cancelar</button>
  </form>`);
  const form = $('form', d);
  form.onsubmit = async e => {
    e.preventDefault();
    const name = form.elements.name.value.trim().replace(/\s+/g, ' ');
    const muscle = form.elements.muscle.value;
    const error = $('.error', d);
    if (!name) return error.textContent = 'Escribe un nombre.';
    if (!muscle) return error.textContent = 'Elige el grupo muscular.';
    if (db.all('exercises').some(x => x.id !== initial.id && norm(x.name) === norm(name)))
      return error.textContent = 'Ya tienes un ejercicio con ese nombre.';
    try {
      const base = editing ? db.data.exercises.get(initial.id) : {};
      const saved = await db.save('exercises', { ...base, name, muscle, note: form.elements.note.value.trim() });
      d.close();
      if (editing) { toast('Cambios guardados'); dispatchEvent(new Event('refresh')); }
      else location.hash = `#/ejercicio/${saved.id}`;
    } catch { error.textContent = 'No se ha podido guardar. Vuelve a intentarlo.'; }
  };
  if (!editing && !initial.name) form.elements.name.focus();
}
