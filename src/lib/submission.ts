import { parseCalendarDay, toDateTimeAttr } from './dates';

const ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

const JPEG = [0xff, 0xd8, 0xff];
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

export type ImageExt = 'jpg' | 'png' | 'webp';

export interface SubmissionInput {
	id: string;
	completedAt: string;
	description: string;
	image: Uint8Array;
	type: string;
}

export interface ValidSubmission {
	id: string;
	completedAt: string;
	description: string;
	ext: ImageExt;
	image: Uint8Array;
}

export type SubmissionResult = { ok: true; submission: ValidSubmission } | { ok: false; message: string };

export function checkSubmission(input: SubmissionInput): SubmissionResult {
	if (!isInput(input)) {
		return fail('投稿內容無法檢查。');
	}

	if (input.id.includes('/') || input.id.includes('\\') || !ID_PATTERN.test(input.id)) {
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

	if (input.image.byteLength > MAX_IMAGE_BYTES) {
		return fail('圖片不能超過 4 MB。');
	}

	const ext = detectExt(input.image);
	if (!ext) {
		return fail('圖片必須是 JPEG、PNG 或 WebP。');
	}

	const declared = declaredExt(input.type);
	if (declared && declared !== ext) {
		return fail('圖片內容與所選格式不符。');
	}

	return {
		ok: true,
		submission: {
			id: input.id,
			completedAt,
			description,
			ext,
			image: input.image,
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
		typeof input.type === 'string' &&
		input.image instanceof Uint8Array
	);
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
