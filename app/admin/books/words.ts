import type { IconProps } from 'thread-ui';
import type { Book, BookState, Finding, Result } from '@/lib/intake';

/** The checks' own words for things, in plain ones. The codes are in a-fisher-data-center/book-intake/rules.md. */

const STATES: Record<Exclude<BookState, 'ready'>, string> = {
    linked: 'Waiting to be downloaded',
    downloading: 'Being downloaded',
    not_downloaded: "Couldn't be downloaded",
    queued: 'Waiting to be checked',
    checking: 'Being checked, which takes a few minutes',
    failed: "Couldn't be checked, so it can only be deleted",
    adding: 'On its way to your library',
    given: "Given to your library. If it isn't there, open it and send it again",
    removing: 'Being deleted',
    done: 'Given to your library',
    rejected: 'You said no, so it was deleted',
    expired: 'Deleted after 30 days without an answer',
    refused: "Not added: it wasn't the same file as the one you said yes to",
};

const RESULTS: Record<Result, string> = {
    fixed: 'Ready to add',
    needs_review: 'Ready to add, but look at it first',
    blocked: 'Blocked, so it can only be deleted',
};

/** One line on where a book is up to. */
export const describeState = ({ state, result, can_approve }: Book) => {
    if (state !== 'ready') return STATES[state];
    if (!can_approve && result !== 'blocked')
        return 'Failed a safety check, so it can only be deleted';
    return result ? RESULTS[result] : STATES.failed;
};

/** Whether it's waiting for you: for a yes or no, or because its link didn't work. */
export const isWaiting = ({ state }: Book) =>
    state === 'ready' || state === 'failed' || state === 'not_downloaded';

/** Whether it changes by itself in a moment, so the page keeps updating. */
export const isBusy = ({ state }: Book) =>
    ['linked', 'downloading', 'queued', 'checking', 'adding', 'removing'].includes(state);

type Status = { label: string; icon: IconProps['name']; color: IconProps['color'] };

const STATUSES: Record<Exclude<BookState, 'ready'>, Status> = {
    linked: { label: 'Waiting to download', icon: 'Clock', color: 'gray' },
    downloading: { label: 'Being downloaded', icon: 'DownloadSimple', color: 'info' },
    not_downloaded: { label: "Couldn't be downloaded", icon: 'XCircle', color: 'error' },
    queued: { label: 'Waiting to be checked', icon: 'Clock', color: 'gray' },
    checking: { label: 'Being checked', icon: 'MagnifyingGlass', color: 'info' },
    failed: { label: "Couldn't be checked", icon: 'XCircle', color: 'error' },
    adding: { label: 'Being added', icon: 'ArrowCircleRight', color: 'info' },
    given: { label: 'Given to your library', icon: 'Books', color: 'success' },
    removing: { label: 'Being deleted', icon: 'Trash', color: 'gray' },
    done: { label: 'Given to your library', icon: 'Books', color: 'success' },
    rejected: { label: 'Deleted', icon: 'Trash', color: 'gray' },
    expired: { label: 'Deleted after 30 days', icon: 'Trash', color: 'gray' },
    refused: { label: 'Not added', icon: 'XCircle', color: 'error' },
};

/** The same as describeState in a word or two, with an icon, for the list. */
export const statusOf = (book: Book): Status => {
    if (book.state !== 'ready') return STATUSES[book.state];
    if (!book.can_approve) return { label: 'Blocked', icon: 'XCircle', color: 'error' };
    return book.result === 'fixed'
        ? { label: 'Ready to add', icon: 'CheckCircle', color: 'success' }
        : { label: 'Look at it first', icon: 'WarningCircle', color: 'warning' };
};

export const CHECKS: Record<string, string> = {
    virus_original: 'Virus check of the file you added',
    rebuild: 'Rebuilt from clean parts',
    copy: 'Copied and fingerprinted',
    second_scan: 'Second scan, of the rebuilt book',
    virus_rebuilt: 'Virus check of the rebuilt book',
    epubcheck: 'Follows the EPUB standard (quality only)',
};

const FINDINGS: Record<string, string> = {
    'file.not-epub': 'Not an EPUB, or too damaged to unpack',
    'file.limit': 'Over a size limit',
    'file.bad-path': "A file inside has a name that isn't safe",
    'file.nested-archive': 'An archive inside the book',
    'file.program': 'A program or script inside the book',
    'file.encrypted': 'Copy protection or other encryption',
    'file.xml-entity': 'A file that defines its own entities',
    'file.wrong-type': "File whose name didn't match what it is",
    'file.unknown': 'Extra file left out',
    'layout.fixed': 'Fixed layout, like a comic',
    'text.script': 'Script removed',
    'text.embed': 'Embedded content removed',
    'text.form': 'Form removed',
    'text.old-tag': 'Outdated formatting replaced',
    'text.unknown-tag': 'Unknown formatting removed',
    'text.unknown-attribute': 'Unknown setting removed',
    'text.unknown-code': "Code for a character that doesn't exist",
    'text.hidden': 'Hidden text made visible',
    'text.math': 'Formula, which loses its layout',
    'text.broken-page': 'Page that was too broken to read, left out',
    'link.outside': 'Link to a website removed (its text stays)',
    'link.broken': 'Link that led nowhere removed',
    'style.outside': 'Style that loads something from a website removed',
    'style.position': 'Style that moves things around the page removed',
    'style.unknown': 'Unknown style removed',
    'image.svg': 'Drawing turned into a plain picture',
    'image.animation': 'Animation turned into a still picture',
    'image.too-big': 'Picture that was too big, left out',
    'image.broken': "Picture that wouldn't open, left out",
    'image.missing': "Picture that isn't in the book",
    'font.swapped': 'Font swapped for a built-in one',
    'font.cleaned': 'Font cleaned and kept',
    'font.dropped': "Font left out, so your reader's own is used",
    'font.symbols': 'Font with symbols that may not show',
    'details.unknown': 'Extra detail removed',
    'details.invalid': "Detail that wasn't valid, shortened or removed",
    'details.invisible-character': 'Characters that hide or flip text removed',
    'details.missing': 'No title, author or language',
    'license.moved': 'License moved to the back',
    'license.unsure': "Might be a license, but that isn't certain",
    'license.none': 'No license section found',
    'rebuild.not-clean': 'Something left behind in the rebuilt book',
};

export const describeFinding = ({ code }: Finding) => FINDINGS[code] ?? code;

/** "image.missing (1): A page uses a picture…" without the code in front. */
export const describeReason = (reason: string) =>
    reason.replace(/^[a-z]+\.[a-z-]+(?: \(\d+\))?: /, '');

export const describeSize = (bytes: number) =>
    bytes < 1024 * 1024
        ? `${Math.max(Math.round(bytes / 1024), 1)} KB`
        : `${(bytes / 1024 / 1024).toFixed(1)} MB`;

/** "Dec 28, 2026", in Andrew's time zone. */
export const describeDate = (time: string) =>
    new Date(time).toLocaleDateString('en-US', {
        timeZone: 'America/Denver',
        dateStyle: 'medium',
    });

/** "Dec 28", for the list. */
export const describeDay = (time: string) =>
    new Date(time).toLocaleDateString('en-US', {
        timeZone: 'America/Denver',
        month: 'short',
        day: 'numeric',
    });

/**
 * "1813" for "1813-01-28T00:00:00+00:00". Nothing for year 101, which is what Calibre writes when there's no date.
 * Anything that isn't a normal date stays as the book has it.
 */
export const describeBookDate = (date: string | undefined) => {
    if (date?.startsWith('0101-01-01')) return undefined;
    return date && (/^(\d{4})(?:-\d{2}){0,2}(?:T.*)?$/.exec(date)?.[1] ?? date);
};

/** "English" for "en". Whatever the book says if it isn't a real code. */
export const describeLanguage = (code: string | undefined) => {
    if (!code) return undefined;
    try {
        return new Intl.DisplayNames('en', { type: 'language' }).of(code);
    } catch {
        return code;
    }
};
