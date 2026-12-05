// Weltweit nutzbar: Buchstaben aller Schriften bleiben erhalten.
// "+" ist bedeutsam, denn 55A6 und 55A6+ können verschiedene Geräte sein.
export const normalisiere = (wert) =>
  String(wert ?? '')
    .normalize('NFKC')
    .toUpperCase()
    .replace(/\+/g, 'PLUS')
    .replace(/[^\p{L}\p{N}\p{M}]/gu, '');

// Steuerzeichen und Richtungswechsel aus fremden Daten gelangen nicht in Konsole oder Berichte.
export const druckbar = (wert) => String(wert ?? '').replace(/[^\P{Cc}\n]|\p{Bidi_Control}/gu, '?');

export const einzeilig = (wert, max = 300) =>
  druckbar(String(wert ?? '').replace(/\s+/gu, ' ')).trim().slice(0, max);
