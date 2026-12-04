import { execFileSync } from "node:child_process";
import readline from "node:readline/promises";

function git(args, options = {}) {
	return execFileSync("git", args, { encoding: "utf8", ...options }).trim();
}

function buildCommitMessage(statusLines) {
	const counts = { added: 0, modified: 0, deleted: 0 };
	const areas = new Set();

	for (const line of statusLines) {
		const code = line.slice(0, 2);
		const file = line.slice(3).trim().replace(/^"|"$/g, "");
		if (code.includes("D")) counts.deleted++;
		else if (code.includes("A") || code === "??") counts.added++;
		else counts.modified++;

		const parts = file.split("/");
		if (parts[0] === "content" && parts[1] === "articles" && parts[2]) {
			areas.add(`articles/${parts[2]}`);
		} else if (parts[0] === "pages" && parts[1]) {
			areas.add(`pages/${parts[1]}`);
		} else if (parts[0]) {
			areas.add(parts[0]);
		}
	}

	const areaList = Array.from(areas).slice(0, 4).join(", ");
	const suffix = areas.size > 4 ? ", ..." : "";
	const actions = [];
	if (counts.added) actions.push(`add ${counts.added}`);
	if (counts.modified) actions.push(`update ${counts.modified}`);
	if (counts.deleted) actions.push(`remove ${counts.deleted}`);

	return `Update site (${actions.join(", ")}${areaList ? `: ${areaList}${suffix}` : ""})`;
}

async function checkDeployActionStatus() {
	try {
		const remoteUrl = git(["remote", "get-url", "origin"]);
		const match = remoteUrl.match(/github\.com[:/]([^/]+)\/([^/]+?)(?:\.git)?$/i);
		if (!match) return;
		const [, owner, repo] = match;

		const headers = { "User-Agent": "deploy-status-check", Accept: "application/vnd.github+json" };
		let res = await fetch(`https://api.github.com/repos/${owner}/${repo}/actions/runs?branch=gh-pages&per_page=1`, { headers });
		let data = res.ok ? await res.json() : null;
		let run = data?.workflow_runs?.[0];

		if (!run) {
			res = await fetch(`https://api.github.com/repos/${owner}/${repo}/actions/runs?per_page=1`, { headers });
			data = res.ok ? await res.json() : null;
			run = data?.workflow_runs?.[0];
		}

		if (!run) {
			console.log("[deploy] Noch kein GitHub-Actions-Run gefunden.");
			return;
		}

		if (run.status === "completed") {
			console.log(`[deploy] GitHub Action "${run.name}" (${run.head_branch}) bereits abgeschlossen: ${run.conclusion || "done"}`);
		} else {
			console.log(`[deploy] GitHub Action "${run.name}" (${run.head_branch}) läuft noch (Status: ${run.status})`);
		}
		console.log(`  URL: ${run.html_url}`);
	} catch (err) {
		console.warn(`[deploy] Konnte GitHub-Actions-Status nicht abrufen: ${err.message}`);
	}
}

async function run() {
	if (!process.stdin.isTTY) {
		await checkDeployActionStatus();
		return;
	}

	const statusRaw = git(["status", "--porcelain"]);
	const statusLines = statusRaw ? statusRaw.split(/\r?\n/).filter(Boolean) : [];

	let aheadCount = 0;
	try {
		aheadCount = Number(git(["rev-list", "--count", "@{u}..HEAD"])) || 0;
	} catch {
		aheadCount = 0;
	}

	if (statusLines.length === 0 && aheadCount === 0) {
		console.log("[deploy] Quellcode ist bereits aktuell auf dem Remote.");
		await checkDeployActionStatus();
		return;
	}

	const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
	try {
		if (statusLines.length > 0) {
			const msg = buildCommitMessage(statusLines);
			const ans = (await rl.question(`\n[deploy] Quellcode auch committen und pushen?\n  Commit: "${msg}"\n  Ausführen? (y/N): `)).trim().toLowerCase();
			if (ans === "y" || ans === "j" || ans === "ja" || ans === "yes") {
				execFileSync("git", ["add", "-A"], { stdio: "inherit" });
				execFileSync("git", ["commit", "-m", msg], { stdio: "inherit" });
				execFileSync("git", ["push"], { stdio: "inherit" });
			}
		} else if (aheadCount > 0) {
			const ans = (await rl.question(`\n[deploy] ${aheadCount} unpushte Commit(s) auf aktuellem Branch. Jetzt pushen? (y/N): `)).trim().toLowerCase();
			if (ans === "y" || ans === "j" || ans === "ja" || ans === "yes") {
				execFileSync("git", ["push"], { stdio: "inherit" });
			}
		}
	} finally {
		rl.close();
	}

	await checkDeployActionStatus();
}

run();
