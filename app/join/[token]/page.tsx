import type { Metadata } from 'next';
import Link from 'next/link';
import { Container, PageHeader, Text } from 'thread-ui';
import { APPS } from '@/lib/apps';
import { findSetupRequest } from '@/lib/setup';
import { JoinForm } from './join-form';

/**
 * Public page the setup email links to. The link (/join/<token>) is the only key: it's checked
 * here to show the page, and again when the form is sent.
 */
export default async function JoinPage({ params }: { params: Promise<{ token: string }> }) {
    const { token } = await params;
    const request = findSetupRequest(token);

    if (!request) {
        return (
            <>
                <PageHeader title="Link not valid" center />
                <Container as="section">
                    <Text align="center">
                        This setup link has expired or was already used. You can{' '}
                        <Link href="/request">send a new request</Link>.
                    </Text>
                </Container>
            </>
        );
    }

    const apps = APPS.filter((app) => request.permissions.includes(app.permission)).map(
        (app) => app.name
    );

    return (
        <>
            <PageHeader
                title={`Welcome, ${request.name}`}
                description="Choose a username and password for your account."
                center
            />
            <Container as="section">
                <div className="flex flex-col gap-6">
                    {apps.length > 0 && (
                        <Text align="center">You&apos;ll have: {apps.join(', ')}</Text>
                    )}
                    <JoinForm token={token} />
                </div>
            </Container>
        </>
    );
}

export const metadata: Metadata = {
    title: 'Set up your account',
    // The link is a key: never send it to other sites when a link here is clicked, never index it
    referrer: 'no-referrer',
    robots: { index: false, follow: false },
};
