import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { parseCalendarDay } from './lib/dates';

const calendarDay = z
	.string()
	.regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD')
	.transform((value) => parseCalendarDay(value));

const paintings = defineCollection({
	loader: glob({
		pattern: '*/*.{yaml,yml}',
		base: './src/content/paintings',
		generateId: ({ entry }) => {
			const [project, file] = entry.split('/');
			if (!project || !file || entry.split('/').length !== 2) {
				throw new Error(`Each painting must be one project folder: ${entry}`);
			}
			return project;
		},
	}),
	schema: ({ image }) =>
		z.object({
			completedAt: calendarDay,
			images: z.array(image()).min(1),
			description: z.string().trim().min(1),
		}),
});

const articles = defineCollection({
	loader: glob({
		pattern: '**/*.md',
		base: './src/content/articles',
		deferRender: true,
	}),
	schema: z.object({
		title: z.string(),
		date: calendarDay,
	}),
});

export const collections = { paintings, articles };
