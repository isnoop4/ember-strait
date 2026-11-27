// The three villages that take mail, and the lighthouse. Each village sits on a small levelled terrace
// by the shore, with a painted drop target on its square.

export const VILLAGES = [
  { id: 'saltmarsh', name: 'Saltmarsh', x: 1890, z: 1990, elevation: 8, seed: 11 },
  { id: 'kelp', name: 'Kelp Landing', x: 3410, z: -2070, elevation: 9, seed: 23 },
  { id: 'ashfall', name: 'Ashfall', x: -1750, z: -2670, elevation: 10, seed: 37 },
];

export const VILLAGE_TERRACE = { inner: 80, outer: 170 };
export const DROP_TARGET = { bullseye: 9, inner: 22, outer: 38 };

export const LIGHTHOUSE = { name: 'Lantern Rock Light', x: -350, z: -2350, height: 34 };

export const villageById = (id) => VILLAGES.find((v) => v.id === id);
