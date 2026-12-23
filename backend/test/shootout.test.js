const { test } = require("node:test");
const assert = require("node:assert/strict");
const { shootoutState } = require("../utils/shootout");

test("either starting order stops on a decisive hit or miss, but a possible tie stays live", () => {
  for (const first of ["A", "B"]) {
    const second = first === "A" ? "B" : "A";
    const state = results => shootoutState([...results].map((result, index) => ({
      team: index % 2 ? second : first, scored: result === "1",
    })));
    assert.equal(state("10101").winner, null);
    assert.equal(state("101010").winner, first);
    assert.equal(state("101110").winner, null);
    assert.equal(state("1011101").winner, first);
    assert.equal(state("010101").winner, second);
    assert.equal(state("1111111111").winner, null);
    assert.equal(state("11111111111").winner, null);
    assert.equal(state("111111111110").winner, first);
  }
});
