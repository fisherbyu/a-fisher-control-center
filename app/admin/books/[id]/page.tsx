import type { ReactNode } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { H2, H3, Icon, Text, type IconProps } from 'thread-ui';
import { requireAdmin } from '@/lib/admin';
import { getBook, IntakeError, type BookWithReport, type Finding, type Report } from '@/lib/intake';
import { AutoRefresh } from '../auto-refresh';
import { BookText } from '../book-text';
import { CopyReport } from '../copy-report';
import { DecisionForm } from '../decision-form';
import {
    CHECKS,
    describeBookDate,
    describeDate,
    describeFinding,
    describeLanguage,
    describeReason,
    describeSize,
    describeState,
    isWaiting,
    statusOf,
} from '../words';

/** Chapters inside chapters are moved over a little, but not off a phone's screen */
const MAX_INDENT = 4;

const CHECK_ICONS: Record<string, Pick<IconProps, 'name' | 'color'>> = {
    passed: { name: 'CheckCircle', color: 'success' },
    found: { name: 'XCircle', color: 'error' },
    failed: { name: 'XCircle', color: 'error' },
    skipped: { name: 'MinusCircle', color: 'gray' },
};

const readBook = async (id: string) => {
    try {
        return { book: await getBook(id) };
    } catch (error) {
        if (error instanceof IntakeError) return { error: error.message };
        throw error;
    }
};

type PanelProps = { title: string; action?: ReactNode; className?: string; children: ReactNode };

/**
 * Looks like thread-ui's Card, which can't scroll inside. On a wide screen the title stays put and
 * whatever doesn't fit scrolls under it.
 */
const Panel = ({ title, action, className = '', children }: PanelProps) => (
    <section
        className={`flex min-h-0 min-w-0 flex-col rounded-md border border-solid border-[var(--thread-structure-subtle)] bg-[var(--thread-surface)] shadow-sm ${className}`}
    >
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-5 pb-3 pt-5">
            <H3 marginBottom={false}>{title}</H3>
            {action}
        </div>
        <div className="min-h-0 px-5 pb-5 lg:overflow-y-auto">{children}</div>
    </section>
);

/** Something to open for more, closed to start. */
const More = ({
    title,
    count,
    children,
}: {
    title: string;
    count?: number;
    children: ReactNode;
}) => (
    <details className="group">
        <summary className="flex cursor-pointer list-none items-center gap-2 rounded py-1.5 hover:bg-[var(--thread-hover)] [&::-webkit-details-marker]:hidden">
            <span className="flex shrink-0 transition-transform group-open:rotate-90">
                <Icon name="CaretRight" size={12} color="gray" />
            </span>
            <span className="min-w-0 flex-1">
                <Text as="span" size="sm">
                    {title}
                </Text>
            </span>
            {count !== undefined && (
                <Text as="span" size="sm" color="text-secondary">
                    {count}
                </Text>
            )}
        </summary>
        <div className="flex flex-col gap-1 pb-2 pl-5">{children}</div>
    </details>
);

const Examples = ({ finding: { examples, count } }: { finding: Finding }) => (
    <>
        {examples.map(({ file, line, text }, i) => (
            <Text key={i} size="sm" color="text-secondary">
                <BookText>{[file, text].filter(Boolean).join(': ') || 'No details'}</BookText>
                {line !== null && ` (line ${line})`}
            </Text>
        ))}
        {count > examples.length && (
            <Text size="sm" color="text-secondary">
                And {count - examples.length} more
            </Text>
        )}
    </>
);

/** For the details and the chapters. With a draft, "Finish editing" is up with the buttons instead. */
const EditLink = ({ book }: { book: BookWithReport }) =>
    book.can_edit &&
    !book.draft && (
        <Link
            href={`/admin/books/${book.id}/edit`}
            title="Change the title, authors, year and chapters"
            className="flex w-fit items-center gap-1.5 no-underline"
        >
            <Icon name="PencilSimple" size={16} color="info" />
            <Text as="span" size="sm" color="info">
                Edit book
            </Text>
        </Link>
    );

/** What book it is, the buttons, and where it's up to. */
const Top = ({ book }: { book: BookWithReport }) => {
    const { id, state, report } = book;
    // With edits that aren't in it yet, a yes would be for the wrong book
    const canApprove = state === 'ready' && book.can_approve && !book.draft;
    const rights = report?.rights;
    const details = report?.details ?? rights;
    const authors = details?.authors.join(', ');
    const facts = [
        rights?.publisher,
        describeBookDate(details?.date),
        describeLanguage(rights?.language),
    ];

    return (
        <header
            className={`grid items-start gap-4 lg:gap-x-6 ${
                book.has_cover
                    ? 'grid-cols-[auto_minmax(0,1fr)] lg:grid-cols-[auto_minmax(0,1fr)_auto] lg:grid-rows-[auto_1fr]'
                    : 'lg:grid-cols-[minmax(0,1fr)_auto]'
            }`}
        >
            {book.has_cover && (
                // Not next/image, which would keep a copy of its own
                // eslint-disable-next-line @next/next/no-img-element
                <img
                    src={`/admin/books/${id}/cover`}
                    alt="Cover"
                    className="block h-auto w-20 rounded shadow-md md:w-28 lg:row-span-2 xl:w-36"
                />
            )}
            <div className="flex min-w-0 flex-col gap-1">
                <H2 marginBottom={false}>
                    <BookText>{book.title || book.name}</BookText>
                </H2>
                {authors && (
                    <Text>
                        <BookText>{authors}</BookText>
                    </Text>
                )}
                <Text size="sm" color="text-secondary">
                    <BookText>{facts.filter(Boolean).join(' · ')}</BookText>
                </Text>
                {/* Without chapters there's no card to put it in */}
                {report?.chapters.length === 0 && <EditLink book={book} />}
            </div>
            <div className="col-span-full empty:hidden lg:col-span-1">
                <DecisionForm
                    id={id}
                    fingerprint={canApprove ? report?.rebuilt?.sha256 : undefined}
                    canReject={
                        isWaiting(book) ||
                        ['linked', 'downloading', 'queued', 'checking'].includes(state)
                    }
                    canResend={state === 'given'}
                    canRetry={state === 'not_downloaded'}
                    hasDraft={book.can_edit && !!book.draft}
                />
            </div>
            {/* Fills the space beside the cover, or the whole width on a phone */}
            <div className="col-span-full lg:col-span-2">
                <Verdict book={book} />
            </div>
        </header>
    );
};

/**
 * Where it's up to and why. The reasons are everything that's wrong,
 * so each problem is only on the page once, here.
 */
const Verdict = ({ book }: { book: BookWithReport }) => {
    const { report } = book;
    const { icon, color } = statusOf(book);
    const virus = report?.clamav_said.original ?? report?.clamav_said.rebuilt;

    return (
        <section className="rounded-lg bg-[var(--thread-inset)] p-4 md:p-5 lg:max-h-52 lg:overflow-y-auto">
            <div className="flex min-w-0 items-start gap-3">
                <span className="shrink-0">
                    <Icon name={icon} size={24} color={color} filled />
                </span>
                <div className="flex min-w-0 flex-col gap-3">
                    <Text weight="semibold">{describeState(book)}</Text>
                    {book.problem && <Text>{book.problem}</Text>}
                    {book.can_edit && book.draft && (
                        <Text>You have edits that aren&apos;t in the book yet</Text>
                    )}
                    {/* Until there's a report, which has it too */}
                    {!report && book.link && (
                        <Text size="sm" color="text-secondary">
                            <BookText>{book.link}</BookText>
                        </Text>
                    )}
                    {report?.decision.reasons.map((reason) => {
                        // A code in front means it's about something in the book, with examples
                        const finding = report.findings.find(
                            ({ code, result }) =>
                                result !== 'fixed' && reason.startsWith(`${code} (`)
                        );
                        return (
                            <div key={reason}>
                                <Text>
                                    <BookText>{describeReason(reason)}</BookText>
                                </Text>
                                {finding && <Examples finding={finding} />}
                            </div>
                        );
                    })}
                    {virus && (
                        <Text size="sm" color="error">
                            The virus checker said: <BookText>{virus}</BookText>
                        </Text>
                    )}
                </div>
            </div>
        </section>
    );
};

/** What's in the book, the main thing on the page. */
const Chapters = ({
    book,
    report: { chapters, chapters_left_out: leftOut },
}: {
    book: BookWithReport;
    report: Report;
}) => (
    <Panel title="Chapters" action={<EditLink book={book} />}>
        <ol className="m-0 list-none p-0">
            {chapters.map(({ title, level }, i) => (
                <li
                    key={i}
                    className="border-0 border-t border-solid border-[var(--thread-structure-subtle)] py-2.5"
                    style={{ paddingLeft: `${Math.min(level, MAX_INDENT) * 1.5}rem` }}
                >
                    <Text weight={level === 0 ? 'medium' : 'regular'}>
                        <BookText>{title}</BookText>
                    </Text>
                </li>
            ))}
        </ol>
        {leftOut > 0 && (
            <div className="pt-2">
                <Text size="sm" color="text-secondary">
                    And {leftOut} more
                </Text>
            </div>
        )}
    </Panel>
);

const CheckLine = ({ check: { name, status, detail } }: { check: Report['checks'][number] }) => (
    <div className="flex items-start gap-2">
        <span className="shrink-0 pt-0.5">
            <Icon {...CHECK_ICONS[status]} size={16} filled />
        </span>
        <div className="min-w-0">
            <Text size="sm">{CHECKS[name] ?? name}</Text>
            <Text size="xs" color="text-secondary">
                <BookText>{detail}</BookText>
            </Text>
        </div>
    </div>
);

const plural = (count: number, one: string) => `${count} ${one}${count === 1 ? '' : 's'}`;

/** One thing that was done: what came of it is always readable, and it opens for every detail. */
const WorkLine = ({
    icon,
    title,
    summary,
    children,
}: {
    icon: Pick<IconProps, 'name' | 'color'>;
    title: string;
    summary: string;
    children: ReactNode;
}) => (
    <details className="group">
        <summary className="flex cursor-pointer list-none items-start gap-3 rounded-md [&::-webkit-details-marker]:hidden">
            <span className="shrink-0">
                <Icon {...icon} size={24} filled />
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
                <Text as="span" weight="semibold">
                    {title}
                </Text>
                <Text as="span" size="sm" color="text-secondary">
                    <BookText>{summary}</BookText>
                </Text>
            </span>
            <span className="flex shrink-0 pt-1.5 transition-transform group-open:rotate-90">
                <Icon name="CaretRight" size={12} color="gray" />
            </span>
        </summary>
        <div className="flex flex-col gap-2 pl-9 pt-3">{children}</div>
    </details>
);

/** How many kinds of fixes to name before "and more" */
const NAMED_FIXES = 3;

/** What was checked and changed. Nothing here needs an answer. */
const Work = ({ report }: { report: Report }) => {
    const { checks, epubcheck, findings, images, fonts } = report;
    const failed = checks.filter(({ status }) => status === 'found' || status === 'failed');
    const skipped = checks.filter(({ status }) => status === 'skipped').length;
    const fixes = findings
        .filter(({ result }) => result === 'fixed')
        .sort((a, b) => b.count - a.count);
    const fixCount = fixes.reduce((sum, { count }) => sum + count, 0);
    const named = fixes.slice(0, NAMED_FIXES).map(describeFinding).join(', ');
    const redrawn = images.filter(({ action }) => action !== 'left_out').length;
    const leftOut = images.length - redrawn;

    return (
        <Panel
            title="Checked and cleaned"
            action={<CopyReport report={report} />}
            className="lg:max-h-full lg:flex-1"
        >
            <div className="flex flex-col gap-5">
                <WorkLine
                    icon={
                        CHECK_ICONS[
                            failed.length > 0 ? 'failed' : skipped > 0 ? 'skipped' : 'passed'
                        ]
                    }
                    title={
                        failed.length + skipped === 0
                            ? `All ${checks.length} checks passed`
                            : [
                                  failed.length > 0 && `${plural(failed.length, 'check')} failed`,
                                  skipped > 0 && `${skipped} skipped`,
                              ]
                                  .filter(Boolean)
                                  .join(', ')
                    }
                    summary={
                        failed.length + skipped === 0
                            ? 'No virus, and nothing unsafe left in the rebuilt book'
                            : failed.map(({ name }) => CHECKS[name] ?? name).join(', ')
                    }
                >
                    {checks.map((check) => (
                        <CheckLine key={check.name} check={check} />
                    ))}
                    {epubcheck.examples.map(({ file, text }, i) => (
                        <Text key={i} size="xs" color="text-secondary">
                            <BookText>{[file, text].filter(Boolean).join(': ')}</BookText>
                        </Text>
                    ))}
                </WorkLine>
                {fixes.length > 0 && (
                    <WorkLine
                        icon={{ name: 'Wrench', color: 'info' }}
                        title={`${fixCount} small ${fixCount === 1 ? 'fix' : 'fixes'}`}
                        summary={fixes.length > NAMED_FIXES ? `${named} and more` : named}
                    >
                        {fixes.map((finding) => (
                            <More
                                key={finding.code}
                                title={describeFinding(finding)}
                                count={finding.count}
                            >
                                <Examples finding={finding} />
                            </More>
                        ))}
                    </WorkLine>
                )}
                {(images.length > 0 || fonts.length > 0) && (
                    <WorkLine
                        icon={{ name: 'Image', color: 'info' }}
                        title="Pictures and fonts"
                        summary={[
                            redrawn > 0 && `${plural(redrawn, 'picture')} redrawn`,
                            leftOut > 0 && `${plural(leftOut, 'picture')} left out`,
                            fonts.length > 0 && `${plural(fonts.length, 'font')} checked`,
                        ]
                            .filter(Boolean)
                            .join(', ')}
                    >
                        {images.map(({ file, action }, i) => (
                            <Text key={`picture-${i}`} size="sm" color="text-secondary">
                                <BookText>{file}</BookText>: {action.replaceAll('_', ' ')}
                            </Text>
                        ))}
                        {fonts.map(({ file, name, action, now }, i) => (
                            <Text key={`font-${i}`} size="sm" color="text-secondary">
                                <BookText>{name || file}</BookText>: {action}
                                {now && (
                                    <>
                                        {' '}
                                        for <BookText>{now}</BookText>
                                    </>
                                )}
                            </Text>
                        ))}
                    </WorkLine>
                )}
            </div>
        </Panel>
    );
};

/** Which file this is, a line each on a wide screen, with the whole text on hover. Rights and license are in the book itself. */
const Origin = ({ book, report }: { book: BookWithReport; report: Report }) => {
    const { rights, source, rebuilt } = report;
    const size = describeSize(source.size_bytes);
    // Links are text here, not something to click. "Came from" is where the link led in the end,
    // if that's somewhere else
    const details = [
        ['Source', source.original_link || rights?.source],
        source.how === 'link'
            ? ['Came from', source.final_link === source.original_link ? null : source.final_link]
            : ['File', source.file_name],
        ['Size', rebuilt ? `${size}, now ${describeSize(rebuilt.size_bytes)}` : size],
        ['Added', describeDate(book.received_at)],
    ];
    return (
        <dl className="m-0 grid shrink-0 grid-cols-2 gap-x-6 gap-y-2 rounded-md border border-solid border-[var(--thread-structure-subtle)] px-5 py-3 shadow-sm">
            {details.map(
                ([name, value]) =>
                    value && (
                        <div key={name} className="min-w-0" title={value}>
                            <dt>
                                <Text size="xs" color="text-secondary">
                                    {name}
                                </Text>
                            </dt>
                            <dd className="m-0 lg:truncate">
                                <Text as="span" size="sm">
                                    <BookText>{value}</BookText>
                                </Text>
                            </dd>
                        </div>
                    )
            )}
        </dl>
    );
};

/** One book: what the checks found, and yes or no. */
export default async function BookPage({ params }: { params: Promise<{ id: string }> }) {
    await requireAdmin();
    const { book: found, error } = await readBook((await params).id);
    if (error) {
        return (
            <>
                <Text color="error">{error}</Text>
                <AutoRefresh />
            </>
        );
    }
    if (!found) notFound();

    // While it's checked again after an edit, the old report is about a book that's gone
    const isOld = found.state === 'queued' || found.state === 'checking';
    const book = isOld ? { ...found, report: null } : found;
    const { report } = book;
    const hasChapters = !!report && report.chapters.length > 0;
    return (
        // Fills the window on a wide screen, unless that would leave no room for the cards
        <article className="mx-auto flex max-w-5xl flex-col gap-6 lg:h-full lg:gap-4 xl:gap-6">
            <Top book={book} />
            {report && (
                <div
                    className={`grid gap-6 lg:min-h-64 lg:flex-1 lg:gap-4 xl:gap-6 lg:grid-cols-2 ${hasChapters ? '' : 'items-start'} lg:grid-rows-[minmax(0,1fr)]`}
                >
                    {hasChapters && <Chapters book={book} report={report} />}
                    {/* Without chapters, these two go beside each other instead */}
                    <div
                        className={
                            hasChapters
                                ? 'flex min-h-0 min-w-0 flex-col gap-6 lg:gap-4 xl:gap-6'
                                : 'contents'
                        }
                    >
                        <Work report={report} />
                        <Origin book={book} report={report} />
                    </div>
                </div>
            )}
        </article>
    );
}
