// Run: node supabase/functions/tiktok-followers/check.mjs
import assert from "node:assert";
import fs from "node:fs";
import { parseAvatar, parseBio, parseCaptions, parseFollowers, tierFor } from "./index.js";

assert.equal(parseFollowers('<script>{"user":{},"stats":{"followerCount":192600,"heartCount":1}}</script>'), 192600);
assert.equal(parseFollowers('"stats":{"followerCount":0}'), 0);
assert.equal(parseFollowers("<html>login</html>"), null);
assert.equal(parseFollowers(""), null);
assert.deepEqual([9_999, 10_000, 49_999, 50_000, 99_999, 100_000, 999_999, 1_000_000].map(tierFor), ["Nano", "Micro", "Micro", "Mid", "Mid", "Macro", "Macro", "Mega"]);
assert.equal(tierFor(null), null);
const embed = '{"userInfo":{"id":"1","avatarThumbUrl":"https:\u002F\u002Fp16-common-sign.tiktokcdn.com\u002Fa~c:100:100.jpeg?x-expires=1\u0026x-signature=z","uniqueId":"mj","followerCount":207600},"videoList":[{"coverUrl":"https://evil.example/x.jpg"}]}';
assert.equal(parseAvatar(embed), "https://p16-common-sign.tiktokcdn.com/a~c:100:100.jpeg?x-expires=1&x-signature=z");
assert.equal(parseFollowers(embed), 207600);
assert.equal(parseAvatar('{"userInfo":{"avatarThumbUrl":"https://evil.example/a.jpg"}}'), null);
assert.equal(parseAvatar('{"userInfo":{"avatarThumbUrl":"javascript:alert(1)"}}'), null);
assert.equal(parseAvatar("<html>Please wait...</html>"), null);
const profile = String.raw`{"userInfo":{"id":"1","signature":"Mom of 2 🍳 easy \"recipes\"","followerCount":5},"videoList":[{"desc":"Adobo in 10 mins #food #recipe"},{"desc":""},{"desc":"Ulam ideas #pinoyfood"}]}`;
assert.equal(parseBio(profile), 'Mom of 2 \u{1F373} easy "recipes"');
assert.equal(parseCaptions(profile), "Adobo in 10 mins #food #recipe\nUlam ideas #pinoyfood");
assert.equal(parseBio('{"userInfo":{"signature":"  "}}'), null);
assert.equal(parseBio("<html>Please wait...</html>"), null);
assert.equal(parseCaptions("<html>Please wait...</html>"), null);
assert.equal(parseCaptions('{"desc":"' + "a".repeat(3000) + '"}').length, 2000);
// A real embed page saved while building this, when present.
const saved = process.argv[2] && fs.existsSync(process.argv[2]) ? fs.readFileSync(process.argv[2], "utf8") : "";
if (saved) assert(parseAvatar(saved)?.startsWith("https://") && parseFollowers(saved) > 0 && parseBio(saved) && parseCaptions(saved), "real embed page not parsed");
console.log("tiktok-followers: all checks passed");
