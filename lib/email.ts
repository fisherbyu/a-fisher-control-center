import 'server-only';

const RESEND_URL = 'https://api.resend.com/emails';
// Same sender as Authelia's emails; Resend only sends from domains verified in the account
const FROM = 'fisherandrew.org <noreply@fisherandrew.org>';

export type Email = { to: string; subject: string; text: string };

/**
 * Sends a plain-text email through Resend's API. Plain text only: some emails carry what strangers
 * typed into a public form, and plain text can't hide a link behind other words or load images.
 * In next dev without RESEND_API_KEY, prints the email to the terminal instead of sending it.
 *
 * @example
 * await sendEmail({ to: 'sam@example.com', subject: 'Hello', text: 'Hi Sam' });
 */
export const sendEmail = async ({ to, subject, text }: Email) => {
    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) {
        if (process.env.NODE_ENV === 'production') throw new Error('RESEND_API_KEY is not set');
        console.log(
            `[email not sent: no RESEND_API_KEY]\nTo: ${to}\nSubject: ${subject}\n\n${text}`
        );
        return;
    }

    const response = await fetch(RESEND_URL, {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: FROM, to, subject, text }),
        // Give up rather than hang if Resend is slow
        signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
        throw new Error(`Resend refused the email: ${response.status} ${await response.text()}`);
    }
};
