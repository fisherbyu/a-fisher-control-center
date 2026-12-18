import type { Metadata } from 'next';
import { Container, PageHeader, Text } from 'thread-ui';
import { requireAdmin } from '@/lib/admin';

/** Admin home. For now it only proves the lock works; requests to join get listed here next. */
export default async function AdminPage() {
    const admin = await requireAdmin();

    return (
        <>
            <PageHeader title="Admin" description={`Signed in as ${admin.username}`} center />
            <Container as="section">
                <Text align="center">Requests to join will be listed here.</Text>
            </Container>
        </>
    );
}

export const metadata: Metadata = {
    title: 'Admin',
};
