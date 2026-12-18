import type { Metadata } from 'next';
import Link from 'next/link';
import { Container, PageHeader, Text } from 'thread-ui';
import { requireAdmin } from '@/lib/admin';
import { listPendingRequests } from '@/lib/requests';

/** Admin home: links to each admin page. */
export default async function AdminPage() {
    const admin = await requireAdmin();
    const waiting = listPendingRequests().length;

    return (
        <>
            <PageHeader title="Admin" description={`Signed in as ${admin.username}`} center />
            <Container as="section">
                <Text align="center">
                    <Link href="/admin/requests">Requests to join ({waiting} waiting)</Link>
                </Text>
            </Container>
        </>
    );
}

export const metadata: Metadata = {
    title: 'Admin',
};
