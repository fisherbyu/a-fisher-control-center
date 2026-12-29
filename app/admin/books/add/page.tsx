import { H1, H2, Text } from 'thread-ui';
import { requireAdmin } from '@/lib/admin';
import { LinksForm } from '../links-form';
import { UploadForm } from '../upload-form';

/** Adding a book. */
export default async function AddBookPage() {
    await requireAdmin();

    return (
        <div className="mx-auto flex max-w-2xl flex-col gap-6">
            <div className="flex flex-col gap-2">
                <H1 marginBottom={false}>Add a book</H1>
                <Text color="text-secondary">
                    It gets checked and rebuilt, which takes a few minutes. Then it waits here for
                    your yes before it goes in your library.
                </Text>
            </div>
            <UploadForm />
            <section className="flex flex-col gap-3 border-0 border-t border-solid border-[var(--thread-structure-subtle)] pt-6">
                <H2 marginBottom={false}>Or paste links</H2>
                <Text color="text-secondary">
                    A Project Gutenberg page, or a link straight to an EPUB. One on each line. You
                    can put a name in front of it, which shows until the checks find the book&apos;s
                    title.
                </Text>
                <LinksForm />
            </section>
        </div>
    );
}
