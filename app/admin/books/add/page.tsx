import { H1, Text } from 'thread-ui';
import { requireAdmin } from '@/lib/admin';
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
        </div>
    );
}
