'use client';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Button, IconButton, Text, TextInput } from 'thread-ui';
import { sendLinks, type LinksState } from './actions';
import { BookText } from './book-text';

/**
 * Paste one link or many. Links to sites we don't know show a warning first, and nothing is added until you say
 * that's fine.
 */
export function LinksForm() {
    const router = useRouter();
    const [text, setText] = useState('');
    const [{ result, error }, setState] = useState<LinksState>({});
    const [isSending, startSending] = useTransition();
    const others = result && 'others' in result ? result.others : undefined;
    const done = result && 'added' in result ? result : undefined;

    const send = (othersAreFine: boolean) =>
        startSending(async () => {
            const answer = await sendLinks(text, othersAreFine);
            setState(answer);
            if (!answer.result || !('added' in answer.result)) return;
            // The ones that were refused stay, to fix them
            setText(answer.result.refused.map(({ line }) => line).join('\n'));
            router.refresh();
        });

    return (
        <div className="flex flex-col gap-4">
            <TextInput
                title="Links"
                placeholder="https://www.gutenberg.org/ebooks/1342"
                multiline
                value={text}
                disabled={isSending}
                onChange={(event) => {
                    setText(event.target.value);
                    setState({});
                }}
            />
            {text.trim() && !others && (
                <IconButton
                    name="DownloadSimple"
                    fullWidth
                    disabled={isSending}
                    onClick={() => send(false)}
                >
                    {isSending ? 'Adding…' : 'Download and check'}
                </IconButton>
            )}
            <div role="status" className="flex flex-col gap-3 empty:hidden">
                {others && (
                    <div className="flex flex-col gap-3 rounded-lg bg-[var(--thread-inset)] p-4">
                        <Text weight="semibold">Do you trust these sites?</Text>
                        <Text>
                            <BookText>{others.join(', ')}</BookText>
                        </Text>
                        <Text size="sm" color="text-secondary">
                            Every book gets the same checks, but one from an unknown site is more
                            likely to be harmful. Also make sure you&apos;re allowed to download it.
                        </Text>
                        <div className="grid grid-cols-2 gap-3">
                            <Button
                                fullWidth
                                color="neutral"
                                disabled={isSending}
                                onClick={() => setState({})}
                            >
                                Go back
                            </Button>
                            <Button fullWidth disabled={isSending} onClick={() => send(true)}>
                                Download anyway
                            </Button>
                        </div>
                    </div>
                )}
                {error && <Text color="error">{error}</Text>}
                {done && done.added > 0 && (
                    <Text color="success">
                        {done.added === 1 ? '1 book is' : `${done.added} books are`} in line to be
                        downloaded
                    </Text>
                )}
                {done?.refused.map(({ line, link, why }) => (
                    <Text key={line} color="error">
                        <BookText>{link}</BookText>: {why}
                    </Text>
                ))}
            </div>
        </div>
    );
}
