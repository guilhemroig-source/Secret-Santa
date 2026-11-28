// Logique de tirage, sans dépendance au DOM (testable avec Node).
(function (root) {
  "use strict";

  function shuffle(arr, rng) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  /**
   * Tire au sort qui offre à qui.
   * @param {string[]} people  identifiants des participants
   * @param {Array<[string,string]>} exclusions paires [donneur, receveur] interdites
   * @param {{symmetric?: boolean, rng?: () => number}} opts
   *   symmetric : une exclusion A–B interdit aussi B → A (par défaut true)
   * @returns {Object<string,string>|null} map donneur → receveur, ou null si impossible
   */
  function draw(people, exclusions = [], opts = {}) {
    const rng = opts.rng || Math.random;
    const symmetric = opts.symmetric !== false;
    if (people.length < 2) return null;

    const forbidden = new Set();
    for (const [a, b] of exclusions) {
      forbidden.add(a + "\u0000" + b);
      if (symmetric) forbidden.add(b + "\u0000" + a);
    }
    const allowed = (g, r) => g !== r && !forbidden.has(g + "\u0000" + r);

    // Les donneurs les plus contraints en premier : le retour arrière reste rapide.
    const givers = shuffle(people, rng).sort(
      (x, y) =>
        people.filter((p) => allowed(x, p)).length -
        people.filter((p) => allowed(y, p)).length
    );

    const result = {};
    const taken = new Set();
    let steps = 0;

    function solve(i) {
      if (i === givers.length) return true;
      if (++steps > 200000) return false;
      const g = givers[i];
      for (const r of shuffle(people, rng)) {
        if (taken.has(r) || !allowed(g, r)) continue;
        result[g] = r;
        taken.add(r);
        if (solve(i + 1)) return true;
        taken.delete(r);
        delete result[g];
      }
      return false;
    }

    return solve(0) ? result : null;
  }

  const api = { draw, shuffle };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.SecretSantaDraw = api;
})(this);
