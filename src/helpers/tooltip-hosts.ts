/**
 * The link between `v-tooltip` and the context menu. A touch screen has no hover, so a tooltip on
 * something that opens a menu when tapped has nowhere to show: the menu shows its text instead.
 * Kept apart from the directive so the menu can read it without importing the directive.
 */

/** Each element carrying a tooltip, with the text it shows. */
const hosts = new WeakMap<Element, () => string | null>();

/** The kind of pointer behind the latest press, anywhere on the page. */
let lastPointerType: string | undefined;
let trackingPointer = false;

export function registerTooltipHost(el: Element, getText: () => string | null) {
    hosts.set(el, getText);
    if (!trackingPointer && typeof document !== 'undefined') {
        trackingPointer = true;
        document.addEventListener('pointerdown', e => (lastPointerType = e.pointerType), { capture: true, passive: true });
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

/** Whether `e` came from a touch (or pen) rather than a mouse. */
export function isTouchEvent(e: Event): boolean {
    // A click is a PointerEvent in current browsers; otherwise fall back to the press before it.
    const type = 'pointerType' in e && typeof e.pointerType === 'string' && e.pointerType ? e.pointerType : lastPointerType;
    return type === 'touch' || type === 'pen';
}

/** `html` as the text it reads as. Parsed inert: nothing in it loads or runs. */
export function htmlToText(html: string): string {
    return new DOMParser().parseFromString(html, 'text/html').body.textContent ?? '';
}
