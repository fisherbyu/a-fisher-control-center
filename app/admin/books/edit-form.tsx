'use client';
import { useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Button, H2, H3, IconButton, Text, TextInput } from 'thread-ui';
import type { BookEdits, Original } from '@/lib/intake';
import { sendEdits, type EditedBook } from './actions';

/** The service cuts names to this length */
const MAX_NAME = 200;
/** Chapters inside chapters are moved over a little, but not off a phone's screen */
const MAX_INDENT = 4;
/** How long after the last change it's saved, in milliseconds */
const SAVE_AFTER = 800;

type EditFormProps = {
    id: string;
    original: Original;
    /** Whether the scanner is certain it found one */
    hasLicense: boolean;
    /** The edits that are already in the book */
    saved: BookEdits;
    /** The ones that aren't yet, from last time */
    draft: BookEdits | null;
};

/** Everything in the form: the original with the edits on top. */
const fillIn = (original: Original, edits: BookEdits): EditedBook => ({
    title: edits.title ?? original.title,
    authors: edits.authors ?? original.authors,
    year: edits.year ?? original.date.slice(0, 4),
    chapters: original.chapters.map(({ title, level }, i) => {
        const edit = edits.chapters?.[i];
        return {
            title: edit?.title ?? title,
            level: edit?.level ?? level,
            removed: edit?.removed ?? false,
        };
    }),
    licenseToBack: edits.licenseToBack ?? false,
});

/**
 * The details and chapters of one book. Changes are kept as you make them, but only get into the book with "Save and
 * check again".
 */
export function EditForm({ id, original, hasLicense, saved, draft }: EditFormProps) {
    const router = useRouter();
    const [book, setBook] = useState(() => fillIn(original, draft ?? saved));
    // As typed, so an empty line doesn't disappear while you're still on it
    const [authors, setAuthors] = useState(book.authors.join('\n'));
    const [error, setError] = useState<string>();
    const [isKept, setIsKept] = useState(draft !== null);
    const [isSending, startSending] = useTransition();
    const waiting = useRef<{ timer: number; book: EditedBook } | null>(null);

    const isSame = (edits: BookEdits) =>
        JSON.stringify(book) === JSON.stringify(fillIn(original, edits));
    const isChanged = !isSame(saved);

    const keep = async () => {
        if (!waiting.current) return;
        clearTimeout(waiting.current.timer);
        const { book: latest } = waiting.current;
        waiting.current = null;
        const answer = await sendEdits(id, latest, false);
        // Something newer is on its way
        if (waiting.current) return;
        setError(answer.error);
        setIsKept(!answer.error);
    };

    const change = (next: EditedBook) => {
        setBook(next);
        setIsKept(false);
        if (waiting.current) clearTimeout(waiting.current.timer);
        waiting.current = { book: next, timer: window.setTimeout(keep, SAVE_AFTER) };
    };

    // Also when you leave right after a change
    const keepNow = useRef(keep);
    useEffect(() => {
        keepNow.current = keep;
    });
    useEffect(() => () => void keepNow.current(), []);

    const start = (edits: BookEdits) => {
        const next = fillIn(original, edits);
        setAuthors(next.authors.join('\n'));
        change(next);
    };

    const checkAgain = () =>
        startSending(async () => {
            if (waiting.current) clearTimeout(waiting.current.timer);
            waiting.current = null;
            const answer = await sendEdits(id, book, true);
            if (answer.error) setError(answer.error);
            else router.push(`/admin/books/${id}`);
        });

    const { chapters } = book;
    const changeChapter = (i: number, changes: Partial<EditedBook['chapters'][number]>) =>
        change({
            ...book,
            chapters: chapters.map((c, at) => (at === i ? { ...c, ...changes } : c)),
        });

    /** Moves a chapter in or out a level, along with the ones inside it. */
    const move = (i: number, by: 1 | -1) => {
        const next = chapters.findIndex(({ level }, at) => at > i && level <= chapters[i].level);
        const end = next === -1 ? chapters.length : next;
        change({
            ...book,
            chapters: chapters.map((c, at) =>
                at >= i && at < end ? { ...c, level: c.level + by } : c
            ),
        });
    };

    const leftOut = original.chapters_left_out ?? 0;

    return (
        <div className="mx-auto flex max-w-5xl flex-col gap-6 lg:h-full">
            <header className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div className="flex min-w-0 flex-col gap-1">
                    <H2 marginBottom={false}>Edit book</H2>
                    <div role="status">
                        {error ? (
                            <Text size="sm" color="error">
                                {error}
                            </Text>
                        ) : (
                            <Text size="sm" color="text-secondary">
                                {!isChanged
                                    ? 'Checking it again takes a few minutes'
                                    : isKept
                                      ? 'Draft saved. It gets into the book once you check it again'
                                      : 'Saving draft…'}
                            </Text>
                        )}
                    </div>
                </div>
                <div className="grid shrink-0 auto-cols-fr grid-flow-col gap-3 lg:auto-cols-[11.5rem]">
                    <Button
                        fullWidth
                        color="neutral"
                        disabled={isSending}
                        onClick={() => router.push(`/admin/books/${id}`)}
                    >
                        Back
                    </Button>
                    <Button fullWidth disabled={isSending || !isChanged} onClick={checkAgain}>
                        {isSending ? 'Saving…' : 'Save and check'}
                    </Button>
                </div>
            </header>

            <div className="grid gap-6 lg:min-h-64 lg:flex-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:grid-rows-[minmax(0,1fr)]">
                <section className="flex min-w-0 flex-col gap-4 lg:overflow-y-auto">
                    <TextInput
                        title="Title"
                        value={book.title}
                        disabled={isSending}
                        onChange={(event) => change({ ...book, title: event.target.value })}
                    />
                    <TextInput
                        title="Authors, one on each line"
                        multiline
                        value={authors}
                        disabled={isSending}
                        onChange={(event) => {
                            setAuthors(event.target.value);
                            const names = event.target.value.split('\n').map((name) => name.trim());
                            change({ ...book, authors: names.filter(Boolean) });
                        }}
                    />
                    <TextInput
                        title="Year"
                        placeholder="1813"
                        value={book.year}
                        disabled={isSending}
                        onChange={(event) => change({ ...book, year: event.target.value.trim() })}
                    />
                    {hasLicense && (
                        <label className="flex cursor-pointer items-start gap-2">
                            <input
                                type="checkbox"
                                className="mt-1 shrink-0"
                                checked={book.licenseToBack}
                                disabled={isSending}
                                onChange={(event) =>
                                    change({ ...book, licenseToBack: event.target.checked })
                                }
                            />
                            <span className="flex min-w-0 flex-col">
                                <Text as="span">Move the license to the back</Text>
                                <Text as="span" size="sm" color="text-secondary">
                                    {book.licenseToBack
                                        ? 'It becomes the last page. Its text stays the same'
                                        : 'It stays where the publisher put it'}
                                </Text>
                            </span>
                        </label>
                    )}
                    <div className="flex flex-col items-start gap-2">
                        {isChanged && (
                            <Button
                                text
                                color="info"
                                disabled={isSending}
                                onClick={() => start(saved)}
                            >
                                Undo these changes
                            </Button>
                        )}
                        {Object.keys(saved).length > 0 && !isSame({}) && (
                            <Button
                                text
                                color="info"
                                disabled={isSending}
                                onClick={() => start({})}
                            >
                                Go back to the original
                            </Button>
                        )}
                    </div>
                </section>

                {chapters.length > 0 && (
                    <section className="flex min-h-0 min-w-0 flex-col rounded-md border border-solid border-[var(--thread-structure-subtle)] bg-[var(--thread-surface)] shadow-sm">
                        <div className="flex flex-col gap-1 px-5 pb-3 pt-5">
                            <H3 marginBottom={false}>Chapters</H3>
                            <Text size="sm" color="text-secondary">
                                This is the list your reading app shows. The book&apos;s text stays
                                the same, also for a chapter you take off it.
                            </Text>
                        </div>
                        <ol className="m-0 min-h-0 list-none p-0 px-5 pb-5 lg:overflow-y-auto">
                            {chapters.map(({ title, level, removed }, i) => (
                                <li
                                    key={i}
                                    className="flex items-center gap-1 border-0 border-t border-solid border-[var(--thread-structure-subtle)] py-1"
                                    style={{
                                        paddingLeft: `${Math.min(level, MAX_INDENT) * 1.5}rem`,
                                    }}
                                >
                                    <input
                                        aria-label={`Name of chapter ${i + 1}`}
                                        dir="auto"
                                        value={title}
                                        maxLength={MAX_NAME}
                                        disabled={isSending || removed}
                                        onChange={(event) =>
                                            changeChapter(i, { title: event.target.value })
                                        }
                                        className={`min-w-0 flex-1 rounded border border-solid border-transparent bg-transparent px-2 py-1.5 font-[inherit] text-base text-[inherit] hover:border-[var(--thread-structure-subtle)] focus:border-[var(--thread-structure-subtle)] ${removed ? 'line-through opacity-50' : ''}`}
                                    />
                                    <div className="flex shrink-0">
                                        <IconButton
                                            name="TextOutdent"
                                            text
                                            color="neutral"
                                            ariaLabel={`Move ${title} out a level`}
                                            title="Move out a level"
                                            disabled={isSending || removed || level === 0}
                                            onClick={() => move(i, -1)}
                                        />
                                        <IconButton
                                            name="TextIndent"
                                            text
                                            color="neutral"
                                            ariaLabel={`Move ${title} in a level`}
                                            title="Move in a level"
                                            disabled={
                                                isSending ||
                                                removed ||
                                                i === 0 ||
                                                level > chapters[i - 1].level
                                            }
                                            onClick={() => move(i, 1)}
                                        />
                                        <IconButton
                                            name={removed ? 'ArrowCounterClockwise' : 'X'}
                                            text
                                            color="neutral"
                                            ariaLabel={`${removed ? 'Put back' : 'Take off the list:'} ${title}`}
                                            title={removed ? 'Put back' : 'Take off the list'}
                                            disabled={isSending}
                                            onClick={() => changeChapter(i, { removed: !removed })}
                                        />
                                    </div>
                                </li>
                            ))}
                            {leftOut > 0 && (
                                <li className="pt-2">
                                    <Text size="sm" color="text-secondary">
                                        And {leftOut} more, which stay as they are
                                    </Text>
                                </li>
                            )}
                        </ol>
                    </section>
                )}
            </div>
        </div>
    );
}
