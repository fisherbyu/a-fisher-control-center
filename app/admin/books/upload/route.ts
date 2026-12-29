import { Readable } from 'node:stream';
import type { ReadableStream } from 'node:stream/web';
import { revalidatePath } from 'next/cache';
import { getAdmin } from '@/lib/admin';
import { addBook, IntakeError } from '@/lib/intake';

const answer = (status: number, error?: string) =>
    Response.json(error ? { error } : {}, { status, headers: { 'Cache-Control': 'no-store' } });

/** Whether it was sent from this site. Next.js checks this for actions, but not for a route. */
const isFromHere = (request: Request) => {
    const origin = request.headers.get('origin');
    const host = request.headers.get('host');
    return origin !== null && URL.canParse(origin) && new URL(origin).host === host;
};

const readName = (request: Request) => {
    try {
        return decodeURIComponent(request.headers.get('x-file-name') ?? '');
    } catch {
        return '';
    }
};

/**
 * Takes one book, sent by upload-form.tsx, and passes it on to the intake service. A route and not an
 * action, since actions hold the whole file in memory and are limited to 1 MB.
 * nginx.conf in a-fisher-data-center/apps/home lets only this address have more than 1 MB.
 */
export const POST = async (request: Request) => {
    if (!(await getAdmin())) return answer(403, 'Only an admin can add books');
    if (!isFromHere(request)) return answer(403, 'Books can only be added from this site');
    if (!request.body) return answer(400, 'The file is empty');

    try {
        await addBook(
            readName(request),
            Readable.fromWeb(request.body as ReadableStream<Uint8Array>),
            request.headers.get('content-length')
        );
    } catch (error) {
        if (error instanceof IntakeError) return answer(error.status, error.message);
        throw error;
    }
    revalidatePath('/admin', 'layout');
    return answer(201);
};
