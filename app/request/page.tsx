import type { Metadata } from 'next';
import { Container, PageHeader } from 'thread-ui';
import { RequestForm } from './request-form';

/**
 * Public page where someone asks for an account. Andrew approves or declines each request;
 * approval emails them a link to choose a username and password.
 */
export default function RequestPage() {
    return (
        <>
            <PageHeader
                title="Request access"
                description="Ask Andrew for an account on his apps."
                center
            />
            <Container as="section">
                <RequestForm />
            </Container>
        </>
    );
}

export const metadata: Metadata = {
    title: 'Request access',
};
