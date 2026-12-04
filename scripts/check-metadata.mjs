import fs from "node:fs";
import path from "node:path";
import readline from "node:readline/promises";

const PAGES_DIR = path.resolve("pages");
const ARTICLES_DIR = path.resolve("content/articles");
const TOOLS_META_PATH = path.resolve("_data/toolsMeta.json");

function findMissingTools() {
	if (!fs.existsSync(PAGES_DIR)) return [];
	const meta = fs.existsSync(TOOLS_META_PATH)
		? JSON.parse(fs.readFileSync(TOOLS_META_PATH, "utf8"))
		: {};

	return fs
		.readdirSync(PAGES_DIR, { withFileTypes: true })
		.filter((d) => d.isDirectory() && !d.name.startsWith("_"))
		.map((d) => d.name)
		.filter((slug) => !meta[slug] || !meta[slug].title);
}

function findMissingArticles() {
	if (!fs.existsSync(ARTICLES_DIR)) return [];
	const missing = [];

	for (const entry of fs.readdirSync(ARTICLES_DIR, { withFileTypes: true })) {
		if (!entry.isDirectory()) continue;
		const mdPath = path.join(ARTICLES_DIR, entry.name, "index.md");
		if (!fs.existsSync(mdPath)) continue;

		const raw = fs.readFileSync(mdPath, "utf8");
		const fmMatch = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
		const fm = fmMatch ? fmMatch[1] : "";
		const hasTitle = /^title:\s*.+/m.test(fm);
		const hasDate = /^date:\s*.+/m.test(fm);
		if (!fmMatch || !hasTitle || !hasDate) {
			missing.push({ slug: entry.name, mdPath, hasTitle, hasDate, hasFm: Boolean(fmMatch) });
		}
	}
	return missing;
}

async function run() {
	const missingTools = findMissingTools();
	const missingArticles = findMissingArticles();

	if (missingTools.length === 0 && missingArticles.length === 0) {
		return;
	}

	if (!process.stdin.isTTY || process.env.CI) {
		if (missingTools.length) {
			console.warn(`[meta] Tools without metadata in _data/toolsMeta.json: ${missingTools.join(", ")}`);
		}
		if (missingArticles.length) {
			console.warn(`[meta] Articles missing title/date frontmatter: ${missingArticles.map((a) => a.slug).join(", ")}`);
		}
		return;
	}

	const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
	try {
		if (missingTools.length > 0) {
			const meta = fs.existsSync(TOOLS_META_PATH)
				? JSON.parse(fs.readFileSync(TOOLS_META_PATH, "utf8"))
				: {};

			for (const slug of missingTools) {
				console.log(`\n[meta] Neues Tool ohne Metadaten erkannt: pages/${slug}`);
				const title = (await rl.question(`  Titel [${slug}]: `)).trim() || slug;
				const date = (await rl.question("  Erstelldatum (YYYY-MM-DD, optional): ")).trim();
				const description = (await rl.question("  Beschreibung (optional): ")).trim();
				const pinnedAns = (await rl.question("  Auf Startseite anpinnen? (y/N): ")).trim().toLowerCase();
				meta[slug] = {
					title,
					date,
					description,
					pinned: pinnedAns === "y" || pinnedAns === "j" || pinnedAns === "ja" || pinnedAns === "yes",
				};
			}
			fs.writeFileSync(TOOLS_META_PATH, JSON.stringify(meta, null, "\t") + "\n");
			console.log("[meta] _data/toolsMeta.json aktualisiert.");
		}

		for (const art of missingArticles) {
			console.log(`\n[meta] Artikel ohne vollständige Metadaten erkannt: content/articles/${art.slug}`);
			const title = (await rl.question(`  Titel [${art.slug}]: `)).trim() || art.slug;
			const today = new Date().toISOString().slice(0, 10);
			const date = (await rl.question(`  Datum (YYYY-MM-DD) [${today}]: `)).trim() || today;
			const raw = fs.readFileSync(art.mdPath, "utf8");
			const body = art.hasFm ? raw.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, "") : raw;
			const next = `---\ntitle: "${title.replace(/"/g, '\\"')}"\ndate: ${date}\n---\n${body}`;
			fs.writeFileSync(art.mdPath, next);
			console.log(`[meta] Frontmatter in content/articles/${art.slug}/index.md aktualisiert.`);
		}
	} finally {
		rl.close();
	}
}

run();
