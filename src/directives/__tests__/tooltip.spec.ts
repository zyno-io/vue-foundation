import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent } from 'vue';

import { closestTooltipText, htmlToText } from '../../helpers/tooltip-hosts';
import { vTooltip } from '../tooltip';

vi.mock('@/components', () => ({
    showAlert: vi.fn()
}));

function mountTooltip(template: string, data: () => Record<string, unknown> = () => ({})) {
    return mount(
        defineComponent({
            directives: { tooltip: vTooltip },
            template,
            data
        }),
        { attachTo: document.body }
    );
}

async function showTooltip() {
    const wrapper = mountTooltip('<span v-tooltip="tip">Hover me</span>', () => ({ tip: 'Hello' }));
    await wrapper.find('span').trigger('mouseenter');
    vi.runAllTimers();
    expect(document.querySelector('.vf-tooltip')).toBeTruthy();
    return wrapper;
}

describe('v-tooltip', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
        document.querySelectorAll('.vf-tooltip').forEach(el => el.remove());
    });

    it('creates tooltip element on mouseenter', async () => {
        const wrapper = mountTooltip('<span v-tooltip="tip">Hover me</span>', () => ({ tip: 'Hello' }));
        await wrapper.find('span').trigger('mouseenter');
        vi.runAllTimers();
        expect(document.querySelector('.vf-tooltip')).toBeTruthy();
    });

    it('removes tooltip on mouseleave', async () => {
        const wrapper = await showTooltip();

        await wrapper.find('span').trigger('mouseleave');
        expect(document.querySelector('.vf-tooltip')).toBeFalsy();
    });

    it('uses binding value as tooltip content', async () => {
        const wrapper = mountTooltip('<span v-tooltip="tip">Hover me</span>', () => ({ tip: 'Tooltip text' }));
        await wrapper.find('span').trigger('mouseenter');
        vi.runAllTimers();
        const tooltip = document.querySelector('.vf-tooltip .content');
        expect(tooltip?.textContent).toBe('Tooltip text');
    });

    it('falls back to tip attribute when binding is undefined', async () => {
        const wrapper = mountTooltip('<span v-tooltip tip="Attr tip">Hover me</span>');
        await wrapper.find('span').trigger('mouseenter');
        vi.runAllTimers();
        const tooltip = document.querySelector('.vf-tooltip .content');
        expect(tooltip?.textContent).toBe('Attr tip');
    });

    it('destroys tooltip when value becomes null', async () => {
        const wrapper = mountTooltip('<span v-tooltip="tip">Hover me</span>', () => ({ tip: 'Hello' as string | null }));
        await wrapper.find('span').trigger('mouseenter');
        vi.runAllTimers();
        expect(document.querySelector('.vf-tooltip')).toBeTruthy();
        await wrapper.find('span').trigger('mouseleave');

        await wrapper.setData({ tip: null });
        await wrapper.find('span').trigger('mouseenter');
        vi.runAllTimers();
        expect(document.querySelector('.vf-tooltip')).toBeFalsy();
    });

    it('removes tooltip on click', async () => {
        const wrapper = await showTooltip();

        await wrapper.find('span').trigger('click');
        expect(document.querySelector('.vf-tooltip')).toBeFalsy();
    });

    it('removes tooltip on a click inside that stops propagating', async () => {
        const wrapper = mountTooltip('<span v-tooltip="tip"><a @click.stop>Tap me</a></span>', () => ({ tip: 'Hello' }));
        await wrapper.find('span').trigger('mouseenter');
        vi.runAllTimers();
        expect(document.querySelector('.vf-tooltip')).toBeTruthy();

        await wrapper.find('a').trigger('click');
        expect(document.querySelector('.vf-tooltip')).toBeFalsy();
    });

    it('offers its text to a menu opened inside it, as plain text', async () => {
        const wrapper = mountTooltip('<span v-tooltip="tip" html><a>Tap me</a></span>', () => ({ tip: '<b>Added</b> today' }));
        expect(closestTooltipText(wrapper.find('a').element)).toBe('Added today');

        wrapper.unmount();
        expect(closestTooltipText(wrapper.find('a').element)).toBeNull();
    });

    it('keeps the line breaks of an html tip, and only those', () => {
        expect(htmlToText('<b>Added</b> today<br>by  Sean')).toBe('Added today\nby Sean');
        expect(htmlToText('<p>Line\n  one.</p><p>Line two.</p>')).toBe('Line one.\nLine two.');
        expect(htmlToText('<ul><li>Edge</li><li>Script</li></ul>')).toBe('Edge\nScript');
        expect(htmlToText('<img src=x onerror="window.__xss = 1">safe')).toBe('safe');
    });

    it('keeps its text out of menus with the no-menu modifier, and so does no ancestor', async () => {
        const wrapper = mountTooltip('<div v-tooltip="outer"><button v-tooltip.no-menu="tip"><i /></button></div>', () => ({
            outer: 'Row',
            tip: 'More actions'
        }));
        expect(closestTooltipText(wrapper.find('i').element)).toBeNull();

        await wrapper.find('button').trigger('mouseenter');
        vi.runAllTimers();
        expect(document.querySelector('.vf-tooltip .content')?.textContent).toBe('More actions');
    });

    it('cleans up on unmount', async () => {
        const wrapper = await showTooltip();

        wrapper.unmount();
        expect(document.querySelector('.vf-tooltip')).toBeFalsy();
    });
});
