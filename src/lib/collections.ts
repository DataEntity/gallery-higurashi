import { getCollection } from 'astro:content';
import type { ImageMetadata } from 'astro';

export interface PaintingCard {
	id: string;
	href: string;
	image: ImageMetadata;
	completedAt: Date;
}

export interface ArticleCard {
	title: string;
	date: Date;
}

export async function getPaintings(): Promise<PaintingCard[]> {
	const paintings = await getCollection('paintings');

	return paintings
		.map((painting) => {
			const image = painting.data.images[0];
			if (!image) throw new Error(`Missing image: ${painting.id}`);
			return {
				id: painting.id,
				href: `/works/${painting.id}`,
				image,
				completedAt: painting.data.completedAt,
			};
		})
		.sort((a, b) => b.completedAt.getTime() - a.completedAt.getTime() || a.id.localeCompare(b.id));
}

export async function getArticleCards(): Promise<ArticleCard[]> {
	const articles = await getCollection('articles');

	return articles
		.map((article) => ({
			title: article.data.title,
			date: article.data.date,
		}))
		.sort((a, b) => b.date.getTime() - a.date.getTime() || a.title.localeCompare(b.title, 'zh-Hant'));
}
