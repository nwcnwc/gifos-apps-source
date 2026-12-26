// Whose row does everybody go by? The owner's. One file for every app: build.mjs packs it as leader.js.
//
//   row.host = GifosLeader.mark(owner)        in every row I write: am I the app's owner (gifos.info().owner)?
//   GifosLeader.pick(rows, myId, owner)       of the rows of those who are here, the one that counts, or null.
//
// Only the owner's own copy knows that it is the owner. If it does not say so in its row, the others can only guess (the lowest
// id), and with a lower id than the owner's a friend keeps looking at his own row for ever. Write your row again when "owner"
// changes: the app may be handed on.
(function (root) {
  'use strict';
  root.GifosLeader = {
    mark: function (owner) { return owner ? 1 : 0; },
    pick: function (rows, myId, owner) {
      var best = null, r, i;
      for (i = 0; i < (rows || []).length; i++) {
        r = rows[i];
        if (!r || !r.id) continue;
        if (owner && r.id === myId) return r;
        if (!best || (r.host ? 1 : 0) > (best.host ? 1 : 0) || ((r.host ? 1 : 0) === (best.host ? 1 : 0) && r.id < best.id)) best = r;
      }
      return best;
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
