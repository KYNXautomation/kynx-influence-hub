// Run: node supabase/functions/tiktok-followers/check.mjs
import assert from "node:assert";
import { parseFollowers, tierFor } from "./index.js";

assert.equal(parseFollowers('<script>{"user":{},"stats":{"followerCount":192600,"heartCount":1}}</script>'), 192600);
assert.equal(parseFollowers('"stats":{"followerCount":0}'), 0);
assert.equal(parseFollowers("<html>login</html>"), null);
assert.equal(parseFollowers(""), null);
assert.deepEqual([9_999, 10_000, 49_999, 50_000, 99_999, 100_000, 999_999, 1_000_000].map(tierFor), ["Nano", "Micro", "Micro", "Mid", "Mid", "Macro", "Macro", "Mega"]);
assert.equal(tierFor(null), null);
console.log("tiktok-followers: all checks passed");
