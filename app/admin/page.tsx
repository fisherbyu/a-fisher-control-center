import type { Metadata } from 'next';
import Link from 'next/link';
import { Container, PageHeader, Text } from 'thread-ui';
import { requireAdmin } from '@/lib/admin';
import { APPS } from '@/lib/apps';
import { checkDirectory } from '@/lib/lldap';
import { listPendingRequests } from '@/lib/requests';

/** One line on whether the app can reach LLDAP and the app groups exist. */
const directoryLine = (status: Awaited<ReturnType<typeof checkDirectory>>) => {
    if (!status.ok) return `Directory: can't connect (${status.error})`;
    if (status.missing.length) return `Directory: missing groups ${status.missing.join(', ')}`;
    return 'Directory: connected';
};

/** Admin home: links to each admin page, and whether LLDAP is reachable. */
export default async function AdminPage() {
    const admin = await requireAdmin();
    const waiting = listPendingRequests().length;
    const directory = await checkDirectory(APPS.map((app) => app.permission));

    return (
        <>
            <PageHeader title="Admin" description={`Signed in as ${admin.username}`} center />
            <Container as="section">
                <Text align="center">
                    <Link href="/admin/requests">Requests to join ({waiting} waiting)</Link>
                </Text>
                <Text align="center" size="sm" color="text-secondary">
                    {directoryLine(directory)}
                </Text>
            </Container>
        </>
    );
}

export const metadata: Metadata = {
    title: 'Admin',
};
