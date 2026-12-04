import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { minify as minifyHtml } from "html-minifier-terser";
import { minify as minifyJs } from "terser";
import CleanCSS from "clean-css";
import sharp from "sharp";

const SITE_DIR = path.resolve("_site");
const ARTICLES_DIR = path.join(SITE_DIR, "articles");
const PAGES_DIR = path.join(SITE_DIR, "pages");
const cssMinifier = new CleanCSS({ level: 2 });

const IMAGE_EXTS = new Set([".webp", ".jpg", ".jpeg", ".png", ".avif", ".gif"]);
const AUDIO_EXTS = new Set([".mp3", ".m4a", ".ogg", ".wav"]);
const VIDEO_EXTS = new Set([".mp4", ".webm"]);
const MAX_THUMB_BYTES = 2048;

function hasFfmpeg() {
	try {
		execFileSync("ffmpeg", ["-version"], { stdio: "ignore" });
		return true;
	} catch {
		return false;
	}
}

function collectFiles(dir) {
	const files = [];
	for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
		const fullPath = path.join(dir, entry.name);
		if (entry.isDirectory()) {
			files.push(...collectFiles(fullPath));
		} else {
			files.push(fullPath);
		}
	}
	return files;
}

async function compressImage(file, ext) {
	const raw = fs.readFileSync(file);
	const img = sharp(raw, { animated: ext === ".webp" || ext === ".gif" });

	let pipeline;
	if (ext === ".webp") {
		pipeline = img.webp({ quality: 75, effort: 6, smartSubsample: true });
	} else if (ext === ".jpg" || ext === ".jpeg") {
		pipeline = img.jpeg({ quality: 78, mozjpeg: true, progressive: true });
	} else if (ext === ".png") {
		pipeline = img.png({ compressionLevel: 9, palette: true, quality: 80, effort: 10 });
	} else if (ext === ".avif") {
		pipeline = img.avif({ quality: 65, effort: 9 });
	} else if (ext === ".gif") {
		pipeline = img.gif({ effort: 10 });
	} else {
		return { before: raw.length, after: raw.length };
	}

	const out = await pipeline.toBuffer();
	if (out.length < raw.length) {
		fs.writeFileSync(file, out);
		return { before: raw.length, after: out.length };
	}
	return { before: raw.length, after: raw.length };
}

async function generateThumbnail(file) {
	const raw = fs.readFileSync(file);
	const thumbPath = file.replace(/\.[^.]+$/, ".thumb.webp");

	for (const width of [48, 32, 24, 16]) {
		for (const quality of [40, 25, 15, 5]) {
			const buf = await sharp(raw, { animated: false })
				.resize({ width, withoutEnlargement: true })
				.webp({ quality, effort: 6 })
				.toBuffer();
			if (buf.length <= MAX_THUMB_BYTES) {
				fs.writeFileSync(thumbPath, buf);
				return { thumbPath, size: buf.length };
			}
		}
	}

	const fallback = await sharp(raw, { animated: false })
		.resize({ width: 12, withoutEnlargement: true })
		.webp({ quality: 1, effort: 6 })
		.toBuffer();
	fs.writeFileSync(thumbPath, fallback);
	return { thumbPath, size: fallback.length };
}

function compressMedia(file, ext) {
	const before = fs.statSync(file).size;
	// Skip already tiny audio clips (< 16 KB)
	if (AUDIO_EXTS.has(ext) && before < 16384) {
		return { before, after: before };
	}

	const tmpFile = `${file}.tmp${ext}`;
	try {
		if (VIDEO_EXTS.has(ext)) {
			const args =
				ext === ".mp4"
					? ["-y", "-i", file, "-c:v", "libx264", "-crf", "28", "-preset", "slow", "-movflags", "+faststart", "-c:a", "aac", "-b:a", "96k", tmpFile]
					: ["-y", "-i", file, "-c:v", "libvpx-vp9", "-crf", "34", "-b:v", "0", "-c:a", "libopus", "-b:a", "64k", tmpFile];
			execFileSync("ffmpeg", args, { stdio: "ignore" });
		} else if (AUDIO_EXTS.has(ext)) {
			const args =
				ext === ".mp3"
					? ["-y", "-i", file, "-codec:a", "libmp3lame", "-b:a", "64k", "-ac", "1", tmpFile]
					: ["-y", "-i", file, "-b:a", "64k", tmpFile];
			execFileSync("ffmpeg", args, { stdio: "ignore" });
		}

		if (fs.existsSync(tmpFile)) {
			const after = fs.statSync(tmpFile).size;
			if (after > 0 && after < before) {
				fs.renameSync(tmpFile, file);
				return { before, after };
			}
			fs.unlinkSync(tmpFile);
		}
	} catch (err) {
		if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
		console.warn(`[minify:media] Skipped ${path.relative(SITE_DIR, file)}: ${err.message}`);
	}
	return { before, after: before };
}

function rewriteArticleImages(html, htmlFile) {
	const dir = path.dirname(htmlFile);
	// Ensure audio/video elements do not preload media over slow networks
	html = html.replace(/<(audio|video)\b((?:[^>"']|"[^"]*"|'[^']*')*)>/gi, (full, tag, attrs) => {
		if (/\bpreload\s*=/i.test(attrs)) return full;
		return `<${tag}${attrs} preload="none">`;
	});
	return html.replace(/<img\b((?:[^>"']|"[^"]*"|'[^']*')*)>/gi, (full, attrs) => {
		if (/data-src=/i.test(attrs)) return full;
		const srcMatch = attrs.match(/\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
		if (!srcMatch) return full;
		const origSrc = srcMatch[1] ?? srcMatch[2] ?? srcMatch[3];
		if (!origSrc || origSrc.startsWith("http") || origSrc.startsWith("data:") || origSrc.endsWith(".thumb.webp")) {
			return full;
		}

		const resolved = origSrc.startsWith("/")
			? path.join(SITE_DIR, origSrc)
			: path.resolve(dir, origSrc);
		const thumbFile = resolved.replace(/\.[^.]+$/, ".thumb.webp");
		if (!fs.existsSync(thumbFile)) return full;

		const thumbSrc = origSrc.replace(/\.[^.]+$/, ".thumb.webp");
		let newAttrs = attrs.replace(srcMatch[0], `src="${thumbSrc}" data-src="${origSrc}"`);
		if (/\bclass\s*=\s*"([^"]*)"/i.test(newAttrs)) {
			newAttrs = newAttrs.replace(/\bclass\s*=\s*"([^"]*)"/i, (_, cls) => `class="${cls} lazy-img"`);
		} else if (/\bclass\s*=\s*'([^']*)'/i.test(newAttrs)) {
			newAttrs = newAttrs.replace(/\bclass\s*=\s*'([^']*)'/i, (_, cls) => `class="${cls} lazy-img"`);
		} else {
			newAttrs += ' class="lazy-img"';
		}
		return `<img${newAttrs}>`;
	});
}

function injectToolHomeButton(html) {
	if (html.includes("data-tool-home-btn")) return html;
	const snippet = `<script data-tool-home-btn>(function(){var h=document.createElement("div");var s=h.attachShadow({mode:"open"});s.innerHTML='<style>a{position:fixed;bottom:16px;right:16px;z-index:2147483647;display:inline-flex;align-items:center;gap:6px;padding:8px 14px;border-radius:999px;background:rgba(24,24,27,0.84);color:#fff;font:600 13px/1 system-ui,sans-serif;text-decoration:none;border:1px solid rgba(255,255,255,0.16);box-shadow:0 2px 10px rgba(0,0,0,0.25);transition:background .15s,transform .15s}a:hover{background:#0f766e;transform:translateY(-1px)}@media print{a{display:none}}</style><a href="/" aria-label="Zurück zur Startseite" title="Zurück zur Startseite"><svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M2 7.5 8 2l6 5.5"/><path d="M4 6.5V14h8V6.5"/></svg>Home</a>';document.body.appendChild(h);})();</script>`;
	return /<\/body>/i.test(html) ? html.replace(/<\/body>/i, `${snippet}</body>`) : `${html}${snippet}`;
}

async function run() {
	if (!fs.existsSync(SITE_DIR)) {
		console.error("_site directory not found.");
		process.exit(1);
	}

	const ffmpegAvailable = hasFfmpeg();
	if (!ffmpegAvailable) {
		console.warn("[minify:media] ffmpeg not found; skipping audio/video compression.");
	}

	const files = collectFiles(SITE_DIR);
	let textBefore = 0;
	let textAfter = 0;
	let textCount = 0;
	let imgBefore = 0;
	let imgAfter = 0;
	let imgCount = 0;
	let thumbCount = 0;
	let maxThumbSize = 0;
	let mediaBefore = 0;
	let mediaAfter = 0;
	let mediaCount = 0;

	// Pass 1: compress images, generate <=2KB thumbnails for article images, and compress audio/video
	for (const file of files) {
		const ext = path.extname(file).toLowerCase();

		if (IMAGE_EXTS.has(ext) && !file.endsWith(".thumb.webp")) {
			try {
				const { before, after } = await compressImage(file, ext);
				imgBefore += before;
				imgAfter += after;
				imgCount++;

				if (file.startsWith(ARTICLES_DIR + path.sep)) {
					const { size } = await generateThumbnail(file);
					thumbCount++;
					if (size > maxThumbSize) maxThumbSize = size;
				}
			} catch (err) {
				console.warn(`[minify:img] Skipped ${path.relative(SITE_DIR, file)}: ${err.message}`);
			}
			continue;
		}

		if (ffmpegAvailable && (AUDIO_EXTS.has(ext) || VIDEO_EXTS.has(ext))) {
			const { before, after } = compressMedia(file, ext);
			mediaBefore += before;
			mediaAfter += after;
			mediaCount++;
		}
	}

	// Pass 2: rewrite article <img> tags to blur-up lazy thumbnails, then minify HTML/CSS/JS
	for (const file of files) {
		const ext = path.extname(file).toLowerCase();
		if (ext !== ".html" && ext !== ".js" && ext !== ".css") continue;

		let raw = fs.readFileSync(file, "utf8");
		const origLen = Buffer.byteLength(raw, "utf8");
		let mutated = false;

		if (ext === ".html" && file.startsWith(ARTICLES_DIR + path.sep) && file !== path.join(ARTICLES_DIR, "index.html")) {
			const updated = rewriteArticleImages(raw, file);
			if (updated !== raw) {
				raw = updated;
				mutated = true;
			}
		}
		if (ext === ".html" && file.startsWith(PAGES_DIR + path.sep)) {
			const updated = injectToolHomeButton(raw);
			if (updated !== raw) {
				raw = updated;
				mutated = true;
			}
		}

		let out = raw;
		try {
			if (ext === ".html") {
				out = await minifyHtml(raw, {
					collapseWhitespace: true,
					removeComments: true,
					removeRedundantAttributes: true,
					removeScriptTypeAttributes: true,
					removeStyleLinkTypeAttributes: true,
					useShortDoctype: true,
					minifyCSS: true,
					minifyJS: {
						compress: { passes: 2 },
						mangle: true,
					},
				});
			} else if (ext === ".css") {
				const res = cssMinifier.minify(raw);
				if (res.errors.length === 0 && res.styles) {
					out = res.styles;
				}
			} else if (ext === ".js" && !file.endsWith(".min.js")) {
				const res = await minifyJs(raw, {
					compress: { passes: 2 },
					mangle: true,
					format: { comments: false },
				});
				if (res.code) {
					out = res.code;
				}
			}
		} catch (err) {
			console.warn(`[minify] Skipped ${path.relative(SITE_DIR, file)}: ${err.message}`);
			continue;
		}

		const newLen = Buffer.byteLength(out, "utf8");
		if (mutated || newLen < origLen) {
			fs.writeFileSync(file, out, "utf8");
			textAfter += newLen;
		} else {
			textAfter += origLen;
		}
		textBefore += origLen;
		textCount++;
	}

	const textSavedKb = ((textBefore - textAfter) / 1024).toFixed(1);
	const textPct = textBefore > 0 ? (((textBefore - textAfter) / textBefore) * 100).toFixed(1) : "0.0";
	console.log(`[minify:code]  ${textCount} files: ${(textBefore / 1024).toFixed(1)} KB -> ${(textAfter / 1024).toFixed(1)} KB (-${textSavedKb} KB, -${textPct}%)`);

	const imgSavedKb = ((imgBefore - imgAfter) / 1024).toFixed(1);
	const imgPct = imgBefore > 0 ? (((imgBefore - imgAfter) / imgBefore) * 100).toFixed(1) : "0.0";
	console.log(`[minify:img]   ${imgCount} images: ${(imgBefore / 1024).toFixed(1)} KB -> ${(imgAfter / 1024).toFixed(1)} KB (-${imgSavedKb} KB, -${imgPct}%)`);
	console.log(`[minify:thumb] ${thumbCount} thumbnails generated (max ${(maxThumbSize / 1024).toFixed(2)} KB)`);

	if (ffmpegAvailable) {
		const mediaSavedKb = ((mediaBefore - mediaAfter) / 1024).toFixed(1);
		const mediaPct = mediaBefore > 0 ? (((mediaBefore - mediaAfter) / mediaBefore) * 100).toFixed(1) : "0.0";
		console.log(`[minify:media] ${mediaCount} files: ${(mediaBefore / 1024).toFixed(1)} KB -> ${(mediaAfter / 1024).toFixed(1)} KB (-${mediaSavedKb} KB, -${mediaPct}%)`);
	}
}

run();
