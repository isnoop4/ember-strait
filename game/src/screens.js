// The screens around the flying: the hangar's mission board, the pause and help cards, and the debrief
// that reads back a finished flight or a crash. Plain DOM over the 3D view; buttons call back by name.

import { describeCrash } from './landingJudge.js';
import { MISSIONS } from './missions.js';

const CONTROLS = [
  ['W S  or  ↑ ↓', 'Pitch: S / ↓ pulls the nose up'],
  ['A D  or  ← →', 'Bank left and right'],
  ['Q E', 'Rudder, and steering on the ground'],
  ['R F', 'Throttle up and down'],
  ['G', 'Flaps: up, take-off, landing'],
  ['B', 'Wheel brakes'],
  ['Space', 'Drop a mail sack'],
  ['C', 'Chase view or cockpit'],
  ['P  Esc', 'Pause'],
  ['M', 'Sound on or off'],
];

const escapeHtml = (text) => String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const controlsTable = () => `<dl class="controls">${CONTROLS.map(([key, what]) => `<dt>${key}</dt><dd>${what}</dd>`).join('')}</dl>`;

const medalBadge = (medal, size = '') => `<span class="medal ${medal ? medal.toLowerCase() : 'none'} ${size}">${medal ? medal[0] : '–'}</span>`;

function missionCard(mission, entry) {
  const best = entry ? `<b>${entry.best}</b> best` : 'Not flown yet';
  return `<button class="card" data-do="fly" data-mission="${mission.id}">
    <span class="card-top"><span class="num">${mission.number}</span><span class="kind">${mission.kind}</span>${medalBadge(entry && entry.medal)}</span>
    <span class="card-title">${mission.title}</span>
    <span class="card-brief">${mission.brief}</span>
    <span class="card-goals">${mission.goals.map((g) => `<i>${g}</i>`).join('')}</span>
    <span class="card-foot"><span>${best}</span><span>Gold ${mission.medals[0]}</span><span class="go">FLY ▸</span></span>
  </button>`;
}

function scoreSheet(run) {
  const rows = run.lines.map((line) => `<tr><td>${escapeHtml(line.label)}</td><td>${escapeHtml(line.detail)}</td><td>${line.points > 0 ? '+' : ''}${line.points}</td></tr>`);
  return `<table class="sheet">${rows.join('')}</table>`;
}

export function createScreens(root, onAction) {
  root.addEventListener('click', (event) => {
    const button = event.target.closest('[data-do]');
    if (button) onAction(button.dataset.do, button.dataset.mission);
  });

  const show = (name, html) => {
    root.className = `screen ${name}`;
    root.innerHTML = html;
    root.hidden = false;
  };

  return {
    hide() {
      root.hidden = true;
      root.innerHTML = '';
    },
    get visible() {
      return !root.hidden;
    },
    hangar(logbook) {
      show('hangar', `
        <header class="masthead">
          <p class="eyebrow">Air mail over a volcanic archipelago</p>
          <h1>EMBER <em>STRAIT</em></h1>
          <p class="strap">Fly the Pipit, a single-engine mail plane: watch your speed in the turn, your fuel on the way home and your sink rate over the numbers.</p>
        </header>
        <section class="board">${MISSIONS.map((m) => missionCard(m, logbook[m.id])).join('')}</section>
        <footer class="keys"><span><b>W A S D</b> fly</span><span><b>R F</b> throttle</span><span><b>G</b> flaps</span><span><b>B</b> brakes</span><span><b>Space</b> drop mail</span><span><b>C</b> view</span><span><b>H</b> all controls</span></footer>`);
    },
    help() {
      show('card-screen', `<div class="sheet-card"><h2>Flying the Pipit</h2>${controlsTable()}
        <p class="tip">Rotate at 55 kt. Approach at 60 kt with landing flaps, two white and two red on the slope lamps, and flare just above the runway: under 260 fpm is a smooth landing.</p>
        <div class="buttons"><button data-do="closeHelp">Back</button></div></div>`);
    },
    pause(mission) {
      show('card-screen', `<div class="sheet-card"><p class="eyebrow">Mission ${mission.number} · ${mission.kind}</p><h2>Paused</h2>
        <p class="tip">${mission.brief}</p>${controlsTable()}
        <div class="buttons"><button data-do="resume" class="primary">Resume</button><button data-do="restart">Restart</button><button data-do="hangar">Hangar</button></div></div>`);
    },
    debrief(run, improved, nextMission) {
      const t = run.touchdown;
      const landing = t ? `<div class="landing"><span class="grade">${t.name}</span>
        <span><b>${t.sinkFpm}</b> fpm sink</span><span><b>${t.offset.toFixed(1)} m</b> off centreline</span><span><b>${t.speedKt} kt</b> at touchdown</span><span><b>${t.pastThreshold} m</b> past the threshold</span></div>` : '';
      const toGold = run.mission.medals[0] - run.score;
      show('card-screen aside', `<div class="sheet-card wide"><p class="eyebrow">Mission ${run.mission.number} · ${run.mission.title}</p>
        <div class="result"><div><h2>${t ? 'Down and stopped' : 'Course complete'}</h2>
          <p class="tip">${run.medal ? `${run.medal} medal` : 'No medal this time'}${improved ? ' · new best in the logbook' : ''}${toGold > 0 ? ` · ${toGold} short of gold` : ''}</p></div>
          ${medalBadge(run.medal, 'big')}<div class="total"><small>SCORE</small>${run.score}</div></div>
        ${landing}${scoreSheet(run)}
        <div class="buttons">${nextMission ? `<button data-do="fly" data-mission="${nextMission.id}" class="primary">Next: ${nextMission.title}</button>` : ''}<button data-do="restart">Fly it again</button><button data-do="hangar">Hangar</button></div></div>`);
    },
    crash(run, crash) {
      const words = describeCrash(crash);
      const done = [];
      if (run.rings.length) done.push(`${run.lines.filter((l) => l.detail === 'clean').length} of ${run.rings.length} rings clean`);
      if (run.drops.length) done.push(`${run.drops.filter((d) => d.result).length} of ${run.drops.length} villages served`);
      done.push(`${Math.floor(run.clock / 60)}:${String(Math.floor(run.clock % 60)).padStart(2, '0')} in the air`);
      show('card-screen aside crashed', `<div class="sheet-card"><p class="eyebrow">Mission ${run.mission.number} · ${run.mission.title}</p>
        <h2>${words.title}</h2><p class="tip">${escapeHtml(words.detail)}</p>
        <p class="tally">${done.map((d) => `<span>${d}</span>`).join('')}</p>
        <div class="buttons"><button data-do="restart" class="primary">Try again</button><button data-do="hangar">Hangar</button></div></div>`);
    },
  };
}
