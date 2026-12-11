import test from "node:test";
import assert from "node:assert/strict";
import { Store } from "../src/store";
import { makeRole, listRoles, chooseRole, roleStatus } from "../src/commands";

test("rol maken, lijst, kiezen, status per server", () => {
  const s = new Store();
  assert.match(listRoles(s, "g1"), /nog geen/);
  assert.match(makeRole(s, "g1", "VIP", 5, "r1"), /aangemaakt/);
  assert.match(makeRole(s, "g1", "vip", 5, "r1"), /bestaat al/);
  assert.match(makeRole(s, "g1", "X", 0.1, "r2"), /Ongeldig/);
  assert.match(listRoles(s, "g1"), /VIP.*EUR 5\.00/);
  assert.match(listRoles(s, "g2"), /nog geen/);
  assert.match(chooseRole(s, "g1", "u1", "nope"), /bestaat niet/);
  assert.match(roleStatus(s, "g1", "u1"), /geen betaalde rol/);
  assert.match(chooseRole(s, "g1", "u1", "vip"), /niet gekoppeld/);
  assert.match(roleStatus(s, "g1", "u1"), /VIP.*nog niet betaald/);
  const id = s.plans()[0].id;
  s.upsertMember({ discordId: "u1", customerId: "c", planId: id });
  assert.match(roleStatus(s, "g1", "u1"), /actieve.*VIP/);
});
