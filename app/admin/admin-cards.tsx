import Link from 'next/link';
import { Card, ColumnLayout, Text } from 'thread-ui';
import { countWaitingBooks } from '@/lib/intake';
import { listPendingRequests } from '@/lib/requests';

/**
 * A card for each admin page, with how much is waiting there. On /admin and on the home page, where only
 * an admin gets it. It's only a way to get there: each page checks for itself who's looking.
 */
export async function AdminCards({ title }: { title?: string }) {
    const books = await countWaitingBooks();
    const cards = [
        {
            title: 'Books',
            text: books === null ? "Can't reach the book checker" : `${books} waiting for you`,
            href: '/admin/books',
        },
        {
            title: 'Requests to join',
            text: `${listPendingRequests().length} waiting for you`,
            href: '/admin/requests',
        },
    ];

    return (
        <ColumnLayout
            title={title}
            mdcol={2}
            lgcol={3}
            items={cards.map((card) => ({
                key: card.href,
                content: (
                    <Link href={card.href} className="block no-underline">
                        <Card title={{ text: card.title }} fullWidth>
                            <Text>{card.text}</Text>
                        </Card>
                    </Link>
                ),
            }))}
        />
    );
}
