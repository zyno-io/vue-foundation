import type { DirectiveBinding, ObjectDirective } from 'vue';

import { showAlert } from '@/components';

import { htmlToText, registerTooltipHost, unregisterTooltipHost } from '../helpers/tooltip-hosts';

type TooltipValue = string | null | false | undefined;

export const vTooltip: ObjectDirective<TooltipElement, TooltipValue> = {
    mounted: createTip,
    updated: createTip,
    unmounted: destroyTip
};

const TooltipState = Symbol('TooltipState');
interface ITooltipState {
    [TooltipState]?: VfTooltip;
}
type TooltipElement = HTMLElement & ITooltipState;

function createTip(el: TooltipElement, binding: DirectiveBinding<TooltipValue>) {
    const tipAttr = el.attributes.getNamedItem('tip')?.value;
    let tipText: string | null | false | undefined;
    if (binding.value === null || binding.value === false) {
        tipText = null;
    } else if (typeof binding.value === 'string') {
        tipText = binding.value;
    } else {
        tipText = tipAttr ?? null;
    }

    if (tipText) {
        const config: ITooltipOptions = {
            content: tipText,
            html: el.getAttribute('html') !== null,
            alertOnTap: el.getAttribute('alert-on-tap') !== null,
            inMenu: !binding.modifiers['no-menu']
        };

        if (!el[TooltipState]) {
            el[TooltipState] = new VfTooltip(el, config);
        } else {
            el[TooltipState].configure(config);
        }
    } else {
        destroyTip(el);
    }
}

function destroyTip(el: TooltipElement) {
    el[TooltipState]?.destroy();
    delete el[TooltipState];
}

interface ITooltipOptions {
    content: string;
    title?: string;
    delay?: number;
    html?: boolean;
    class?: string | string[];
    alertOnTap?: boolean;
    /** Whether a menu opened by a tap leads with this tip. Off (`v-tooltip.no-menu`) for a tip that only names the menu's button. */
    inMenu?: boolean;
}

class VfTooltip {
    private observer?: MutationObserver;
    private shouldShow = false;
    private tipEl?: HTMLElement;
    private titleEl?: HTMLElement;
    private contentEl?: HTMLElement;

    private mouseMoveBound = false;
    private handleMouseMoveWithContext = this.handleMouseMove.bind(this);
    private handleTargetMouseEnterWithContext = this.handleTargetMouseEnter.bind(this);
    private handleTargetMouseLeaveWithContext = this.handleTargetMouseLeave.bind(this);

    constructor(
        private el: HTMLElement,
        private config: ITooltipOptions
    ) {
        el.addEventListener('mouseenter', this.handleTargetMouseEnterWithContext);
        el.addEventListener('mouseleave', this.handleTargetMouseLeaveWithContext);
        // Capture phase: a click inside that stops propagating (say, one opening a menu) still hides
        // the tip. A touch sends no mouseleave, so nothing else would.
        el.addEventListener('click', this.handleTargetMouseLeaveWithContext, true);
        // A menu opened by a tap shows this tip's text in place of the tip itself.
        registerTooltipHost(el, () => {
            if (this.config.inMenu === false) return null;
            return this.config.html ? htmlToText(this.config.content) : this.config.content;
        });
        if (config.alertOnTap) el.addEventListener('touchstart', () => this.showTapAlert());
    }

    configure(config: ITooltipOptions) {
        this.config = config;
    }

    handleTargetMouseEnter(e: MouseEvent) {
        this.shouldShow = true;
        setTimeout(() => this.show(e), this.config.delay ?? 0);
    }

    handleTargetMouseLeave() {
        this.shouldShow = false;
        this.removeTooltip();
    }

    show(e?: MouseEvent) {
        if (!this.shouldShow) return;

        this.renderTooltip();

        if (e) this.handleMouseMove(e);
    }

    showTapAlert() {
        showAlert({
            title: this.config.title,
            message: this.config.content,
            isHtml: this.config.html ?? false
        });
    }

    renderTooltip() {
        if (!this.tipEl) {
            this.tipEl = document.createElement('div');
            this.tipEl.style.position = 'absolute';
            this.tipEl.style.zIndex = '1000000';
            document.body.appendChild(this.tipEl);
        }

        this.tipEl.className = this.getClasses().join(' ');

        if (this.config.title) {
            if (!this.titleEl) {
                this.titleEl = document.createElement('div');
                this.titleEl.className = 'title';
                this.tipEl.appendChild(this.titleEl);
            }

            this.titleEl.innerText = this.config.title;
        } else if (this.titleEl) {
            this.titleEl.remove();
        }

        if (!this.contentEl) {
            this.contentEl = document.createElement('div');
            this.contentEl.className = 'content';
            this.tipEl.appendChild(this.contentEl);
        }

        this.contentEl[this.config.html ? 'innerHTML' : 'innerText'] = this.config.content;

        if (!this.observer) {
            this.observer = new MutationObserver(() => {
                if (!this.el.isConnected) {
                    this.destroy();
                }
            });
            this.observer.observe(this.el.parentElement ?? document.body, { childList: true, subtree: true });
        }

        if (!this.mouseMoveBound) {
            this.mouseMoveBound = true;
            window.addEventListener('mousemove', this.handleMouseMoveWithContext);
        }
    }

    getClasses() {
        return ['vf-tooltip', ...(Array.isArray(this.config.class) ? this.config.class : this.config.class ? [this.config.class] : [])];
    }

    removeTooltip() {
        if (this.shouldShow) return;
        if (!this.tipEl) return;

        this.tipEl.remove();

        this.tipEl = undefined;
        this.titleEl = undefined;
        this.contentEl = undefined;

        if (this.observer) {
            this.observer.disconnect();
            this.observer = undefined;
        }

        window.removeEventListener('mousemove', this.handleMouseMoveWithContext);
        this.mouseMoveBound = false;
    }

    handleMouseMove(e: MouseEvent) {
        const tipWidth = this.tipEl!.offsetWidth;
        const tipHeight = this.tipEl!.offsetHeight;

        const viewWidth = window.innerWidth;
        const viewHeight = window.innerHeight;

        let tipX = e.pageX + 10,
            tipY = e.pageY + 20;

        if (tipX + tipWidth > viewWidth) tipX = Math.max(10, e.pageX - 5 - tipWidth);
        if (tipY + tipHeight > viewHeight) tipY = Math.max(10, e.pageY - 5 - tipHeight);

        this.tipEl!.style.left = tipX + 'px';
        this.tipEl!.style.top = tipY + 'px';
    }

    destroy() {
        this.shouldShow = false;

        this.removeTooltip();

        this.el.removeEventListener('mouseenter', this.handleTargetMouseEnterWithContext);
        this.el.removeEventListener('mouseleave', this.handleTargetMouseLeaveWithContext);
        this.el.removeEventListener('click', this.handleTargetMouseLeaveWithContext, true);
        unregisterTooltipHost(this.el);
    }
}
