'use client';
import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Button, H2, H3, Icon, IconButton, SplitView, Text } from 'thread-ui';
import type { Book } from '@/lib/intake';
import { BookText } from './book-text';
import { describeDay, isBusy, isWaiting, statusOf } from './words';

const HOME = '/admin/books';

const BackLink = ({ href, children }: { href: string; children: string }) => (
    <Link href={href} className="flex w-fit items-center gap-1 no-underline">
        <Icon name="CaretLeft" size={12} color="gray" />
        <Text as="span" size="sm" color="text-secondary">
            {children}
        </Text>
    </Link>
);

const BookRow = ({ book, isOpen }: { book: Book; isOpen: boolean }) => {
    const { label, icon, color } = statusOf(book);
    return (
        <Link
            href={`${HOME}/${book.id}`}
            aria-current={isOpen ? 'page' : undefined}
            className={`flex items-start gap-3 rounded-md px-3 py-2 no-underline ${
                isOpen ? 'bg-[var(--thread-active)]' : 'hover:bg-[var(--thread-hover)]'
            }`}
        >
            <span className="shrink-0 pt-0.5">
                <Icon name={icon} size={24} color={color} filled />
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
                <Text as="span" weight="semibold" size="sm">
                    <BookText>{book.title || book.name}</BookText>
                </Text>
                <span className="flex justify-between gap-2">
                    <Text as="span" size="xs" color="text-secondary">
                        {label}
                    </Text>
                    <Text as="span" size="xs" color="text-tertiary">
                        {describeDay(book.received_at)}
                    </Text>
                </span>
            </span>
        </Link>
    );
};

type GroupProps = { title: string; books: Book[]; open: string; limit?: number };

/** One section of the list. With a `limit`, the rest is a click away. */
const Group = ({ title, books, open, limit = Infinity }: GroupProps) => {
    const [showsAll, setShowsAll] = useState(false);
    if (books.length === 0) return null;
    const shown = showsAll ? books : books.slice(0, limit);
    return (
        <section className="flex flex-col gap-1">
            <div className="flex items-baseline justify-between px-3 pb-1">
                <H3 marginBottom={false}>{title}</H3>
                <Text as="span" size="sm" color="text-secondary">
                    {books.length}
                </Text>
            </div>
            {shown.map((book) => (
                <BookRow key={book.id} book={book} isOpen={open === `${HOME}/${book.id}`} />
            ))}
            {shown.length < books.length && (
                <div className="px-3">
                    <Button text color="info" onClick={() => setShowsAll(true)}>
                        <Text as="span" size="sm" color="info">
                            Show all {books.length}
                        </Text>
                    </Button>
                </div>
            )}
        </section>
    );
};

type BooksViewProps = { books: Book[]; error?: string; children: ReactNode };

/**
 * The list beside whatever is open. On a phone it's one or the other: the list at /admin/books, and
 * everything else on top of it with a way back.
 */
export function BooksView({ books, error, children }: BooksViewProps) {
    const router = useRouter();
    const pathname = usePathname();
    const isAdding = pathname === HOME || pathname === `${HOME}/add`;

    return (
        // Over the whole window like an app, so the list and the book scroll on their own
        <div className="fixed inset-0">
            <SplitView
                listWidth="340px"
                sidebarOpen={false}
                column={pathname === HOME ? 'list' : 'detail'}
            >
                <SplitView.List ariaLabel="Books">
                    <div className="flex flex-col gap-6 px-2 py-4">
                        <div className="flex flex-col gap-2 px-3">
                            <BackLink href="/admin">Admin</BackLink>
                            <div className="flex items-center justify-between gap-3">
                                <H2 marginBottom={false}>Books</H2>
                                {/* On a wide screen it's already open beside the list */}
                                <div className={isAdding ? 'md:hidden' : undefined}>
                                    <IconButton
                                        name="Plus"
                                        onClick={() => router.push(`${HOME}/add`)}
                                    >
                                        Add a book
                                    </IconButton>
                                </div>
                            </div>
                        </div>
                        {error && (
                            <div className="px-3">
                                <Text color="error">{error}</Text>
                            </div>
                        )}
                        {!error && books.length === 0 && (
                            <div className="px-3">
                                <Text color="text-secondary">No books yet</Text>
                            </div>
                        )}
                        <Group
                            title="Waiting for you"
                            books={books.filter(isWaiting)}
                            open={pathname}
                        />
                        <Group title="Working on it" books={books.filter(isBusy)} open={pathname} />
                        <Group
                            title="Finished"
                            limit={5}
                            books={books.filter((book) => !isWaiting(book) && !isBusy(book))}
                            open={pathname}
                        />
                    </div>
                </SplitView.List>
                <SplitView.Detail ariaLabel="Book">
                    <div className="px-4 pt-4 md:hidden">
                        <BackLink href={HOME}>Books</BackLink>
                    </div>
                    {/* As tall as the window on a wide screen, so a page can fill it */}
                    <div className="px-4 pb-10 pt-4 md:px-8 md:pt-8 lg:min-h-0 lg:flex-1 lg:pb-8">
                        {children}
                    </div>
                </SplitView.Detail>
            </SplitView>
        </div>
    );
}
