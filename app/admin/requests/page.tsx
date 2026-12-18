import type { Metadata } from 'next';
import Link from 'next/link';
import { Card, Container, PageHeader, Text } from 'thread-ui';
import { requireAdmin } from '@/lib/admin';
import { APPS } from '@/lib/apps';
import { listPendingRequests } from '@/lib/requests';
import { DecisionForm } from './decision-form';

/** SQLite's UTC `2026-12-18 08:53:45`, shown in Andrew's time zone */
const formatSent = (createdAt: string) =>
    new Date(`${createdAt.replace(' ', 'T')}Z`).toLocaleString('en-US', {
        timeZone: 'America/Denver',
        dateStyle: 'medium',
        timeStyle: 'short',
    });

// Only names and groups go to the browser, not the app's images or icons
const APP_CHOICES = APPS.map((app) => ({ permission: app.permission, name: app.name }));

/** Requests to join that are waiting for a decision, oldest first. */
export default async function RequestsPage() {
    await requireAdmin();
    const requests = listPendingRequests();

    return (
        <>
            <PageHeader
                title="Requests to join"
                description={`${requests.length} waiting`}
                center
            />
            <Container as="section">
                <div className="flex flex-col gap-6 max-w-xl mx-auto">
                    {requests.length === 0 && <Text align="center">No requests waiting.</Text>}
                    {requests.map((request) => (
                        <Card key={request.id} title={{ text: request.name }} fullWidth>
                            <div className="flex flex-col gap-3">
                                <Text>{request.email}</Text>
                                <Text size="sm" color="text-secondary">
                                    Sent {formatSent(request.createdAt)}
                                </Text>
                                {/* React escapes it; pre-line keeps the note's line breaks */}
                                {request.note && (
                                    <div className="whitespace-pre-line">
                                        <Text>{request.note}</Text>
                                    </div>
                                )}
                                <DecisionForm
                                    id={request.id}
                                    name={request.name}
                                    apps={APP_CHOICES}
                                />
                            </div>
                        </Card>
                    ))}
                    <Text align="center">
                        <Link href="/admin">Back to admin</Link>
                    </Text>
                </div>
            </Container>
        </>
    );
}

export const metadata: Metadata = {
    title: 'Requests to join',
};
