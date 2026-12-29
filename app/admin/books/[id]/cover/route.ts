import { getAdmin } from '@/lib/admin';
import { getCover, IntakeError } from '@/lib/intake';

/**
 * A book's small cover. The intake service only gives one for a book that passed every safety check,
 * and only a plain JPEG. The headers make sure a browser never treats it as anything else.
 */
export const GET = async (_request: Request, { params }: { params: Promise<{ id: string }> }) => {
    if (!(await getAdmin())) return new Response(null, { status: 403 });
    try {
        const cover = await getCover((await params).id);
        return new Response(new Uint8Array(cover), {
            headers: {
                'Content-Type': 'image/jpeg',
                'X-Content-Type-Options': 'nosniff',
                'Content-Security-Policy': "default-src 'none'; sandbox",
                'Cache-Control': 'private, no-store',
            },
        });
    } catch (error) {
        if (error instanceof IntakeError) return new Response(null, { status: error.status });
        throw error;
    }
};
