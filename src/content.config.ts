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
		pattern: '**/*.{yaml,yml}',
		base: './src/content/paintings',
	}),
	schema: ({ image }) =>
		z.object({
			completedAt: calendarDay,
			image: image(),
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
