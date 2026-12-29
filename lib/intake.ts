import 'server-only';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import type { Readable } from 'node:stream';
import { pipeline } from 'node:stream';

/**
 * The intake service checks new books, in a-fisher-data-center/book-intake. It's reached through a
 * socket: a file that works like a connection, in a folder only it and this app have. They don't
 * share a network, so the service can't connect to this app and pretend to be nginx. In next dev,
 * `make intake-test T=page` in a-fisher-data-center makes one with made-up books.
 *
 * Titles, names and links in its answers come from books, so they're only ever shown as text: never
 * as HTML, a link or part of an address.
 */
const SOCKET =
    process.env.NODE_ENV === 'production' ? '/intake/intake.sock' : `${tmpdir()}/book-intake.sock`;

/** Far more than any report. */
const MAX_ANSWER = 10 * 1024 * 1024;
const TIMEOUT = 10_000;
const UPLOAD_TIMEOUT = 15 * 60 * 1000;

export type BookState =
    | 'linked'
    | 'downloading'
    | 'not_downloaded'
    | 'queued'
    | 'checking'
    | 'ready'
    | 'failed'
    | 'adding'
    | 'given'
    | 'removing'
    | 'done'
    | 'rejected'
    | 'expired'
    | 'refused';

export type Result = 'fixed' | 'needs_review' | 'blocked';

/** A book in the list. */
export type Book = {
    id: string;
    /** The uploaded file's name. For a link, the name you gave it or a guess */
    name: string;
    how: 'upload' | 'link';
    link: string | null;
    /** Why the link couldn't be downloaded */
    problem: string | null;
    state: BookState;
    received_at: string;
    checked_at: string | null;
    decided_at: string | null;
    given_at: string | null;
    title: string | null;
    result: Result | null;
    can_approve: boolean;
};

export type Finding = {
    code: string;
    result: Result;
    count: number;
    examples: { file: string; line: number | null; text: string }[];
};

/** The details and chapters a book came with, which the edits start from. */
export type Original = {
    title: string;
    authors: string[];
    date: string;
    /** Without the license, which can only be moved */
    chapters: { title: string; level: number }[];
    chapters_left_out?: number;
};

/** What you changed. Only the parts that are different from the original. */
export type BookEdits = {
    title?: string;
    authors?: string[];
    year?: string;
    /** One for each chapter in the original, in the same order. The title is only there if it's different */
    chapters?: { title?: string; level: number; removed?: true }[];
    /** Moves the license to the back. Without this it stays where the publisher put it */
    licenseToBack?: true;
};

/** What the checks found. a-fisher-data-center/book-intake/report-example.json is a whole one. */
export type Report = {
    decision: { result: Result; can_approve: boolean; reasons: string[] };
    checks: {
        name: string;
        safety: boolean;
        status: 'passed' | 'found' | 'failed' | 'skipped';
        detail: string;
    }[];
    clamav_said: { original: string | null; rebuilt: string | null };
    source: {
        how: 'upload' | 'link';
        file_name: string;
        original_link: string | null;
        final_link: string | null;
        size_bytes: number;
    };
    /** The checked copy, which is what a yes is for */
    rebuilt: { size_bytes: number; sha256: string } | null;
    rights: {
        title: string;
        authors: string[];
        contributors: { name: string; role?: string }[];
        publisher: string;
        language: string;
        date: string;
        rights: string;
        source: string;
        identifiers: string[];
        license_section: { found: boolean; starts_with?: string };
    } | null;
    /** The next three aren't in reports from before books could be edited */
    original?: Original | null;
    /** The edits that are in this copy */
    edits?: BookEdits;
    /** The details of the copy you'd get */
    details?: { title: string; authors: string[]; date: string } | null;
    chapters: { title: string; level: number }[];
    chapters_left_out: number;
    findings: Finding[];
    epubcheck: { errors: number | null; examples: { file: string; text: string }[] };
    fonts: { file: string; name: string; action: string; now?: string }[];
    images: { file: string; cover: boolean; action: string }[];
};

export type BookWithReport = Book & {
    report: Report | null;
    has_cover: boolean;
    can_edit: boolean;
    /** Edits that aren't in the book yet */
    draft: BookEdits | null;
};

/** Something the service couldn't or wouldn't do. The message is made to be shown. */
export class IntakeError extends Error {
    constructor(
        readonly status: number,
        message: string
    ) {
        super(message);
    }
}

type Options = { headers?: Record<string, string>; body?: Readable | string; timeout?: number };

/** Asks the service one thing. Throws an IntakeError if it can't be reached or says no. */
const ask = (method: 'GET' | 'POST', address: string, options: Options = {}) =>
    new Promise<Buffer>((resolve, reject) => {
        const { headers, body, timeout = TIMEOUT } = options;
        const unreachable = (error: unknown) => {
            console.error('The intake service gave no answer', error);
            reject(new IntakeError(503, "Can't reach the book checker"));
        };

        const asked = request(
            {
                socketPath: SOCKET,
                // A new connection each time, so there's never an old one left from before a restart
                agent: false,
                path: address,
                method,
                headers: { Host: 'intake', ...headers },
                signal: AbortSignal.timeout(timeout),
            },
            (response) => {
                const parts: Buffer[] = [];
                let size = 0;
                response.on('data', (part: Buffer) => {
                    size += part.length;
                    if (size > MAX_ANSWER) response.destroy(new Error('The answer is too big'));
                    else parts.push(part);
                });
                response.on('error', unreachable);
                response.on('end', () => {
                    const answer = Buffer.concat(parts);
                    const status = response.statusCode ?? 500;
                    if (status < 300) resolve(answer);
                    else reject(new IntakeError(status, readError(answer)));
                });
            }
        );
        asked.on('error', unreachable);
        if (body === undefined || typeof body === 'string') {
            asked.end(body);
            return;
        }
        // Also stops the request if the upload is cut off, so the service throws away what it has.
        // Errors end up in the listener above
        pipeline(body, asked, () => {});
    });

const readError = (answer: Buffer) => {
    try {
        const { error } = JSON.parse(answer.toString('utf8'));
        if (typeof error === 'string') return error;
    } catch {
        // Not from the service itself, then
    }
    return 'Something went wrong';
};

const askJson = async <T>(address: string, timeout?: number) =>
    JSON.parse((await ask('GET', address, { timeout })).toString('utf8')) as T;

/** Whether it's the kind of ID the service gives a book. Check it before using one in an address. */
export const isBookId = (id: string) => /^[\da-f]{16}$/.test(id);

const bookAddress = (id: string) => {
    if (!isBookId(id)) throw new IntakeError(404, 'Not found');
    return `/books/${id}`;
};

/** Every book that was ever added, newest first. */
export const listBooks = async (timeout?: number) =>
    (await askJson<{ books: Book[] }>('/books', timeout)).books;

/** Whether a book is waiting for you: for a yes or no, or because its link didn't work. */
const isWaitingForYou = ({ state }: Book) =>
    state === 'ready' || state === 'failed' || state === 'not_downloaded';

/**
 * How many books are waiting for a yes or no, or `null` if the service can't be reached. Doesn't wait
 * long, since the home page shows it.
 */
export const countWaitingBooks = async () => {
    try {
        return (await listBooks(2_000)).filter(isWaitingForYou).length;
    } catch {
        return null;
    }
};

/** One book with its report, or `null` if there's no such book. */
export const getBook = async (id: string) => {
    try {
        return await askJson<BookWithReport>(bookAddress(id));
    } catch (error) {
        if (error instanceof IntakeError && error.status === 404) return null;
        throw error;
    }
};

/** The small cover, a JPEG. */
export const getCover = (id: string) => ask('GET', `${bookAddress(id)}/cover`);

/**
 * Passes an upload on as it comes in, without saving or opening it. The service has its own limits.
 *
 * @example
 * await addBook('book.epub', Readable.fromWeb(request.body), request.headers.get('content-length'));
 */
export const addBook = async (name: string, body: Readable, size: string | null) => {
    await ask('POST', '/books', {
        body,
        headers: {
            'Content-Type': 'application/octet-stream',
            'X-File-Name': encodeURIComponent(name),
            // So the service can refuse one that's too big right away
            ...(size ? { 'Content-Length': size } : {}),
        },
        timeout: UPLOAD_TIMEOUT,
    });
};

/**
 * What happened to the links. With `others`, nothing was added yet: those are the sites that need a warning first.
 * `line` is a whole line as it was pasted.
 */
export type AddedLinks =
    | { others: string[] }
    | { added: number; refused: { line: string; link: string; why: string }[] };

/** Adds a book for each link, one on each line, maybe with a name in front of it. The service checks them, and downloads one at a time. */
export const addLinks = async (text: string, othersAreFine: boolean) =>
    JSON.parse(
        (
            await ask('POST', '/links', {
                body: JSON.stringify({ text, others_are_fine: othersAreFine }),
                headers: { 'Content-Type': 'application/json' },
            })
        ).toString('utf8')
    ) as AddedLinks;

/** Downloads a book again, if that didn't work. */
export const retryBook = async (id: string) => {
    await ask('POST', `${bookAddress(id)}/retry`);
};

/**
 * Keeps your edits as a draft. With `check`, the book is also rebuilt with them and checked again. The service checks
 * the edits themselves, and ignores anything it doesn't know.
 */
export const saveEdits = async (id: string, edits: object, check: boolean) => {
    await ask('POST', `${bookAddress(id)}/edits`, {
        body: JSON.stringify({ ...edits, check }),
        headers: { 'Content-Type': 'application/json' },
    });
};

/** Gives a book to the library. `fingerprint` is the sha256 of the copy in the report you saw. */
export const approveBook = async (id: string, fingerprint: string) => {
    await ask('POST', `${bookAddress(id)}/yes`, { headers: { 'X-Fingerprint': fingerprint } });
};

/** Destroys a book. */
export const rejectBook = async (id: string) => {
    await ask('POST', `${bookAddress(id)}/no`);
};

/** Gives a book to the library again, if it never showed up there. */
export const resendBook = async (id: string) => {
    await ask('POST', `${bookAddress(id)}/again`);
};
