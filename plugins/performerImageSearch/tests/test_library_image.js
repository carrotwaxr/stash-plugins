/**
 * "Set as Performer Image": use an image already in Stash as a performer's image.
 * Run with: node plugins/performerImageSearch/tests/test_library_image.js
 */
const assert = require("assert");
const { loadPlugin } = require("./harness");

const tests = [];
const test = (name, fn) => tests.push([name, fn]);

const FILES = ["performer-image-search.js", "performer-image-library.js"];
const plain = (v) => JSON.parse(JSON.stringify(v)); // vm objects have other prototypes

function load(options = {}) {
  const patches = [];
  const patch = {
    before: (name, fn) => patches.push({ kind: "before", name, fn }),
    after: (name, fn) => patches.push({ kind: "after", name, fn }),
  };
  const React = {
    Fragment: "fragment",
    createElement: (type, props, ...children) => ({ type, props, children }),
  };
  const p = loadPlugin({ files: FILES, pluginApi: { React, patch }, ...options });
  const find = (kind, name) => patches.find((x) => x.kind === kind && x.name === name);
  return { p, patches, find };
}

const performer = (id, name) => ({
  id, name, disambiguation: "", alias_list: [], birthdate: null, death_date: null,
  image_path: `/performer/${id}/image`,
});
const imageFile = { __typename: "ImageFile", width: 800, height: 1200, size: 2048 };
const answer = (image, pagePerformer) => ({
  PerformerImageTarget: { data: { findImage: image, findPerformer: pagePerformer } },
});

test("image lists get the operation, after the ones the page already passes", () => {
  const { find } = load();
  const existing = { text: "Set Cover" };
  const ref = {};
  const [props, second] = find("before", "FilteredImageList").fn({ view: "v", extraOperations: [existing] }, ref);
  assert.strictEqual(second, ref, "other arguments pass through");
  assert.strictEqual(props.view, "v");
  assert.strictEqual(props.extraOperations[0], existing);
  assert.strictEqual(props.extraOperations.length, 2);
  assert.match(props.extraOperations[1].text, /Performer Image/);
});

test("the operation is added when the page passes none, and props are not mutated", () => {
  const { find } = load();
  const input = {};
  const [props] = find("before", "FilteredImageList").fn(input);
  assert.strictEqual(props.extraOperations.length, 1);
  assert.deepStrictEqual(input, {});
});

test("the operation shows only when exactly one image is selected", () => {
  const { p } = load();
  const { isDisplayed } = p.library.operation;
  assert.strictEqual(isDisplayed({}, {}, new Set()), false);
  assert.strictEqual(isDisplayed({}, {}, new Set(["1"])), true);
  assert.strictEqual(isDisplayed({}, {}, new Set(["1", "2"])), false);
});

test("choosing it opens the dialog for the selected image and the page's performer", async () => {
  for (const [pathname, performerId] of [["/performers/6/images", "6"], ["/galleries/3", null]]) {
    const { p } = load({ pathname });
    const opened = [];
    p.library.addHost((t) => opened.push(t));
    await p.library.operation.onClick({}, {}, new Set(["42"]));
    assert.deepStrictEqual(plain(opened), [{ imageId: "42", performerId }]);
  }
});

test("an unmounted list no longer receives the dialog", async () => {
  const { p } = load();
  const first = [];
  const second = [];
  p.library.addHost((t) => first.push(t));
  const removeSecond = p.library.addHost((t) => second.push(t));
  removeSecond();
  await p.library.operation.onClick({}, {}, new Set(["1"]));
  assert.strictEqual(first.length, 1);
  assert.strictEqual(second.length, 0);
});

test("on a performer page that performer is preselected, even among several", async () => {
  const image = { id: "42", visual_files: [imageFile], performers: [performer("5", "Ann Example"), performer("6", "Bea Example")] };
  const { p } = load({ fetchResponses: answer(image, performer("6", "Bea Example")) });
  const target = await p.library.loadTarget("42", "6");
  assert.strictEqual(target.selected.id, "6");
  assert.deepStrictEqual(plain(p.fetchCalls[0].variables), { imageId: "42", performerId: "6", onPage: true });
});

test("elsewhere the only tagged performer is preselected; several or none are left to choose", async () => {
  const run = async (performers) => {
    const { p } = load({ fetchResponses: answer({ id: "42", visual_files: [imageFile], performers }) });
    return p.library.loadTarget("42", null);
  };
  const ann = performer("5", "Ann Example");
  assert.strictEqual((await run([ann])).selected.id, "5");
  assert.strictEqual((await run([ann, performer("6", "Bea Example")])).selected, null);
  assert.strictEqual((await run([])).selected, null);
});

test("a missing image is refused with a reason", async () => {
  const gone = load({ fetchResponses: answer(null) });
  await assert.rejects(gone.p.library.loadTarget("42", null), /not found/i);
});

test("a GIF, which Stash stores as a VideoFile, is allowed", async () => {
  const gif = { __typename: "VideoFile", width: 10, height: 20, size: 1024 };
  const { p } = load({
    fetchResponses: answer({ id: "42", visual_files: [gif], performers: [] }),
    imageResponse: { type: "image/gif", bytes: "abc" },
  });
  const target = await p.library.loadTarget("42", null);
  assert.strictEqual(p.library.describeFile(target.file), "10 × 20, 1 KB");
  assert.match(p.fetchCalls[0].body.query, /on VideoFile \{ width height size \}/);
  assert.match(await p.library.readImage("42"), /^data:image\/gif;/);
});

test("the file is read from this Stash, under its base path, as a data URL", async () => {
  const { p } = load({ base: "/stash/", imageResponse: { type: "image/png", bytes: "abc" } });
  const data = await p.library.readImage("42");
  assert.strictEqual(data, "data:image/png;base64,YWJj");
  assert.strictEqual(p.fetchCalls[0].url, "/stash/image/42/image");
});

test("a failed read, a login page, a video or an empty file is never used as an image", async () => {
  const cases = [
    [{ ok: false, status: 404 }, /404/],
    [{ type: "text/html; charset=utf-8" }, /text\/html/],
    [{ type: "video/mp4" }, /video\/mp4/],
    [{ bytes: "" }, /empty/i],
  ];
  for (const [imageResponse, reason] of cases) {
    const { p } = load({ imageResponse });
    await assert.rejects(p.library.readImage("42"), reason);
  }
});

test("an image format the server has no type for still works", async () => {
  const { p } = load({ imageResponse: { type: "application/octet-stream", bytes: "abc" } });
  assert.strictEqual(await p.library.readImage("42"), "data:application/octet-stream;base64,YWJj");
});

test("file details read as dimensions and size", () => {
  const { p } = load();
  assert.strictEqual(p.library.describeFile(imageFile), "800 × 1200, 2 KB");
  assert.strictEqual(p.library.describeFile({ width: 10, height: 20, size: 5.5 * 1024 * 1024 }), "10 × 20, 5.5 MB");
  assert.strictEqual(p.library.describeFile(undefined), "");
});

test("list and image page render what Stash rendered, plus ours", () => {
  const { find } = load();
  for (const name of ["FilteredImageList", "ImageDetailPanel"]) {
    const original = { stash: true };
    const out = find("after", name).fn({ image: { id: "42" } }, undefined, original);
    assert.strictEqual(out.children[0], original, name);
    assert.strictEqual(out.children.length, 2, name);
  }
});

test("a Stash without component patching still loads the plugin", () => {
  const p = loadPlugin({ files: FILES });
  assert.strictEqual(typeof p.exports.placeSearchButton, "function");
  assert.strictEqual(p.logs.error.length, 0);
});

(async () => {
  let failed = 0;
  for (const [name, fn] of tests) {
    try {
      await fn();
      console.log("ok -", name);
    } catch (e) {
      failed++;
      console.log("FAIL -", name, "\n   ", e.message);
    }
  }
  console.log(`${tests.length - failed}/${tests.length} passed`);
  process.exit(failed ? 1 : 0);
})();
