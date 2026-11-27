// Remembers the best score and medal for each mission between visits, in the browser's local storage.

const KEY = 'ember-strait-logbook-v1';

function readAll() {
  try {
    return JSON.parse(window.localStorage.getItem(KEY)) || {};
  } catch (error) {
    return {};
  }
}

export function loadLogbook() {
  return readAll();
}

// Records a finished flight; returns true when it beat the previous best.
export function recordFlight(missionId, score, medal) {
  const book = readAll();
  const entry = book[missionId] || { best: 0, medal: null, flights: 0 };
  entry.flights++;
  const improved = score > entry.best;
  if (improved) {
    entry.best = score;
    entry.medal = medal;
  }
  book[missionId] = entry;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(book));
  } catch (error) {
    // Private browsing: the logbook simply lasts for this visit only.
  }
  return improved;
}
