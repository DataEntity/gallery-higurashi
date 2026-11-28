const TIME_ZONE = 'Asia/Taipei';

const datePattern = /^(\d{4})-(\d{2})-(\d{2})$/;

function part(parts: Intl.DateTimeFormatPart[], type: Intl.DateTimeFormatPartTypes): string {
	const value = parts.find((item) => item.type === type)?.value;
	if (!value) {
		throw new Error(`Missing ${type} from formatted date.`);
	}
	return value;
}

export function parseCalendarDay(value: string): Date {
	const match = datePattern.exec(value);
	if (!match) {
		throw new Error(`Invalid calendar day: ${value}`);
	}

	const year = Number(match[1]);
	const month = Number(match[2]);
	const day = Number(match[3]);
	const date = new Date(`${value}T12:00:00+08:00`);
	const parts = new Intl.DateTimeFormat('en-US', {
		timeZone: TIME_ZONE,
		year: 'numeric',
		month: '2-digit',
		day: '2-digit',
	}).formatToParts(date);

	if (
		Number(part(parts, 'year')) !== year ||
		Number(part(parts, 'month')) !== month ||
		Number(part(parts, 'day')) !== day
	) {
		throw new Error(`Invalid calendar day: ${value}`);
	}

	return date;
}

export function formatDate(date: Date): string {
	const parts = new Intl.DateTimeFormat('zh-Hant-TW-u-nu-latn', {
		timeZone: TIME_ZONE,
		year: 'numeric',
		month: 'numeric',
		day: 'numeric',
	}).formatToParts(date);

	return `${part(parts, 'year')}年${part(parts, 'month')}月${part(parts, 'day')}日`;
}

export function toDateTimeAttr(date: Date): string {
	const parts = new Intl.DateTimeFormat('en-US', {
		timeZone: TIME_ZONE,
		year: 'numeric',
		month: '2-digit',
		day: '2-digit',
	}).formatToParts(date);

	return `${part(parts, 'year')}-${part(parts, 'month')}-${part(parts, 'day')}`;
}
