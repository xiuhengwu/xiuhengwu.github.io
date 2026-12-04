import fs from "node:fs";
import path from "node:path";

export default function () {
	const pagesDir = path.resolve("pages");
	if (!fs.existsSync(pagesDir)) return [];

	const metaPath = path.resolve("_data/toolsMeta.json");
	let metaMap = {};
	if (fs.existsSync(metaPath)) {
		metaMap = JSON.parse(fs.readFileSync(metaPath, "utf8"));
	}

	return fs
		.readdirSync(pagesDir, { withFileTypes: true })
		.filter((entry) => entry.isDirectory() && !entry.name.startsWith("_"))
		.map((entry) => {
			const slug = entry.name;
			const meta = metaMap[slug] || {};
			let title = meta.title || slug;

			if (!meta.title) {
				const indexPath = path.join(pagesDir, slug, "index.html");
				if (fs.existsSync(indexPath)) {
					const html = fs.readFileSync(indexPath, "utf8");
					const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
					if (match && match[1].trim()) {
						title = match[1].trim().replace(/\s+/g, " ");
					}
				}
			}

			let date = null;
			if (meta.date) {
				const parsed = new Date(meta.date);
				if (!Number.isNaN(parsed.getTime())) {
					date = parsed;
				}
			}

			return {
				slug,
				title,
				date,
				description: meta.description || "",
				pinned: Boolean(meta.pinned),
				url: `/pages/${slug}/`,
			};
		})
		.sort((a, b) => {
			if (a.date && b.date) return b.date - a.date;
			if (a.date) return -1;
			if (b.date) return 1;
			return a.slug.localeCompare(b.slug);
		});
}
