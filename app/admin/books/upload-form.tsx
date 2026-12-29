'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { FileUpload, IconButton, Text, type FileUploadItem } from 'thread-ui';

/** Cloudflare's limit for one upload, and the intake service's */
const MAX_SIZE = 100 * 1024 * 1024;

/** Sends one file. XMLHttpRequest, because fetch can't tell how far an upload is. */
const send = (file: File, onProgress: (percent: number) => void) =>
    new Promise<string | undefined>((resolve) => {
        const upload = new XMLHttpRequest();
        upload.open('POST', '/admin/books/upload');
        upload.setRequestHeader('Content-Type', 'application/octet-stream');
        upload.setRequestHeader('X-File-Name', encodeURIComponent(file.name));
        upload.upload.onprogress = ({ loaded, total }) =>
            onProgress(total ? Math.floor((loaded / total) * 100) : 0);
        upload.onload = () => {
            if (upload.status === 201) return resolve(undefined);
            // nginx and Cloudflare answer with a page of their own instead of JSON
            let error = upload.status === 413 ? 'The file is over 100 MB' : undefined;
            try {
                error = JSON.parse(upload.responseText).error ?? error;
            } catch {}
            resolve(error ?? `That didn't work (${upload.status})`);
        };
        // Also when your login has run out: it's sent to the login page, which it can't open
        upload.onerror = () =>
            resolve("Couldn't send it. Check your connection, or reload the page to log in again");
        upload.send(file);
    });

/** Drop or pick a book, then send it. The button is only there once there's something to send. */
export function UploadForm() {
    const router = useRouter();
    const [picked, setPicked] = useState<FileUploadItem[]>([]);
    const [percent, setPercent] = useState<number>();
    const [message, setMessage] = useState<{ text: string; isError: boolean }>();
    const file = picked.find((item) => item instanceof File);
    const isSending = percent !== undefined;

    const submit = async () => {
        if (!file) return;
        setMessage(undefined);
        setPercent(0);
        const error = await send(file, setPercent);
        setPercent(undefined);
        // The file stays picked after an error, to try again
        if (error) return setMessage({ text: error, isError: true });
        setPicked([]);
        setMessage({ text: `${file.name} is in line to be checked`, isError: false });
        router.refresh();
    };

    return (
        <div className="flex flex-col gap-4">
            <FileUpload
                title="Your book"
                emptyTitle="Choose an EPUB"
                accept=".epub,application/epub+zip"
                supportedFormatsText="EPUB, up to 100 MB"
                maxSize={MAX_SIZE}
                maxFiles={1}
                editMode="none"
                size="lg"
                divider={false}
                value={picked}
                disabled={isSending}
                onChange={(items) => {
                    setPicked(items);
                    setMessage(undefined);
                }}
            />
            {isSending && (
                <div className="flex flex-col gap-1">
                    <div
                        role="progressbar"
                        aria-label="Upload"
                        aria-valuenow={percent}
                        className="h-2 overflow-hidden rounded-full bg-[var(--thread-inset)]"
                    >
                        <div
                            className="h-full bg-[var(--thread-primary-main)] transition-[width]"
                            style={{ width: `${percent}%` }}
                        />
                    </div>
                    <Text size="sm" color="text-secondary">
                        {percent < 100 ? `Sending: ${percent}%` : 'Sent. Saving it on the server…'}
                    </Text>
                </div>
            )}
            {file && !isSending && (
                <IconButton name="UploadSimple" fullWidth onClick={submit}>
                    Send it to be checked
                </IconButton>
            )}
            <div role="status" className="[overflow-wrap:anywhere]">
                {message && (
                    <Text color={message.isError ? 'error' : 'success'}>{message.text}</Text>
                )}
            </div>
        </div>
    );
}
