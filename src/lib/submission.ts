import { parseCalendarDay, toDateTimeAttr } from './dates';

export const SUBMISSION_ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
export const MAX_IMAGE_COUNT = 8;
export const IMAGE_REQUIRED_MESSAGE = '請至少選擇一張圖片。';
export const IMAGE_COUNT_MESSAGE = `最多 ${MAX_IMAGE_COUNT} 張圖片。`;
export const IMAGE_TOTAL_MESSAGE = `圖片總大小不能超過 ${MAX_IMAGE_BYTES / (1024 * 1024)} MB。`;

const JPEG = [0xff, 0xd8, 0xff];
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

export type ImageExt = 'jpg' | 'png' | 'webp';

export interface SubmissionImageInput {
	bytes: Uint8Array;
	type: string;
}

export interface SubmissionInput {
	id: string;
	completedAt: string;
	description: string;
	images: SubmissionImageInput[];
}

export interface ValidImage {
	ext: ImageExt;
	bytes: Uint8Array;
}

export interface ValidSubmission {
	id: string;
	completedAt: string;
	description: string;
	images: ValidImage[];
}

export type SubmissionResult = { ok: true; submission: ValidSubmission } | { ok: false; message: string };

export function imageSelectionError(files: ReadonlyArray<{ size: number }>): string | null {
	if (files.length < 1) return IMAGE_REQUIRED_MESSAGE;
	if (files.length > MAX_IMAGE_COUNT) return IMAGE_COUNT_MESSAGE;

	let total = 0;
	for (const file of files) {
		total += file.size;
		if (total > MAX_IMAGE_BYTES) return IMAGE_TOTAL_MESSAGE;
	}
	return null;
}

export function checkSubmission(input: SubmissionInput): SubmissionResult {
	if (!isInput(input)) {
		return fail('投稿內容無法檢查。');
	}

	if (input.id.includes('/') || input.id.includes('\\') || !SUBMISSION_ID_PATTERN.test(input.id)) {
		return fail('目錄名只能使用小寫英數，單字之間用連字號連接。');
	}

	let completedAt: string;
	try {
		completedAt = toDateTimeAttr(parseCalendarDay(input.completedAt));
	} catch {
		return fail('完成日必須是有效的 YYYY-MM-DD。');
	}

	const description = input.description.trim();
	if (!description) {
		return fail('描述不可空白。');
	}

	const selectionError = imageSelectionError(input.images.map((image) => ({ size: image.bytes.byteLength })));
	if (selectionError) return fail(selectionError);

	const images: ValidImage[] = [];
	for (const [index, image] of input.images.entries()) {
		const ext = detectExt(image.bytes);
		if (!ext) return fail(`第 ${index + 1} 張圖片必須是 JPEG、PNG 或 WebP。`);

		const declared = declaredExt(image.type);
		if (declared && declared !== ext) return fail(`第 ${index + 1} 張圖片內容與所選格式不符。`);

		images.push({ ext, bytes: image.bytes });
	}

	return {
		ok: true,
		submission: {
			id: input.id,
			completedAt,
			description,
			images,
		},
	};
}

function fail(message: string): SubmissionResult {
	return { ok: false, message };
}

function isInput(value: unknown): value is SubmissionInput {
	if (!value || typeof value !== 'object') return false;
	const input = value as Partial<SubmissionInput>;
	return (
		typeof input.id === 'string' &&
		typeof input.completedAt === 'string' &&
		typeof input.description === 'string' &&
		Array.isArray(input.images) &&
		input.images.every(isImageInput)
	);
}

function isImageInput(value: unknown): value is SubmissionImageInput {
	if (!value || typeof value !== 'object') return false;
	const image = value as Partial<SubmissionImageInput>;
	return image.bytes instanceof Uint8Array && typeof image.type === 'string';
}

function detectExt(bytes: Uint8Array): ImageExt | null {
	if (startsWith(bytes, JPEG)) return 'jpg';
	if (startsWith(bytes, PNG)) return 'png';
	if (
		bytes.length >= 12 &&
		bytes[0] === 0x52 &&
		bytes[1] === 0x49 &&
		bytes[2] === 0x46 &&
		bytes[3] === 0x46 &&
		bytes[8] === 0x57 &&
		bytes[9] === 0x45 &&
		bytes[10] === 0x42 &&
		bytes[11] === 0x50
	) {
		return 'webp';
	}
	return null;
}

function declaredExt(type: string): ImageExt | null {
	switch (type.trim().toLowerCase()) {
		case 'image/jpeg':
		case 'image/jpg':
			return 'jpg';
		case 'image/png':
			return 'png';
		case 'image/webp':
			return 'webp';
		default:
			return null;
	}
}

function startsWith(bytes: Uint8Array, signature: number[]): boolean {
	if (bytes.byteLength < signature.length) return false;
	return signature.every((byte, index) => bytes[index] === byte);
}
