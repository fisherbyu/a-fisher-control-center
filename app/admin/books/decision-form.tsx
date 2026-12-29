'use client';
import { useActionState, type MouseEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Button, Text } from 'thread-ui';
import { decide, type DecisionState } from './actions';

type DecisionFormProps = {
    id: string;
    /** The checked copy's fingerprint. Without it there's no yes */
    fingerprint?: string;
    canReject?: boolean;
    canResend?: boolean;
    canRetry?: boolean;
    /** There are edits that aren't in the book yet */
    hasDraft?: boolean;
};

const INITIAL: DecisionState = {};

const confirmFirst = (question: string) => (event: MouseEvent) => {
    if (!window.confirm(question)) event.preventDefault();
};

/** The buttons for one book, all the same size: whichever of no, send again, try again and yes it can have right now. */
export function DecisionForm({
    id,
    fingerprint,
    canReject,
    canResend,
    canRetry,
    hasDraft,
}: DecisionFormProps) {
    const router = useRouter();
    const [state, formAction, pending] = useActionState(decide, INITIAL);
    if (!fingerprint && !canReject && !canResend && !canRetry && !hasDraft) return null;

    return (
        <form action={formAction} className="flex flex-col gap-3">
            <input type="hidden" name="id" value={id} />
            {fingerprint && <input type="hidden" name="fingerprint" value={fingerprint} />}
            {state.error && <Text color="error">{state.error}</Text>}
            <div className="grid grid-flow-col auto-cols-fr gap-3 lg:auto-cols-[8.5rem] xl:auto-cols-[9.5rem] lg:justify-end">
                {canReject && (
                    <Button
                        type="submit"
                        fullWidth
                        name="decision"
                        value="no"
                        color="error"
                        disabled={pending}
                        onClick={confirmFirst("Delete this book? This can't be undone.")}
                    >
                        Delete
                    </Button>
                )}
                {canResend && (
                    <Button
                        type="submit"
                        fullWidth
                        name="decision"
                        value="again"
                        color="neutral"
                        disabled={pending}
                        onClick={confirmFirst(
                            "Send it again? If it's already in your library, you could get it twice."
                        )}
                    >
                        Send it again
                    </Button>
                )}
                {canRetry && (
                    <Button
                        type="submit"
                        fullWidth
                        name="decision"
                        value="retry"
                        disabled={pending}
                    >
                        Try again
                    </Button>
                )}
                {hasDraft && (
                    <Button
                        fullWidth
                        disabled={pending}
                        onClick={() => router.push(`/admin/books/${id}/edit`)}
                    >
                        Finish editing
                    </Button>
                )}
                {fingerprint && (
                    <Button
                        type="submit"
                        fullWidth
                        name="decision"
                        value="yes"
                        disabled={pending}
                        onClick={confirmFirst('Add this book to your library?')}
                    >
                        Add to library
                    </Button>
                )}
            </div>
        </form>
    );
}
