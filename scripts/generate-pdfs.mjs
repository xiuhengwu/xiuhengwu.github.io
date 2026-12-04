import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import puppeteer from "puppeteer-core";

const SITE_DIR = path.resolve("_site");
const ARTICLES_DIR = path.join(SITE_DIR, "articles");
const CACHE_DIR = path.resolve(".cache/pdf-cache");
const HASH_FILE = path.join(CACHE_DIR, "hashes.json");

const MIME_TYPES = {
	".html": "text/html; charset=utf-8",
	".css": "text/css; charset=utf-8",
	".js": "application/javascript; charset=utf-8",
	".webp": "image/webp",
	".png": "image/png",
	".jpg": "image/jpeg",
	".jpeg": "image/jpeg",
	".gif": "image/gif",
	".svg": "image/svg+xml",
	".woff2": "font/woff2",
	".mp3": "audio/mpeg",
	".mp4": "video/mp4",
	".pdf": "application/pdf",
};

function findChrome() {
	if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) {
		return process.env.CHROME_PATH;
	}
	for (const cmd of ["google-chrome", "chromium", "chromium-browser"]) {
		try {
			const resolved = execFileSync("which", [cmd], { encoding: "utf8" }).trim();
			if (resolved) return resolved;
		} catch {
			// continue searching
		}
	}
	return null;
}

function hasGs() {
	try {
		execFileSync("gs", ["--version"], { stdio: "ignore" });
		return true;
	} catch {
		return false;
	}
}

function compressPdf(filePath) {
	const tmpPath = `${filePath}.tmp.pdf`;
	try {
		execFileSync(
			"gs",
			[
				"-sDEVICE=pdfwrite",
				"-dCompatibilityLevel=1.4",
				"-dPDFSETTINGS=/ebook",
				"-dNOPAUSE",
				"-dQUIET",
				"-dBATCH",
				`-sOutputFile=${tmpPath}`,
				filePath,
			],
			{ stdio: "ignore" }
		);
		if (fs.existsSync(tmpPath)) {
			const before = fs.statSync(filePath).size;
			const after = fs.statSync(tmpPath).size;
			if (after > 0 && after < before) {
				fs.renameSync(tmpPath, filePath);
				return;
			}
			fs.unlinkSync(tmpPath);
		}
	} catch {
		if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
	}
}

function collectSortedFiles(dir) {
	const out = [];
	for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
		const full = path.join(dir, entry.name);
		if (entry.isDirectory()) {
			out.push(...collectSortedFiles(full));
		} else {
			out.push(full);
		}
	}
	return out.sort();
}

function computeArticleHash(articleDir) {
	const hash = crypto.createHash("sha256");
	const files = collectSortedFiles(articleDir);
	for (const file of files) {
		if (file.endsWith("article.pdf") || file.endsWith(".thumb.webp")) continue;
		const rel = path.relative(articleDir, file);
		hash.update(rel);
		hash.update(fs.readFileSync(file));
	}
	return hash.digest("hex");
}

function startStaticServer() {
	return new Promise((resolve) => {
		const server = http.createServer((req, res) => {
			const urlPath = decodeURIComponent((req.url || "/").split("?")[0]);
			let filePath = path.join(SITE_DIR, urlPath);
			if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
				filePath = path.join(filePath, "index.html");
			}
			if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
				res.writeHead(404);
				res.end("Not found");
				return;
			}
			const ext = path.extname(filePath).toLowerCase();
			res.writeHead(200, { "Content-Type": MIME_TYPES[ext] || "application/octet-stream" });
			fs.createReadStream(filePath).pipe(res);
		});
		server.listen(0, "127.0.0.1", () => {
			const { port } = server.address();
			resolve({ server, port });
		});
	});
}

async function run() {
	if (!fs.existsSync(ARTICLES_DIR)) return;

	fs.mkdirSync(CACHE_DIR, { recursive: true });
	let prevHashes = {};
	if (fs.existsSync(HASH_FILE)) {
		try {
			prevHashes = JSON.parse(fs.readFileSync(HASH_FILE, "utf8"));
		} catch {
			prevHashes = {};
		}
	}

	const slugs = fs
		.readdirSync(ARTICLES_DIR, { withFileTypes: true })
		.filter((d) => d.isDirectory() && fs.existsSync(path.join(ARTICLES_DIR, d.name, "index.html")))
		.map((d) => d.name);

	if (!slugs.length) return;

	const toGenerate = [];
	const nextHashes = { ...prevHashes };

	for (const slug of slugs) {
		const articleDir = path.join(ARTICLES_DIR, slug);
		const outPath = path.join(articleDir, "article.pdf");
		const cachedPdf = path.join(CACHE_DIR, `${slug}.pdf`);
		const hash = computeArticleHash(articleDir);

		if (prevHashes[slug] === hash && fs.existsSync(cachedPdf)) {
			fs.copyFileSync(cachedPdf, outPath);
			const kb = (fs.statSync(outPath).size / 1024).toFixed(1);
			console.log(`[pdf] Cached    articles/${slug}/article.pdf (${kb} KB)`);
		} else {
			toGenerate.push({ slug, hash, outPath, cachedPdf });
		}
	}

	if (toGenerate.length === 0) return;

	const chromePath = findChrome();
	if (!chromePath) {
		console.warn("[pdf] No Chrome/Chromium binary found; skipping PDF generation.");
		return;
	}

	const { server, port } = await startStaticServer();
	const browser = await puppeteer.launch({
		executablePath: chromePath,
		headless: true,
		args: ["--no-sandbox", "--disable-setuid-sandbox"],
	});

	try {
		const page = await browser.newPage();
		for (const { slug, hash, outPath, cachedPdf } of toGenerate) {
			const url = `http://127.0.0.1:${port}/articles/${slug}/`;

			await page.goto(url, { waitUntil: "networkidle0" });
			await page.evaluate(async () => {
				document.querySelectorAll("img.lazy-img[data-src]").forEach((img) => {
					img.src = img.dataset.src;
					img.removeAttribute("data-src");
					img.classList.add("loaded");
				});
				await Promise.all(
					Array.from(document.images).map((img) =>
						img.complete
							? null
							: new Promise((resolve) => {
									img.onload = resolve;
									img.onerror = resolve;
							  })
					)
				);
			});

			await page.pdf({
				path: outPath,
				format: "A4",
				printBackground: true,
				margin: { top: "15mm", right: "15mm", bottom: "15mm", left: "15mm" },
			});
			if (hasGs()) {
				compressPdf(outPath);
			}
			fs.copyFileSync(outPath, cachedPdf);
			nextHashes[slug] = hash;
			const kb = (fs.statSync(outPath).size / 1024).toFixed(1);
			console.log(`[pdf] Generated articles/${slug}/article.pdf (${kb} KB)`);
		}
		fs.writeFileSync(HASH_FILE, JSON.stringify(nextHashes, null, 2));
	} finally {
		await browser.close();
		server.close();
	}
}

run();
