// Run: node supabase/functions/tiktok-followers/check.mjs
import assert from "node:assert";
import { parseFollowers } from "./index.js";

assert.equal(parseFollowers('<script>{"user":{},"stats":{"followerCount":192600,"heartCount":1}}</script>'), 192600);
assert.equal(parseFollowers('"stats":{"followerCount":0}'), 0);
assert.equal(parseFollowers("<html>login</html>"), null);
assert.equal(parseFollowers(""), null);
console.log("tiktok-followers: all checks passed");
