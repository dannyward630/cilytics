import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

test("runs the collector CLI from a checkout path with spaces", (t) => {
	const dir = mkdtempSync(join(tmpdir(), "cilytics cli "));
	t.after(() => rmSync(dir, { recursive: true, force: true }));
	const script = join(dir, "scripts", "collect.mjs");
	mkdirSync(join(dir, "scripts"));
	mkdirSync(join(dir, "site"));
	copyFileSync(new URL("./collect.mjs", import.meta.url), script);
	copyFileSync(new URL("../site/scan.mjs", import.meta.url), join(dir, "site", "scan.mjs"));
	const output = join(dir, "snapshot.json");
	const history = join(dir, "history.json");
	const mock = `globalThis.fetch = async (url) => {
		const { pathname } = new URL(url);
		if (pathname === "/users/fixture") return Response.json({ type: "Organization" });
		if (pathname === "/orgs/fixture/repos") return Response.json([]);
		return new Response("Unexpected request: " + pathname, { status: 400 });
	};`;
	const result = spawnSync(process.execPath, [
		"--import", `data:text/javascript,${encodeURIComponent(mock)}`,
		script, "--out", output, "--history", history,
	], {
		encoding: "utf8",
		env: { ...process.env, CILYTICS_ORG: "fixture", GITHUB_TOKEN: "" },
		timeout: 5000,
	});
	assert.ifError(result.error);
	assert.equal(result.status, 0, result.stderr);
	const snapshot = JSON.parse(readFileSync(output, "utf8"));
	assert.equal(snapshot.org, "fixture");
	assert.deepEqual(snapshot.repos, []);
	assert.equal(JSON.parse(readFileSync(history, "utf8"))[0].at, snapshot.generatedAt);
});
