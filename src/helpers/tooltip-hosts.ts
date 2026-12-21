/**
 * The link between `v-tooltip` and the context menu. A touch screen has no hover, so a tooltip on
 * something that opens a menu when tapped has nowhere to show: the menu shows its text instead.
 * Kept apart from the directive so the menu can read it without importing the directive.
 */

/** Each element carrying a tooltip, with the text it shows. */
const hosts = new WeakMap<Element, () => string | null>();

/** The latest press anywhere on the page: the kind of pointer, and when (`performance.now()`). */
let lastPress: { type: string; at: number } | undefined;
let trackingPointer = false;

/** How long a press still explains the event that follows it (a tap's click comes well inside this). */
const PRESS_WINDOW_MS = 1500;

export function registerTooltipHost(el: Element, getText: () => string | null) {
    hosts.set(el, getText);
    if (!trackingPointer && typeof document !== 'undefined') {
        trackingPointer = true;
        document.addEventListener('pointerdown', e => (lastPress = { type: e.pointerType, at: performance.now() }), {
            capture: true,
            passive: true
        });
    }
}

export function unregisterTooltipHost(el: Element) {
    hosts.delete(el);
}

/**
 * The text of the tooltip `el` or its nearest ancestor carries, as plain text. Null when none does,
 * or when the nearest one opts out of menus: an ancestor's tip doesn't stand in for it.
 */
export function closestTooltipText(el: Element | null): string | null {
    for (let node = el; node; node = node.parentElement) {
        const getText = hosts.get(node);
        if (getText) return getText()?.trim() || null;
    }
    return null;
}

/**
 * Whether `e` came from a touch (or pen) rather than a mouse. The press just before it decides: not
 * every browser makes a click a PointerEvent, or reports a tap's click as one. Failing a recent
 * press, the event's own pointer type; an event with neither (a key's `contextmenu`) is no touch.
 */
export function isTouchEvent(e: Event): boolean {
    const recentPress = lastPress && performance.now() - lastPress.at < PRESS_WINDOW_MS ? lastPress.type : undefined;
    const ownType = 'pointerType' in e && typeof e.pointerType === 'string' ? e.pointerType : undefined;
    const type = recentPress || ownType;
    return type === 'touch' || type === 'pen';
}

const BLOCK_ELEMENTS = 'address, blockquote, dd, div, dl, dt, h1, h2, h3, h4, h5, h6, li, ol, p, pre, tr, ul';

/**
 * `html` as the text it reads as: line breaks kept where `<br>` and blocks put them, other
 * whitespace collapsed. Parsed inert: nothing in it loads or runs.
 */
export function htmlToText(html: string): string {
    const body = new DOMParser().parseFromString(html, 'text/html').body;
    const walker = body.ownerDocument.createTreeWalker(body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        node.nodeValue = node.nodeValue!.replace(/\s+/g, ' ');
    }
    body.querySelectorAll('br').forEach(br => br.replaceWith('\n'));
    body.querySelectorAll(BLOCK_ELEMENTS).forEach(el => el.append('\n'));
    return (body.textContent ?? '')
        .split('\n')
        .map(line => line.trim())
        .filter(Boolean)
        .join('\n');
}
