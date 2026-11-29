import type { APIRoute } from 'astro';
import { openSubmissionPullRequest } from '../../lib/github-pr';
import { checkSubmission, imageSelectionError } from '../../lib/submission';

export const prerender = false;

const SITEVERIFY = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

export const POST: APIRoute = async (context) => {
	const contentType = context.request.headers.get('content-type') ?? '';
	if (!contentType.toLowerCase().includes('multipart/form-data')) {
		return json(400, '請用表單送出。');
	}

	let form: FormData;
	try {
		form = await context.request.formData();
	} catch {
		return json(400, '請用表單送出。');
	}

	const turnstile = stringField(form, 'cf-turnstile-response');
	if (!turnstile) return json(400, '缺少驗證。');

	const verified = await verifyTurnstile(turnstile, remoteAddress(context));
	if (!verified.ok) return json(verified.status, verified.message);

	const files = selectedImages(form);
	const selectionError = imageSelectionError(files);
	if (selectionError) return json(400, selectionError);

	let images: { bytes: Uint8Array; type: string }[];
	try {
		images = await Promise.all(
			files.map(async (file) => ({
				bytes: new Uint8Array(await file.arrayBuffer()),
				type: file.type,
			})),
		);
	} catch {
		return json(400, '投稿內容無法檢查。');
	}

	const checked = checkSubmission({
		id: stringField(form, 'id'),
		completedAt: stringField(form, 'completedAt'),
		description: stringField(form, 'description'),
		images,
	});
	if (!checked.ok) return json(400, checked.message);

	try {
		const pull = await openSubmissionPullRequest(checked.submission);
		if (!pull.ok) return json(pull.status, pull.message);
		return json(200, undefined, pull.url);
	} catch {
		return json(502, '暫時無法送出投稿。');
	}
};

function selectedImages(form: FormData): File[] {
	return form.getAll('image').filter((item): item is File => {
		return item instanceof File && (item.name !== '' || item.size > 0);
	});
}

function stringField(form: FormData, name: string): string {
	const value = form.get(name);
	return typeof value === 'string' ? value : '';
}

function remoteAddress(context: { clientAddress: string }): string | undefined {
	try {
		const address = context.clientAddress.trim();
		return address || undefined;
	} catch {
		return undefined;
	}
}

async function verifyTurnstile(
	token: string,
	remoteip: string | undefined,
): Promise<{ ok: true } | { ok: false; status: 400 | 502; message: string }> {
	const secret = process.env['TURNSTILE_SECRET_KEY']?.trim();
	if (!secret) return { ok: false, status: 502, message: '暫時無法送出投稿。' };

	const body = new URLSearchParams({ secret, response: token });
	if (remoteip) body.set('remoteip', remoteip);

	let response: Response;
	try {
		response = await fetch(SITEVERIFY, {
			method: 'POST',
			headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
			body,
			redirect: 'manual',
			signal: AbortSignal.timeout(10_000),
		});
	} catch {
		return { ok: false, status: 502, message: '暫時無法送出投稿。' };
	}

	if (response.status < 200 || response.status >= 300) {
		return { ok: false, status: 502, message: '暫時無法送出投稿。' };
	}

	let payload: unknown;
	try {
		payload = await response.json();
	} catch {
		return { ok: false, status: 502, message: '暫時無法送出投稿。' };
	}

	if (!payload || typeof payload !== 'object') {
		return { ok: false, status: 502, message: '暫時無法送出投稿。' };
	}

	const result = payload as { success?: unknown; 'error-codes'?: unknown };
	if (result.success === true) return { ok: true };

	const codes = Array.isArray(result['error-codes'])
		? result['error-codes'].filter((code): code is string => typeof code === 'string')
		: [];
	if (
		codes.includes('missing-input-secret') ||
		codes.includes('invalid-input-secret') ||
		codes.includes('internal-error') ||
		codes.includes('bad-request')
	) {
		return { ok: false, status: 502, message: '暫時無法送出投稿。' };
	}

	return { ok: false, status: 400, message: '驗證沒有通過。' };
}

function json(status: number, message?: string, url?: string): Response {
	const body = url ? { url } : { message };
	return new Response(JSON.stringify(body), {
		status,
		headers: { 'Content-Type': 'application/json; charset=utf-8' },
	});
}
