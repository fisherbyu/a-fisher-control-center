/**
 * Text that came from a book, a file name or a link. React shows it as text, never as HTML. `bdi` keeps
 * its reading direction from flipping the words around it, and long words break instead of widening
 * the page.
 */
export const BookText = ({ children }: { children: string }) => (
    <bdi className="[overflow-wrap:anywhere]">{children}</bdi>
);
