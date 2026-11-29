import {
	imageSelectionError,
	SUBMISSION_ID_PATTERN,
	type ImageExt,
	type ValidImage,
	type ValidSubmission,
} from './submission';

const OWNER = 'DataEntity';
const REPO = 'gallery-higurashi';
const BASE = 'main';
const API = `https://api.github.com/repos/${OWNER}/${REPO}`;

export type OpenPullRequestResult =
	| { ok: true; url: string; number: number }
	| { ok: false; status: 409 | 502; message: string };

export async function openSubmissionPullRequest(
	submission: ValidSubmission,
): Promise<OpenPullRequestResult> {
	if (!isSubmission(submission)) {
		return githubFailure();
	}

	const token = process.env['GITHUB_TOKEN']?.trim();
	if (!token) return githubFailure();

	let branchCreated = false;
	try {
		const [directory, branch, parent] = await Promise.all([
			directoryOnMain(token, submission.id),
			branchExists(token, submission.id),
			readMain(token),
		]);
		if (directory === 'present') return conflict('這個目錄已經有作品。');
		if (directory === 'error') return githubFailure();
		if (branch === 'present') return conflict('這個目錄已有進行中的投稿。');
		if (branch === 'error') return githubFailure();
		if (!parent) return githubFailure();

		const [yamlSha, imageShas] = await Promise.all([
			createBlob(token, paintingYaml(submission), 'utf-8'),
			Promise.all(submission.images.map((image) => createBlob(token, bytesToBase64(image.bytes), 'base64'))),
		]);
		if (!yamlSha || imageShas.some((sha) => !sha)) return githubFailure();

		const treeSha = await createTree(token, parent.treeSha, submission, yamlSha, imageShas);
		if (!treeSha) return githubFailure();

		const commitSha = await createCommit(token, parent.commitSha, treeSha, submission.id);
		if (!commitSha) return githubFailure();

		const created = await createBranch(token, submission.id, commitSha);
		if (created === 'conflict') return conflict('這個目錄已有進行中的投稿。');
		if (created !== 'created') return githubFailure();
		branchCreated = true;

		const pull = await createPull(token, submission);
		if (!pull) {
			await deleteBranch(token, submission.id);
			return githubFailure();
		}
		return pull;
	} catch {
		if (branchCreated) await deleteBranch(token, submission.id);
		return githubFailure();
	}
}

function isSubmission(value: ValidSubmission): value is ValidSubmission {
	if (!value || typeof value !== 'object') return false;
	const submission = value as Partial<ValidSubmission>;
	return (
		typeof submission.id === 'string' &&
		SUBMISSION_ID_PATTERN.test(submission.id) &&
		!submission.id.includes('/') &&
		!submission.id.includes('\\') &&
		typeof submission.completedAt === 'string' &&
		/^\d{4}-\d{2}-\d{2}$/.test(submission.completedAt) &&
		typeof submission.description === 'string' &&
		submission.description.trim().length > 0 &&
		Array.isArray(submission.images) &&
		submission.images.every(isValidImage) &&
		imageSelectionError(submission.images.map((image) => ({ size: image.bytes.byteLength }))) === null
	);
}

function isValidImage(value: unknown): value is ValidImage {
	if (!value || typeof value !== 'object') return false;
	const image = value as Partial<ValidImage>;
	return (
		(image.ext === 'jpg' || image.ext === 'png' || image.ext === 'webp') &&
		image.bytes instanceof Uint8Array &&
		image.bytes.byteLength > 0
	);
}

function imageFileName(id: string, index: number, ext: ImageExt): string {
	return `${id}-${index + 1}.${ext}`;
}

function paintingYaml(submission: ValidSubmission): string {
	const images = submission.images.map(
		(image, index) => `  - ${quoteYaml(`./${imageFileName(submission.id, index, image.ext)}`)}`,
	);
	return [
		`completedAt: ${quoteYaml(submission.completedAt)}`,
		'images:',
		...images,
		`description: ${quoteYaml(submission.description)}`,
		'',
	].join('\n');
}

function quoteYaml(value: string): string {
	const escaped = value.replace(/[\\"\u0000-\u001F]/g, (char) => {
		if (char === '\\') return '\\\\';
		if (char === '"') return '\\"';
		if (char === '\n') return '\\n';
		if (char === '\r') return '\\r';
		if (char === '\t') return '\\t';
		return `\\u${char.charCodeAt(0).toString(16).padStart(4, '0')}`;
	});
	return `"${escaped}"`;
}

function bytesToBase64(bytes: Uint8Array): string {
	return Buffer.from(bytes).toString('base64');
}

function conflict(message: string): OpenPullRequestResult {
	return { ok: false, status: 409, message };
}

function githubFailure(): OpenPullRequestResult {
	return { ok: false, status: 502, message: '暫時無法送出投稿。' };
}

type Presence = 'absent' | 'present' | 'error';

async function directoryOnMain(token: string, id: string): Promise<Presence> {
	const response = await github(token, `/contents/src/content/paintings/${id}?ref=${BASE}`);
	if (response.status === 404) return 'absent';
	if (response.ok) return 'present';
	return 'error';
}

async function branchExists(token: string, id: string): Promise<Presence> {
	const response = await github(token, `/git/ref/heads/submit/${id}`);
	if (response.status === 404) return 'absent';
	if (response.ok) return 'present';
	return 'error';
}

async function readMain(token: string): Promise<{ commitSha: string; treeSha: string } | null> {
	const response = await github(token, `/commits/${BASE}`);
	if (!response.ok) return null;
	const body = await readJson(response);
	if (!body || typeof body !== 'object') return null;
	const commit = body as { sha?: unknown; commit?: { tree?: { sha?: unknown } } };
	const treeSha = commit.commit?.tree?.sha;
	if (typeof commit.sha !== 'string' || typeof treeSha !== 'string') return null;
	return { commitSha: commit.sha, treeSha };
}

async function createBlob(
	token: string,
	content: string,
	encoding: 'utf-8' | 'base64',
): Promise<string | null> {
	const response = await github(token, '/git/blobs', {
		method: 'POST',
		body: JSON.stringify({ content, encoding }),
	});
	if (!response.ok) return null;
	return shaFrom(await readJson(response));
}

async function createTree(
	token: string,
	baseTree: string,
	submission: ValidSubmission,
	yamlSha: string,
	imageShas: (string | null)[],
): Promise<string | null> {
	const directory = `src/content/paintings/${submission.id}`;
	const tree: { path: string; mode: '100644'; type: 'blob'; sha: string }[] = [
		{
			path: `${directory}/${submission.id}.yaml`,
			mode: '100644',
			type: 'blob',
			sha: yamlSha,
		},
	];
	for (const [index, image] of submission.images.entries()) {
		const sha = imageShas[index];
		if (!sha) return null;
		tree.push({
			path: `${directory}/${imageFileName(submission.id, index, image.ext)}`,
			mode: '100644',
			type: 'blob',
			sha,
		});
	}
	const response = await github(token, '/git/trees', {
		method: 'POST',
		body: JSON.stringify({
			base_tree: baseTree,
			tree,
		}),
	});
	if (!response.ok) return null;
	return shaFrom(await readJson(response));
}

async function createCommit(
	token: string,
	parentSha: string,
	treeSha: string,
	id: string,
): Promise<string | null> {
	const response = await github(token, '/git/commits', {
		method: 'POST',
		body: JSON.stringify({
			message: `Add ${id}\n`,
			tree: treeSha,
			parents: [parentSha],
		}),
	});
	if (!response.ok) return null;
	return shaFrom(await readJson(response));
}

async function createBranch(token: string, id: string, commitSha: string): Promise<'created' | 'conflict' | 'error'> {
	const response = await github(token, '/git/refs', {
		method: 'POST',
		body: JSON.stringify({
			ref: `refs/heads/submit/${id}`,
			sha: commitSha,
		}),
	});
	if (response.status === 201) return 'created';
	if (response.status === 409 || response.status === 422) return 'conflict';
	return 'error';
}

async function createPull(token: string, submission: ValidSubmission): Promise<OpenPullRequestResult | null> {
	const response = await github(token, '/pulls', {
		method: 'POST',
		body: JSON.stringify({
			title: `Add ${submission.id}`,
			head: `submit/${submission.id}`,
			base: BASE,
			body: `${submission.completedAt}\n\n${submission.description}`,
		}),
	});
	if (!response.ok) return null;
	const body = await readJson(response);
	if (!body || typeof body !== 'object') return null;
	const pull = body as { html_url?: unknown; number?: unknown };
	if (typeof pull.html_url !== 'string' || typeof pull.number !== 'number') return null;
	return { ok: true, url: pull.html_url, number: pull.number };
}

async function deleteBranch(token: string, id: string): Promise<void> {
	try {
		await github(token, `/git/refs/heads/submit/${id}`, { method: 'DELETE' });
	} catch {
		// The caller still reports the original failure. main is unchanged.
	}
}

async function github(token: string, path: string, init?: RequestInit): Promise<Response> {
	const headers = new Headers(init?.headers);
	headers.set('Accept', 'application/vnd.github+json');
	headers.set('Authorization', `Bearer ${token}`);
	headers.set('X-GitHub-Api-Version', '2022-11-28');
	headers.set('User-Agent', 'gallery-higurashi');
	if (init?.body) headers.set('Content-Type', 'application/json');

	const response = await fetch(`${API}${path}`, {
		...init,
		headers,
		redirect: 'manual',
		signal: AbortSignal.timeout(30_000),
	});
	if (response.status >= 300 && response.status < 400) {
		throw new Error(`GitHub redirect ${response.status}`);
	}
	return response;
}

async function readJson(response: Response): Promise<unknown> {
	try {
		return await response.json();
	} catch {
		return null;
	}
}

function shaFrom(value: unknown): string | null {
	if (!value || typeof value !== 'object') return null;
	const sha = (value as { sha?: unknown }).sha;
	return typeof sha === 'string' ? sha : null;
}
