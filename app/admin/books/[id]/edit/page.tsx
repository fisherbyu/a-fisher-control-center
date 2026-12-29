import { notFound, redirect } from 'next/navigation';
import { Text } from 'thread-ui';
import { requireAdmin } from '@/lib/admin';
import { getBook, IntakeError } from '@/lib/intake';
import { EditForm } from '../../edit-form';

const readBook = async (id: string) => {
    try {
        return { book: await getBook(id) };
    } catch (error) {
        if (error instanceof IntakeError) return { error: error.message };
        throw error;
    }
};

/** Changing a book's details and chapters before it goes in the library. */
export default async function EditBookPage({ params }: { params: Promise<{ id: string }> }) {
    await requireAdmin();
    const { book, error } = await readBook((await params).id);
    if (error) return <Text color="error">{error}</Text>;
    if (!book) notFound();

    const { id, can_edit: canEdit, draft, report } = book;
    if (!canEdit || !report?.original) redirect(`/admin/books/${id}`);
    return (
        <EditForm
            id={id}
            original={report.original}
            hasLicense={!!report.rights?.license_section.found}
            saved={report.edits ?? {}}
            draft={draft}
        />
    );
}
