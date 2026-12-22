import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';

import VfSmartSelect from '../vf-smart-select.vue';

interface TestOption {
    id: number;
    name: string;
}

const options: TestOption[] = [
    { id: 1, name: 'Apple' },
    { id: 2, name: 'Banana' },
    { id: 3, name: 'Cherry' }
];

function mountSmartSelect(props: Record<string, unknown> = {}) {
    return mount(VfSmartSelect, {
        props: {
            modelValue: null,
            options,
            formatter: (o: TestOption) => o.name,
            keyField: 'id' as keyof TestOption,
            ...props
        },
        attachTo: document.body
    });
}

async function openDropdown(wrapper: ReturnType<typeof mountSmartSelect>) {
    await wrapper.find('input').trigger('focus');
    await wrapper.vm.$nextTick();
    vi.runAllTimers();
    await wrapper.vm.$nextTick();
    vi.runAllTimers();
    await wrapper.vm.$nextTick();
}

/** Opens a select whose field sits at `top` (30px tall) in client coordinates. */
async function openAt(top: number, { debug = true } = {}) {
    vi.useFakeTimers();
    const wrapper = mountSmartSelect({ debug });
    const field = wrapper.find('.vf-smart-select').element as HTMLElement;
    field.getBoundingClientRect = () => new DOMRect(0, top, 200, 30);
    await openDropdown(wrapper);
    return { wrapper, list: document.querySelector<HTMLElement>('.vf-smart-select-options')! };
}

/**
 * Runs `fn` with a stand-in visual viewport at 1x. Mutate `viewport` to resize or pan it, then
 * dispatch 'resize' or 'scroll' on the target `fn` receives.
 */
async function withVisualViewport(viewport: { offsetTop: number; height: number; scale?: number }, fn: (target: EventTarget) => Promise<void>) {
    const original = Object.getOwnPropertyDescriptor(window, 'visualViewport');
    const target = new EventTarget();
    Object.defineProperty(window, 'visualViewport', {
        configurable: true,
        get: () =>
            Object.assign(Object.create(target), {
                scale: 1,
                ...viewport,
                addEventListener: target.addEventListener.bind(target),
                removeEventListener: target.removeEventListener.bind(target)
            })
    });
    try {
        await fn(target);
    } finally {
        if (original) Object.defineProperty(window, 'visualViewport', original);
        else delete (window as { visualViewport?: unknown }).visualViewport;
    }
}

describe('VfSmartSelect', () => {
    afterEach(() => {
        vi.useRealTimers();
        document.querySelectorAll('.vf-smart-select-options').forEach(el => el.remove());
    });

    it('renders an input element', () => {
        const wrapper = mountSmartSelect();
        expect(wrapper.find('input').exists()).toBe(true);
    });

    it('shows placeholder when no value selected', () => {
        const wrapper = mountSmartSelect({ placeholder: 'Pick a fruit' });
        expect(wrapper.find('input').attributes('placeholder')).toBe('Pick a fruit');
    });

    it('shows nullTitle as placeholder when provided', () => {
        const wrapper = mountSmartSelect({ nullTitle: 'All fruits' });
        expect(wrapper.find('input').attributes('placeholder')).toBe('All fruits');
    });

    it('opens dropdown on focus', async () => {
        vi.useFakeTimers();
        const wrapper = mountSmartSelect();
        await openDropdown(wrapper);
        expect(wrapper.find('.vf-smart-select').classes()).toContain('open');
    });

    it('keeps the open list anchored to the field when the field moves', async () => {
        vi.useFakeTimers();
        const scroller = document.createElement('div');
        document.body.appendChild(scroller);
        const wrapper = mount(VfSmartSelect, {
            props: { modelValue: null, options, formatter: (o: TestOption) => o.name, keyField: 'id' as keyof TestOption, debug: true },
            attachTo: scroller
        });
        const field = wrapper.find('.vf-smart-select').element as HTMLElement;
        let fieldTop = 300;
        field.getBoundingClientRect = () => new DOMRect(0, fieldTop, 200, 30);
        await openDropdown(wrapper);

        const list = document.querySelector<HTMLElement>('.vf-smart-select-options')!;
        const initialTop = parseFloat(list.style.top);

        // the keyboard shrank the modal and its body scrolled the field up by 100px
        fieldTop = 200;
        scroller.dispatchEvent(new Event('scroll'));
        vi.runAllTimers();
        expect(parseFloat(list.style.top)).toBe(initialTop - 100);

        // a CSS transition then slides the field another 40px over several frames, announced by a
        // single transitionrun at the start
        scroller.dispatchEvent(new Event('transitionrun', { bubbles: true }));
        vi.advanceTimersByTime(50);
        fieldTop = 180;
        vi.advanceTimersByTime(50);
        fieldTop = 160;
        vi.runAllTimers();
        expect(parseFloat(list.style.top)).toBe(initialTop - 140);

        wrapper.unmount();
        scroller.remove();
    });

    it('sizes the list to the visible area, not the space behind an on-screen keyboard', async () => {
        // the keyboard leaves the layout viewport alone and shrinks the visual viewport to 300px
        await withVisualViewport({ offsetTop: 0, height: 300 }, async () => {
            const { wrapper, list } = await openAt(100);
            // 300 visible - 130 field bottom - 2 gap - 12 margin
            expect(list.style.maxHeight).toBe('156px');
            wrapper.unmount();
        });
    });

    it('measures the room from a panned visual viewport', async () => {
        // the visible area starts 200px down the layout viewport (iOS panned it to reveal a field)
        await withVisualViewport({ offsetTop: 200, height: 300 }, async () => {
            const { wrapper, list } = await openAt(250);
            // 500 visible bottom - 280 field bottom - 2 gap - 12 margin
            expect(list.style.maxHeight).toBe('206px');
            wrapper.unmount();
        });
    });

    it('falls back to the layout viewport when pinch-zoomed', async () => {
        // zoomed in, the visual viewport is a window onto the page, not the visible page; and
        // innerHeight follows it on mobile, so the layout viewport comes from the root element
        const original = Object.getOwnPropertyDescriptor(document.documentElement, 'clientHeight');
        Object.defineProperty(document.documentElement, 'clientHeight', { configurable: true, value: 500 });
        try {
            await withVisualViewport({ offsetTop: 0, height: 150, scale: 2 }, async () => {
                const { wrapper, list } = await openAt(100);
                // 500 - 130 field bottom - 14
                expect(list.style.maxHeight).toBe('356px');
                wrapper.unmount();
            });
        } finally {
            if (original) Object.defineProperty(document.documentElement, 'clientHeight', original);
            else delete (document.documentElement as { clientHeight?: number }).clientHeight;
        }
    });

    it('follows the field from the moment it opens, with no event to start it', async () => {
        vi.useFakeTimers();
        let fieldTop = 300;
        const wrapper = mountSmartSelect({ debug: true });
        const field = wrapper.find('.vf-smart-select').element as HTMLElement;
        field.getBoundingClientRect = () => new DOMRect(0, fieldTop, 200, 30);
        await wrapper.find('input').trigger('focus');
        await wrapper.vm.$nextTick();
        vi.advanceTimersByTime(20);
        await wrapper.vm.$nextTick();
        const list = document.querySelector<HTMLElement>('.vf-smart-select-options')!;
        expect(parseFloat(list.style.top)).toBe(332);

        // focus landed mid-transition: the field is still sliding, and nothing says so
        fieldTop = 250;
        vi.advanceTimersByTime(50);
        expect(parseFloat(list.style.top)).toBe(282);
        wrapper.unmount();
    });

    it('ignores content changing inside its own list', async () => {
        const { wrapper, list } = await openAt(300);
        vi.runAllTimers(); // settled
        const frame = vi.spyOn(window, 'requestAnimationFrame');
        list.appendChild(document.createElement('div'));
        await Promise.resolve();
        expect(frame).not.toHaveBeenCalled();
        frame.mockRestore();
        wrapper.unmount();
    });

    it('follows the field when content around it changes', async () => {
        const { wrapper, list } = await openAt(300);
        const field = wrapper.find('.vf-smart-select').element as HTMLElement;
        vi.runAllTimers(); // settled; nothing is following any more
        expect(parseFloat(list.style.top)).toBe(332);

        // a message inserted above pushes the field down 40px
        field.getBoundingClientRect = () => new DOMRect(0, 340, 200, 30);
        document.body.prepend(document.createElement('p'));
        await Promise.resolve();
        vi.runAllTimers();
        expect(parseFloat(list.style.top)).toBe(372);
        wrapper.unmount();
        document.body.querySelector(':scope > p')?.remove();
    });

    it('keeps choosing its side after a resize until the layout settles', async () => {
        const viewport = { offsetTop: 0, height: 750 };
        await withVisualViewport(viewport, async visualViewport => {
            let fieldTop = 260;
            vi.useFakeTimers();
            const wrapper = mountSmartSelect({ debug: true });
            const field = wrapper.find('.vf-smart-select').element as HTMLElement;
            field.getBoundingClientRect = () => new DOMRect(0, fieldTop, 200, 30);
            await openDropdown(wrapper);
            const list = document.querySelector<HTMLElement>('.vf-smart-select-options')!;
            Object.defineProperty(list, 'scrollHeight', { configurable: true, get: () => 300 });
            await wrapper.vm.$forceUpdate();
            await wrapper.vm.$nextTick();
            vi.runAllTimers();
            expect(list.style.maxHeight).toBe('446px'); // below

            // the keyboard takes the visible area to 600px: 296px below, 246px above, so below
            viewport.height = 600;
            visualViewport.dispatchEvent(new Event('resize'));
            vi.advanceTimersByTime(50);
            expect(list.style.maxHeight).toBe('296px');

            // the modal is still sliding: the field ends up at 400 (156px below, 386px above)
            // with no further resize, and the side is chosen again for where it ends up
            fieldTop = 400;
            vi.advanceTimersByTime(50);
            expect(list.style.maxHeight).toBe('386px');

            // settled: from here on the side holds, even where a fresh choice would differ
            vi.runAllTimers();
            fieldTop = 100;
            document.dispatchEvent(new Event('scroll'));
            vi.runAllTimers();
            expect(list.style.maxHeight).toBe('86px');
            wrapper.unmount();
        });
    });

    it('chooses its side again when a keyboard arrives after it opened', async () => {
        const viewport = { offsetTop: 0, height: 750 };
        await withVisualViewport(viewport, async visualViewport => {
            const { wrapper, list } = await openAt(260);
            Object.defineProperty(list, 'scrollHeight', { configurable: true, get: () => 300 });
            await wrapper.vm.$forceUpdate();
            await wrapper.vm.$nextTick();
            // 750 - 290 field bottom - 14: below fits the 300px list
            expect(list.style.maxHeight).toBe('446px');

            // the keyboard leaves 110px below the field and 246px above it
            viewport.height = 414;
            visualViewport.dispatchEvent(new Event('resize'));
            vi.runAllTimers();
            expect(list.style.maxHeight).toBe('246px');
            wrapper.unmount();
        });
    });

    it('keeps its side while the field moves or the visible area pans', async () => {
        const viewport = { offsetTop: 0, height: 750 };
        await withVisualViewport(viewport, async visualViewport => {
            let fieldTop = 260;
            vi.useFakeTimers();
            const wrapper = mountSmartSelect({ debug: true });
            const field = wrapper.find('.vf-smart-select').element as HTMLElement;
            field.getBoundingClientRect = () => new DOMRect(0, fieldTop, 200, 30);
            await openDropdown(wrapper);
            const list = document.querySelector<HTMLElement>('.vf-smart-select-options')!;
            Object.defineProperty(list, 'scrollHeight', { configurable: true, get: () => 300 });
            await wrapper.vm.$forceUpdate();
            await wrapper.vm.$nextTick();
            vi.runAllTimers();
            expect(list.style.maxHeight).toBe('446px'); // below

            // the field moves down until below is short (166px) and above roomy (526px): a fresh
            // choice would flip above, but the list holds the side it committed to
            fieldTop = 540;
            document.dispatchEvent(new Event('scroll'));
            vi.runAllTimers();
            expect(list.style.maxHeight).toBe('166px');

            // the visible area pans without resizing: still no flip
            viewport.offsetTop = 40;
            visualViewport.dispatchEvent(new Event('scroll'));
            vi.runAllTimers();
            expect(list.style.maxHeight).toBe('206px');
            wrapper.unmount();
        });
    });

    it('follows a page scroll when the field itself stays put', async () => {
        const original = Object.getOwnPropertyDescriptor(window, 'scrollY');
        try {
            // a field in a fixed modal keeps its client box while the page under it scrolls
            const { wrapper, list } = await openAt(300);
            expect(parseFloat(list.style.top)).toBe(332);
            Object.defineProperty(window, 'scrollY', { configurable: true, value: 100 });
            document.dispatchEvent(new Event('scroll'));
            vi.runAllTimers();
            expect(parseFloat(list.style.top)).toBe(432);
            wrapper.unmount();
        } finally {
            if (original) Object.defineProperty(window, 'scrollY', original);
            else delete (window as { scrollY?: number }).scrollY;
        }
    });

    it('stops listening for layout changes once closed or unmounted', async () => {
        const add = vi.spyOn(document, 'addEventListener');
        const remove = vi.spyOn(document, 'removeEventListener');
        const disconnect = vi.spyOn(MutationObserver.prototype, 'disconnect');
        try {
            const listeners = () => add.mock.calls.filter(([type]) => type === 'scroll' || type === 'transitionrun');
            const expectRemoved = () => {
                for (const [type, handler] of listeners()) expect(remove).toHaveBeenCalledWith(type, handler, { capture: true });
            };

            // closed by blurring the field
            const { wrapper } = await openAt(100, { debug: false });
            expect(listeners()).toHaveLength(2);
            disconnect.mockClear();
            await wrapper.find('input').trigger('blur');
            await wrapper.vm.$nextTick();
            expectRemoved();
            expect(disconnect).toHaveBeenCalled();
            wrapper.unmount();

            // unmounted while still open
            add.mockClear();
            remove.mockClear();
            const { wrapper: open } = await openAt(100);
            expect(listeners()).toHaveLength(2);
            disconnect.mockClear();
            open.unmount();
            expectRemoved();
            expect(disconnect).toHaveBeenCalled();
        } finally {
            add.mockRestore();
            remove.mockRestore();
            disconnect.mockRestore();
        }
    });

    it('renders options when open', async () => {
        vi.useFakeTimers();
        const wrapper = mountSmartSelect({ debug: true });
        await openDropdown(wrapper);

        const optionEls = document.querySelectorAll('.vf-smart-select-options .option');
        expect(optionEls.length).toBe(3);
    });

    it('renders option titles and subtitles as text, not markup', async () => {
        vi.useFakeTimers();
        const hostile = '<img src=x onerror="window.__vfPwned = true"><b>bold</b>';
        const wrapper = mountSmartSelect({
            options: [{ id: 1, name: hostile }],
            subtitleFormatter: () => hostile,
            nullTitle: hostile
        });
        await openDropdown(wrapper);

        const list = document.querySelector('.vf-smart-select-options')!;
        expect(list.querySelector('img')).toBeNull();
        expect(list.querySelector('b')).toBeNull();
        const optionEls = list.querySelectorAll('.option');
        expect(optionEls.length).toBe(2);
        optionEls.forEach(el => expect(el.querySelector('.title')!.textContent).toBe(hostile));
        expect(optionEls[1].querySelector('.subtitle')!.textContent).toBe(hostile);
    });

    it('renders null option when nullTitle is provided', async () => {
        vi.useFakeTimers();
        const wrapper = mountSmartSelect({ nullTitle: 'None', debug: true });
        await openDropdown(wrapper);

        const optionEls = document.querySelectorAll('.vf-smart-select-options .option');
        expect(optionEls.length).toBe(4);
        expect(optionEls[0]?.textContent).toContain('None');
    });

    it('selects option on mousedown', async () => {
        vi.useFakeTimers();
        const wrapper = mountSmartSelect({ debug: true });
        await openDropdown(wrapper);

        const optionEls = document.querySelectorAll('.vf-smart-select-options .option');
        (optionEls[1] as HTMLElement)?.dispatchEvent(new Event('mousedown'));
        await wrapper.vm.$nextTick();

        expect(wrapper.emitted('update:modelValue')).toBeTruthy();
    });

    it('shows selected value in input', async () => {
        const wrapper = mountSmartSelect({
            modelValue: options[0],
            valueField: undefined,
            valueExtractor: undefined
        });
        await wrapper.vm.$nextTick();
        expect(wrapper.find('input').element.value).toBe('Apple');
    });

    it('disables input when disabled prop is true', () => {
        const wrapper = mountSmartSelect({ disabled: true });
        expect(wrapper.find('input').element.disabled).toBe(true);
        expect(wrapper.find('.vf-smart-select').classes()).toContain('disabled');
    });

    it('closes on Escape key', async () => {
        vi.useFakeTimers();
        const wrapper = mountSmartSelect({ debug: true });
        await openDropdown(wrapper);
        expect(wrapper.find('.vf-smart-select').classes()).toContain('open');

        await wrapper.find('input').trigger('keydown', { key: 'Escape' });
        vi.runAllTimers();
        await wrapper.vm.$nextTick();
    });

    it('filters options when searching', async () => {
        vi.useFakeTimers();
        const wrapper = mountSmartSelect({ debug: true });
        await openDropdown(wrapper);

        await wrapper.find('input').trigger('keydown', { key: 'a' });
        await wrapper.find('input').setValue('ap');
        vi.runAllTimers();
        await wrapper.vm.$nextTick();
        vi.runAllTimers();
        await wrapper.vm.$nextTick();

        const optionEls = document.querySelectorAll('.vf-smart-select-options .option');
        expect(optionEls.length).toBe(1);
        expect(optionEls[0]?.textContent).toContain('Apple');
    });

    it('filters using searchFields values', async () => {
        vi.useFakeTimers();
        const wrapper = mountSmartSelect({
            debug: true,
            searchFields: ['name'] as (keyof TestOption)[]
        });
        await openDropdown(wrapper);

        await wrapper.find('input').trigger('keydown', { key: 'a' });
        await wrapper.find('input').setValue('ap');
        vi.runAllTimers();
        await wrapper.vm.$nextTick();
        vi.runAllTimers();
        await wrapper.vm.$nextTick();

        const optionEls = document.querySelectorAll('.vf-smart-select-options .option');
        expect(optionEls.length).toBe(1);
        expect(optionEls[0]?.textContent).toContain('Apple');
    });

    it('updates create option text after pause and continued typing', async () => {
        vi.useFakeTimers();
        const wrapper = mountSmartSelect({
            debug: true,
            onCreateItem: vi.fn()
        });
        await openDropdown(wrapper);

        await wrapper.find('input').trigger('keydown', { key: 'x' });
        await wrapper.find('input').setValue('mang');
        vi.runAllTimers();
        await wrapper.vm.$nextTick();
        vi.runAllTimers();
        await wrapper.vm.$nextTick();

        const firstCreateOption = Array.from(document.querySelectorAll('.vf-smart-select-options .option')).find(option =>
            option.textContent?.includes('Create')
        );
        expect(firstCreateOption?.textContent).toContain('mang');

        await wrapper.find('input').trigger('keydown', { key: 'o' });
        await wrapper.find('input').setValue('mango');
        expect(wrapper.find('input').element.value).toBe('mango');
        vi.runAllTimers();
        await wrapper.vm.$nextTick();
        vi.runAllTimers();
        await wrapper.vm.$nextTick();

        const secondCreateOption = Array.from(document.querySelectorAll('.vf-smart-select-options .option')).find(option =>
            option.textContent?.includes('Create')
        );
        expect(secondCreateOption?.textContent).toContain('mango');
    });

    it('renders the create option label with the typed text in bold, as text', async () => {
        vi.useFakeTimers();
        const wrapper = mountSmartSelect({ onCreateItem: vi.fn<(text: string) => void>() });
        await openDropdown(wrapper);

        await wrapper.find('input').trigger('keydown', { key: 'x' });
        await wrapper.find('input').setValue('<b>sean</b>');
        vi.runAllTimers();
        await wrapper.vm.$nextTick();
        vi.runAllTimers();
        await wrapper.vm.$nextTick();

        const createOption = document.querySelector('.vf-smart-select-options .option.create-option');
        expect(createOption?.textContent?.replace(/\s+/g, ' ').trim()).toBe('Create <b>sean</b>...');
        expect(createOption?.querySelector('strong')?.textContent).toBe('<b>sean</b>');
        expect(createOption?.querySelector('b')).toBeNull();
    });

    it('renders only the typed text on the create option when showCreateTextOnNewItem is false', async () => {
        vi.useFakeTimers();
        const wrapper = mountSmartSelect({ onCreateItem: vi.fn<(text: string) => void>(), showCreateTextOnNewItem: false });
        await openDropdown(wrapper);

        await wrapper.find('input').trigger('keydown', { key: 'x' });
        await wrapper.find('input').setValue('sean');
        vi.runAllTimers();
        await wrapper.vm.$nextTick();
        vi.runAllTimers();
        await wrapper.vm.$nextTick();

        const createOption = document.querySelector('.vf-smart-select-options .option.create-option');
        expect(createOption?.textContent?.trim()).toBe('sean');
        expect(createOption?.querySelector('strong')).toBeNull();
    });

    it('sets required attribute on input', () => {
        const wrapper = mountSmartSelect({ required: true });
        expect(wrapper.find('input').attributes('required')).toBeDefined();
    });

    it('sets name attribute on input', () => {
        const wrapper = mountSmartSelect({ name: 'fruit' });
        expect(wrapper.find('input').attributes('name')).toBe('fruit');
    });

    it('displays selected value when options arrive after modelValue is set', async () => {
        const wrapper = mount(VfSmartSelect, {
            props: {
                modelValue: 2,
                options: [] as TestOption[],
                formatter: (o: TestOption) => o.name,
                keyField: 'id' as keyof TestOption,
                valueField: 'id' as keyof TestOption
            },
            attachTo: document.body
        });
        await wrapper.vm.$nextTick();

        // Input should be blank since no options matched
        expect(wrapper.find('input').element.value).toBe('');

        // Simulate options arriving asynchronously
        await wrapper.setProps({ options });
        await wrapper.vm.$nextTick();

        // Now the selected value should be displayed
        expect(wrapper.find('input').element.value).toBe('Banana');
    });
    it('keeps typed search text when modelValue matches no option', async () => {
        vi.useFakeTimers();
        // 0 is a common "unset" sentinel for a required numeric id: non-null, but not a real option
        const wrapper = mountSmartSelect({
            debug: true,
            modelValue: 0,
            valueField: 'id' as keyof TestOption
        });
        await openDropdown(wrapper);

        await wrapper.find('input').trigger('keydown', { key: 'a' });
        await wrapper.find('input').setValue('a');
        vi.runAllTimers();
        await wrapper.vm.$nextTick();
        vi.runAllTimers();
        await wrapper.vm.$nextTick();

        expect(wrapper.find('input').element.value).toBe('a');
        const optionEls = document.querySelectorAll('.vf-smart-select-options .option');
        expect(optionEls.length).toBe(2);
        expect(wrapper.emitted('update:modelValue')).toBeUndefined();
    });

    it('keeps typed search text when options change while searching', async () => {
        vi.useFakeTimers();
        const wrapper = mountSmartSelect({
            debug: true,
            modelValue: 0,
            valueField: 'id' as keyof TestOption
        });
        await openDropdown(wrapper);

        await wrapper.find('input').trigger('keydown', { key: 'a' });
        await wrapper.find('input').setValue('an');
        vi.runAllTimers();
        await wrapper.vm.$nextTick();

        // e.g. a parent re-render handing down a fresh options array
        await wrapper.setProps({ options: [...options, { id: 4, name: 'Mango' }] });
        vi.runAllTimers();
        await wrapper.vm.$nextTick();

        expect(wrapper.find('input').element.value).toBe('an');
        const optionEls = document.querySelectorAll('.vf-smart-select-options .option');
        expect(optionEls.length).toBe(2);
    });

    it('clears search highlights once the search text is cleared', async () => {
        vi.useFakeTimers();
        const wrapper = mountSmartSelect({ debug: true });
        await openDropdown(wrapper);

        await wrapper.find('input').trigger('keydown', { key: 'a' });
        await wrapper.find('input').setValue('a');
        vi.runAllTimers();
        await wrapper.vm.$nextTick();
        vi.runAllTimers();
        await wrapper.vm.$nextTick();
        expect(document.querySelectorAll('.vf-smart-select-options mark').length).toBe(4);

        // the next keystroke re-marks against the new term rather than piling onto the old marks
        await wrapper.find('input').trigger('keydown', { key: 'n' });
        await wrapper.find('input').setValue('an');
        vi.runAllTimers();
        await wrapper.vm.$nextTick();
        vi.runAllTimers();
        await wrapper.vm.$nextTick();
        const marks = Array.from(document.querySelectorAll('.vf-smart-select-options mark'));
        expect(marks.map(mark => mark.textContent)).toEqual(['an', 'an']);

        await wrapper.find('input').trigger('keydown', { key: 'Backspace' });
        await wrapper.find('input').setValue('');
        vi.runAllTimers();
        await wrapper.vm.$nextTick();
        vi.runAllTimers();
        await wrapper.vm.$nextTick();

        expect(document.querySelectorAll('.vf-smart-select-options .option').length).toBe(3);
        expect(document.querySelectorAll('.vf-smart-select-options mark').length).toBe(0);
    });
    it('keeps text typed while a lazy remote load is in flight', async () => {
        vi.useFakeTimers();
        let resolveLoad!: (value: TestOption[]) => void;
        const wrapper = mount(VfSmartSelect, {
            props: {
                modelValue: 0,
                loadOptions: () => new Promise<TestOption[]>(resolve => (resolveLoad = resolve)),
                formatter: (o: TestOption) => o.name,
                keyField: 'id' as keyof TestOption,
                valueField: 'id' as keyof TestOption,
                debug: true
            },
            attachTo: document.body
        });
        await openDropdown(wrapper);

        // paste is allowed before the options are loaded, and it starts a search
        await wrapper.find('input').trigger('paste');
        await wrapper.find('input').setValue('ban');
        vi.runAllTimers();
        await wrapper.vm.$nextTick();

        resolveLoad(options);
        await wrapper.vm.$nextTick();
        await wrapper.vm.$nextTick();
        vi.runAllTimers();
        await wrapper.vm.$nextTick();

        expect(wrapper.find('input').element.value).toBe('ban');
        const optionEls = document.querySelectorAll('.vf-smart-select-options .option');
        expect(optionEls.length).toBe(1);
        expect(optionEls[0]?.textContent).toContain('Banana');
    });

    it('does not emit undefined when options arrive for an unmatched modelValue', async () => {
        const wrapper = mount(VfSmartSelect, {
            props: {
                modelValue: 0,
                options: undefined as TestOption[] | undefined,
                formatter: (o: TestOption) => o.name,
                keyField: 'id' as keyof TestOption,
                valueField: 'id' as keyof TestOption
            },
            attachTo: document.body
        });
        await wrapper.vm.$nextTick();

        await wrapper.setProps({ options });
        await wrapper.vm.$nextTick();

        expect(wrapper.emitted('update:modelValue')).toBeUndefined();
        expect(wrapper.find('input').element.value).toBe('');
    });
});
